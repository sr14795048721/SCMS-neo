package com.scms.core.attendance.service;

import com.scms.core.attendance.domain.AttendanceRecordEntity;
import com.scms.core.attendance.domain.AttendanceRecordStatus;
import com.scms.core.attendance.domain.AttendanceSessionEntity;
import com.scms.core.attendance.domain.AttendanceSessionStatus;
import com.scms.core.attendance.dto.ManagerAttendanceSessionCreateRequest;
import com.scms.core.attendance.dto.ManagerAttendanceSessionDetailResponse;
import com.scms.core.attendance.dto.ManagerAttendanceSessionMemberResponse;
import com.scms.core.attendance.dto.ManagerAttendanceSessionSummaryResponse;
import com.scms.core.attendance.repository.AttendanceRecordRepository;
import com.scms.core.attendance.repository.AttendanceSessionRepository;
import com.scms.core.activity.domain.ActivityEntity;
import com.scms.core.activity.repository.ActivityRepository;
import com.scms.core.audit.service.AuditService;
import com.scms.core.club.domain.ClubDutyPermission;
import com.scms.core.club.domain.ClubEntity;
import com.scms.core.club.domain.ClubStudentMemberEntity;
import com.scms.core.club.repository.ClubManagerBindingRepository;
import com.scms.core.club.repository.ClubRepository;
import com.scms.core.club.repository.ClubStudentMemberRepository;
import com.scms.core.club.service.ClubDutyAccessService;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.score.domain.ScoreRecordEntity;
import com.scms.core.score.domain.ScoreRuleEntity;
import com.scms.core.score.domain.ScoreRuleScope;
import com.scms.core.score.domain.ScoreRuleStatus;
import com.scms.core.score.repository.ScoreRecordRepository;
import com.scms.core.score.repository.ScoreRuleRepository;
import com.scms.core.security.AuthenticatedUser;
import com.scms.core.security.CurrentUserProvider;
import com.scms.core.student.domain.StudentInfoEntity;
import com.scms.core.student.repository.StudentInfoRepository;
import com.scms.core.user.domain.UserEntity;
import com.scms.core.user.domain.UserRole;
import com.scms.core.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class ManagerAttendanceSessionService {

    private static final ZoneId CAMPUS_ZONE = ZoneId.of("Asia/Shanghai");
    private static final LocalTime DEFAULT_END_TIME = LocalTime.of(23, 59, 59);

    private final AttendanceSessionRepository attendanceSessionRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final ActivityRepository activityRepository;
    private final ClubRepository clubRepository;
    private final ClubManagerBindingRepository clubManagerBindingRepository;
    private final ClubStudentMemberRepository clubStudentMemberRepository;
    private final ScoreRuleRepository scoreRuleRepository;
    private final ScoreRecordRepository scoreRecordRepository;
    private final StudentInfoRepository studentInfoRepository;
    private final UserRepository userRepository;
    private final CurrentUserProvider currentUserProvider;
    private final ClubDutyAccessService clubDutyAccessService;
    private final AuditService auditService;

    public ManagerAttendanceSessionService(AttendanceSessionRepository attendanceSessionRepository,
                                           AttendanceRecordRepository attendanceRecordRepository,
                                           ActivityRepository activityRepository,
                                           ClubRepository clubRepository,
                                           ClubManagerBindingRepository clubManagerBindingRepository,
                                           ClubStudentMemberRepository clubStudentMemberRepository,
                                           ScoreRuleRepository scoreRuleRepository,
                                           ScoreRecordRepository scoreRecordRepository,
                                           StudentInfoRepository studentInfoRepository,
                                           UserRepository userRepository,
                                           CurrentUserProvider currentUserProvider,
                                           ClubDutyAccessService clubDutyAccessService,
                                           AuditService auditService) {
        this.attendanceSessionRepository = attendanceSessionRepository;
        this.attendanceRecordRepository = attendanceRecordRepository;
        this.activityRepository = activityRepository;
        this.clubRepository = clubRepository;
        this.clubManagerBindingRepository = clubManagerBindingRepository;
        this.clubStudentMemberRepository = clubStudentMemberRepository;
        this.scoreRuleRepository = scoreRuleRepository;
        this.scoreRecordRepository = scoreRecordRepository;
        this.studentInfoRepository = studentInfoRepository;
        this.userRepository = userRepository;
        this.currentUserProvider = currentUserProvider;
        this.clubDutyAccessService = clubDutyAccessService;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<ManagerAttendanceSessionSummaryResponse> listSessions(Long clubId) {
        requireSessionManagementAccess(clubId);
        List<AttendanceSessionEntity> sessions = attendanceSessionRepository.findAllByClubIdOrderByCreatedAtDescIdDesc(clubId);
        return buildSummaries(sessions);
    }

    @Transactional(readOnly = true)
    public ManagerAttendanceSessionDetailResponse getSession(Long clubId, Long sessionId) {
        requireSessionManagementAccess(clubId);
        AttendanceSessionEntity session = getRequiredSession(clubId, sessionId);
        return buildDetail(session);
    }

    @Transactional
    public ManagerAttendanceSessionDetailResponse createSession(Long clubId, ManagerAttendanceSessionCreateRequest request) {
        AuthenticatedUser operator = requireSessionManagementAccess(clubId);
        ClubEntity club = getRequiredClub(clubId);
        ScoreRuleEntity scoreRule = getValidScoreRuleForClub(clubId, request.scoreRuleId());

        Instant now = Instant.now();
        Instant endsAt = request.endsAt() == null ? defaultEndsAt() : request.endsAt();
        if (!endsAt.isAfter(now)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "attendance session end time must be in the future");
        }

        Long activityId = null;
        if (request.activityId() != null) {
            ActivityEntity activity = activityRepository.findById(request.activityId())
                    .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "activity not found"));
            if (!Objects.equals(activity.getClubId(), clubId)) {
                throw new BusinessException(ErrorCode.FORBIDDEN, "activity does not belong to the club");
            }
            activityId = activity.getId();
        }

        AttendanceSessionEntity savedSession = createOpenSession(club.getId(), request.title().trim(), scoreRule.getId(), activityId, endsAt, operator.userId());

        auditService.create(
                "ATTENDANCE_SESSION_CREATED",
                operator.userId(),
                "ATTENDANCE_SESSION",
                String.valueOf(savedSession.getId()),
                "Attendance activity created for " + club.getName()
        );
        return buildDetail(savedSession);
    }

    /**
     * 由活动发布流程调用：为「签到活动」自动开启场次，调用方已完成权限校验。
     */
    @Transactional
    public AttendanceSessionEntity openSessionForActivity(Long clubId,
                                                         Long activityId,
                                                         String title,
                                                         Long scoreRuleId,
                                                         Instant endsAt,
                                                         Long operatorId) {
        ClubEntity club = getRequiredClub(clubId);
        ScoreRuleEntity scoreRule = getValidScoreRuleForClub(clubId, scoreRuleId);
        Instant now = Instant.now();
        Instant resolvedEndsAt = endsAt == null ? defaultEndsAt() : endsAt;
        if (!resolvedEndsAt.isAfter(now)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "attendance session end time must be in the future");
        }

        List<AttendanceSessionEntity> existing = attendanceSessionRepository
                .findAllByActivityIdAndStatus(activityId, AttendanceSessionStatus.OPEN);
        if (!existing.isEmpty()) {
            return existing.get(0);
        }

        AttendanceSessionEntity savedSession = createOpenSession(
                club.getId(),
                title == null ? "" : title.trim(),
                scoreRule.getId(),
                activityId,
                resolvedEndsAt,
                operatorId
        );
        auditService.create(
                "ATTENDANCE_SESSION_CREATED",
                operatorId,
                "ATTENDANCE_SESSION",
                String.valueOf(savedSession.getId()),
                "Attendance session auto-created for activity " + activityId
        );
        return savedSession;
    }

    /**
     * 由活动编辑流程调用：同步签到活动的开场标题与结束时间。
     */
    @Transactional
    public void syncOpenSessionForActivity(Long clubId, Long activityId, String title, Instant endsAt) {
        List<AttendanceSessionEntity> sessions = attendanceSessionRepository
                .findAllByActivityIdAndStatus(activityId, AttendanceSessionStatus.OPEN);
        for (AttendanceSessionEntity session : sessions) {
            if (!Objects.equals(session.getClubId(), clubId)) {
                continue;
            }
            session.setTitle(title == null ? "" : title.trim());
            session.setEndsAt(endsAt);
            attendanceSessionRepository.save(session);
        }
    }

    /**
     * 由活动关闭流程调用：结束并结算该活动下所有未结束的签到场次。
     */
    @Transactional
    public int closeOpenSessionsForActivity(Long clubId, Long activityId, Long operatorId) {
        List<AttendanceSessionEntity> sessions = attendanceSessionRepository
                .findAllByActivityIdAndStatus(activityId, AttendanceSessionStatus.OPEN);
        Instant now = Instant.now();
        int closed = 0;
        for (AttendanceSessionEntity session : sessions) {
            if (!Objects.equals(session.getClubId(), clubId)) {
                continue;
            }
            closeAndSettle(session, operatorId, now);
            closed++;
        }
        return closed;
    }

    private AttendanceSessionEntity createOpenSession(Long clubId,
                                                      String title,
                                                      Long scoreRuleId,
                                                      Long activityId,
                                                      Instant endsAt,
                                                      Long operatorId) {
        AttendanceSessionEntity session = new AttendanceSessionEntity();
        session.setClubId(clubId);
        session.setTitle(title);
        session.setScoreRuleId(scoreRuleId);
        session.setActivityId(activityId);
        session.setCreatedBy(operatorId);
        session.setStatus(AttendanceSessionStatus.OPEN);
        session.setStartedAt(Instant.now());
        session.setEndsAt(endsAt);
        session.setShareToken(generateShareToken());
        AttendanceSessionEntity savedSession = attendanceSessionRepository.save(session);

        List<ClubStudentMemberEntity> members = clubStudentMemberRepository.findAllByClubId(clubId);
        List<AttendanceRecordEntity> records = members.stream()
                .map(member -> {
                    AttendanceRecordEntity record = new AttendanceRecordEntity();
                    record.setSessionId(savedSession.getId());
                    record.setStudentUserId(member.getStudentUserId());
                    record.setStatus(AttendanceRecordStatus.PENDING);
                    record.setSettled(false);
                    return record;
                })
                .toList();
        attendanceRecordRepository.saveAll(records);
        return savedSession;
    }

    @Transactional
    public ManagerAttendanceSessionDetailResponse endSession(Long clubId, Long sessionId) {
        AuthenticatedUser operator = requireSessionManagementAccess(clubId);
        AttendanceSessionEntity session = getRequiredSession(clubId, sessionId);
        closeAndSettle(session, operator.userId(), Instant.now());
        auditService.create(
                "ATTENDANCE_SESSION_ENDED",
                operator.userId(),
                "ATTENDANCE_SESSION",
                String.valueOf(sessionId),
                "Attendance activity ended and settled"
        );
        return buildDetail(session);
    }

    /**
     * 由定时任务调用的自动结束与结算，操作者记为活动发起人。
     */
    @Transactional
    public int autoSettleExpiredSessions() {
        Instant now = Instant.now();
        List<AttendanceSessionEntity> expired = attendanceSessionRepository
                .findAllByStatusAndEndsAtLessThanEqual(AttendanceSessionStatus.OPEN, now);
        int settledCount = 0;
        for (AttendanceSessionEntity session : expired) {
            if (session.getEndsAt() == null || !session.getEndsAt().isAfter(now)) {
                closeAndSettle(session, session.getCreatedBy(), now);
                settledCount++;
            }
        }
        return settledCount;
    }

    private void closeAndSettle(AttendanceSessionEntity session, Long operatorUserId, Instant now) {
        Long clubId = session.getClubId();
        Long sessionId = session.getId();
        ScoreRuleEntity scoreRule = getSettlementScoreRule(clubId, session.getScoreRuleId());

        List<AttendanceRecordEntity> records = attendanceRecordRepository.findAllBySessionIdOrderByCreatedAtAscIdAsc(sessionId);
        scoreRecordRepository.deleteAllByAttendanceSessionId(sessionId);

        for (AttendanceRecordEntity record : records) {
            boolean shouldSettle = scoreRule != null
                    && record.getCheckInAt() != null
                    && (record.getStatus() == AttendanceRecordStatus.CHECKED_IN
                    || record.getStatus() == AttendanceRecordStatus.CHECKED_OUT);
            record.setSettled(shouldSettle);
            if (shouldSettle) {
                ScoreRecordEntity scoreRecord = new ScoreRecordEntity();
                scoreRecord.setClubId(clubId);
                scoreRecord.setUserId(record.getStudentUserId());
                scoreRecord.setRuleId(scoreRule.getId());
                scoreRecord.setAttendanceSessionId(sessionId);
                scoreRecord.setScoreDelta(scoreRule.getScoreDelta());
                scoreRecord.setReason("社团签到：" + session.getTitle());
                scoreRecord.setOperatorUserId(operatorUserId);
                scoreRecordRepository.save(scoreRecord);
            }
        }
        attendanceRecordRepository.saveAll(records);

        session.setStatus(AttendanceSessionStatus.COMPLETED);
        session.setEndedAt(now);
        session.setSettledAt(now);
        attendanceSessionRepository.save(session);
    }

    private Instant defaultEndsAt() {
        return ZonedDateTime.now(CAMPUS_ZONE)
                .toLocalDate()
                .atTime(DEFAULT_END_TIME)
                .atZone(CAMPUS_ZONE)
                .toInstant();
    }

    private String generateShareToken() {
        return UUID.randomUUID().toString().replace("-", "");
    }

    private ManagerAttendanceSessionDetailResponse buildDetail(AttendanceSessionEntity session) {
        ManagerAttendanceSessionSummaryResponse summary = buildSummaries(List.of(session)).get(0);
        List<AttendanceRecordEntity> records = attendanceRecordRepository.findAllBySessionIdOrderByCreatedAtAscIdAsc(session.getId());
        Set<Long> studentIds = records.stream().map(AttendanceRecordEntity::getStudentUserId).collect(Collectors.toCollection(LinkedHashSet::new));
        Map<Long, UserEntity> userMap = loadStudentUserMap(studentIds);
        Map<Long, StudentInfoEntity> infoMap = loadStudentInfoMap(studentIds);

        List<ManagerAttendanceSessionMemberResponse> members = records.stream()
                .sorted(Comparator
                        .comparing(
                                (AttendanceRecordEntity item) -> trimToNull(resolveStudentDisplayName(item.getStudentUserId(), userMap, infoMap)),
                                Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)
                        )
                        .thenComparing(AttendanceRecordEntity::getStudentUserId))
                .map(record -> {
                    StudentInfoEntity info = infoMap.get(record.getStudentUserId());
                    return new ManagerAttendanceSessionMemberResponse(
                            record.getStudentUserId(),
                            resolveStudentDisplayName(record.getStudentUserId(), userMap, infoMap),
                            info == null ? "" : defaultString(info.getGrade()),
                            info == null ? "" : defaultString(info.getClassName()),
                            record.getStatus().name(),
                            record.getCheckInAt(),
                            record.getCheckOutAt(),
                            record.isSettled()
                    );
                })
                .toList();
        return new ManagerAttendanceSessionDetailResponse(summary, members);
    }

    private List<ManagerAttendanceSessionSummaryResponse> buildSummaries(List<AttendanceSessionEntity> sessions) {
        if (sessions.isEmpty()) {
            return List.of();
        }

        List<Long> sessionIds = sessions.stream().map(AttendanceSessionEntity::getId).toList();
        List<AttendanceRecordEntity> records = attendanceRecordRepository.findAllBySessionIdIn(sessionIds);
        Map<Long, List<AttendanceRecordEntity>> recordMap = records.stream()
                .collect(Collectors.groupingBy(AttendanceRecordEntity::getSessionId, LinkedHashMap::new, Collectors.toList()));
        Map<Long, ScoreRuleEntity> ruleMap = scoreRuleRepository.findAllById(
                        sessions.stream().map(AttendanceSessionEntity::getScoreRuleId).filter(Objects::nonNull).distinct().toList()
                ).stream()
                .collect(Collectors.toMap(ScoreRuleEntity::getId, item -> item));
        Map<Long, ActivityEntity> activityMap = loadActivityMap(sessions);

        return sessions.stream()
                .map(session -> {
                    List<AttendanceRecordEntity> sessionRecords = recordMap.getOrDefault(session.getId(), List.of());
                    long checkedInCount = sessionRecords.stream().filter(item -> item.getStatus() == AttendanceRecordStatus.CHECKED_IN).count();
                    long checkedOutCount = sessionRecords.stream().filter(item -> item.getStatus() == AttendanceRecordStatus.CHECKED_OUT).count();
                    long settledCount = sessionRecords.stream().filter(AttendanceRecordEntity::isSettled).count();
                    ScoreRuleEntity rule = ruleMap.get(session.getScoreRuleId());
                    // Inactive rules are hidden from display so legacy sessions
                    // referencing disabled rules no longer advertise them.
                    if (rule != null && rule.getStatus() != ScoreRuleStatus.ACTIVE) {
                        rule = null;
                    }
                    ActivityEntity activity = session.getActivityId() == null ? null : activityMap.get(session.getActivityId());
                    return new ManagerAttendanceSessionSummaryResponse(
                            session.getId(),
                            session.getClubId(),
                            defaultString(session.getTitle()),
                            session.getScoreRuleId(),
                            rule == null ? "" : defaultString(rule.getName()),
                            rule == null ? 0 : rule.getScoreDelta(),
                            session.getStatus().name(),
                            session.getShareToken(),
                            sessionRecords.size(),
                            (int) checkedInCount,
                            (int) checkedOutCount,
                            (int) settledCount,
                            session.getStartedAt(),
                            session.getEndsAt(),
                            session.getEndedAt(),
                            session.getSettledAt(),
                            session.getCreatedAt(),
                            session.getUpdatedAt(),
                            session.getActivityId(),
                            activity == null ? null : defaultString(activity.getTitle())
                    );
                })
                .toList();
    }

    private Map<Long, ActivityEntity> loadActivityMap(List<AttendanceSessionEntity> sessions) {
        List<Long> activityIds = sessions.stream()
                .map(AttendanceSessionEntity::getActivityId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        if (activityIds.isEmpty()) {
            return Map.of();
        }
        return activityRepository.findAllById(activityIds).stream()
                .collect(Collectors.toMap(ActivityEntity::getId, item -> item));
    }

    private AttendanceSessionEntity getRequiredSession(Long clubId, Long sessionId) {
        return attendanceSessionRepository.findByIdAndClubId(sessionId, clubId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "attendance session not found"));
    }

    /**
     * 供活动服务校验「签到活动」选择的积分规则是否可用。
     */
    public ScoreRuleEntity resolveAttendanceScoreRule(Long clubId, Long scoreRuleId) {
        return getValidScoreRuleForClub(clubId, scoreRuleId);
    }

    private ScoreRuleEntity getValidScoreRuleForClub(Long clubId, Long scoreRuleId) {
        ScoreRuleEntity rule = scoreRuleRepository.findById(scoreRuleId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "score rule not found"));
        if (rule.getStatus() != ScoreRuleStatus.ACTIVE) {
            throw new BusinessException(ErrorCode.CONFLICT, "score rule is inactive");
        }
        if (rule.getScopeType() == ScoreRuleScope.CLUB && !Objects.equals(rule.getClubId(), clubId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "score rule does not belong to the club");
        }
        if (rule.getScopeType() != ScoreRuleScope.GLOBAL && rule.getScopeType() != ScoreRuleScope.CLUB) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "score rule is unavailable for attendance");
        }
        return rule;
    }

    /**
     * 结算时不再校验规则启用状态：活动结束后即使规则被停用或被删除，也需要正常结束并落库。
     */
    private ScoreRuleEntity getSettlementScoreRule(Long clubId, Long scoreRuleId) {
        if (scoreRuleId == null) {
            return null;
        }
        ScoreRuleEntity rule = scoreRuleRepository.findById(scoreRuleId).orElse(null);
        if (rule == null) {
            return null;
        }
        if (rule.getScopeType() == ScoreRuleScope.CLUB && !Objects.equals(rule.getClubId(), clubId)) {
            return null;
        }
        return rule;
    }

    private ClubEntity getRequiredClub(Long clubId) {
        return clubRepository.findById(clubId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "club not found"));
    }

    private AuthenticatedUser requireSessionManagementAccess(Long clubId) {
        AuthenticatedUser currentUser = currentUserProvider.getRequiredUser();
        if (currentUser.role().isSystemAdmin()) {
            return currentUser;
        }
        if (currentUser.role() == UserRole.CLUB_MANAGER) {
            if (!clubManagerBindingRepository.existsByClubIdAndManagerUserId(clubId, currentUser.userId())) {
                throw new BusinessException(ErrorCode.FORBIDDEN, "manager cannot access this club");
            }
            return currentUser;
        }
        if (currentUser.role() == UserRole.STUDENT) {
            // 学生干部拥有「活动管理」或「签到管理」任一职务权限即可发放签到。
            clubDutyAccessService.requireAnyPermission(
                    clubId,
                    ClubDutyPermission.ATTENDANCE_MANAGEMENT,
                    ClubDutyPermission.ACTIVITY_MANAGEMENT
            );
            return currentUser;
        }
        throw new BusinessException(ErrorCode.FORBIDDEN, "attendance session permission denied");
    }

    private Map<Long, UserEntity> loadStudentUserMap(Set<Long> userIds) {
        if (userIds.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllByIdInAndRole(userIds, UserRole.STUDENT)
                .stream()
                .collect(Collectors.toMap(UserEntity::getId, item -> item));
    }

    private Map<Long, StudentInfoEntity> loadStudentInfoMap(Set<Long> userIds) {
        if (userIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, StudentInfoEntity> map = new LinkedHashMap<>();
        for (StudentInfoEntity item : studentInfoRepository.findAllByUserIdIn(userIds)) {
            StudentInfoEntity existing = map.get(item.getUserId());
            if (existing == null || isStudentInfoNewer(item, existing)) {
                map.put(item.getUserId(), item);
            }
        }
        return map;
    }

    private String resolveStudentDisplayName(Long userId,
                                             Map<Long, UserEntity> userMap,
                                             Map<Long, StudentInfoEntity> infoMap) {
        StudentInfoEntity info = infoMap.get(userId);
        String displayName = info == null ? null : trimToNull(info.getDisplayName());
        return displayName == null ? "" : displayName;
    }

    private boolean isStudentInfoNewer(StudentInfoEntity candidate, StudentInfoEntity current) {
        if (candidate.getUpdatedAt() != null && current.getUpdatedAt() != null) {
            return candidate.getUpdatedAt().isAfter(current.getUpdatedAt());
        }
        if (candidate.getUpdatedAt() != null) {
            return true;
        }
        if (current.getUpdatedAt() != null) {
            return false;
        }
        return candidate.getId() != null && current.getId() != null && candidate.getId() > current.getId();
    }

    private String defaultString(String value) {
        return value == null ? "" : value;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.trim();
        return normalized.isEmpty() ? null : normalized;
    }
}
