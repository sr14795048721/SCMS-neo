package com.scms.core.attendance.service;

import com.scms.core.attendance.domain.AttendanceRecordEntity;
import com.scms.core.attendance.domain.AttendanceRecordStatus;
import com.scms.core.attendance.domain.AttendanceSessionEntity;
import com.scms.core.attendance.domain.AttendanceSessionStatus;
import com.scms.core.attendance.dto.AttendanceActivityMemberResponse;
import com.scms.core.attendance.dto.AttendanceActivityResponse;
import com.scms.core.attendance.dto.AttendanceCheckInRequest;
import com.scms.core.attendance.dto.PublicAttendanceSessionResponse;
import com.scms.core.attendance.repository.AttendanceRecordRepository;
import com.scms.core.attendance.repository.AttendanceSessionRepository;
import com.scms.core.activity.domain.ActivityEntity;
import com.scms.core.activity.domain.AttendanceScope;
import com.scms.core.activity.repository.ActivityRepository;
import com.scms.core.audit.service.AuditService;
import com.scms.core.club.repository.ClubRepository;
import com.scms.core.club.repository.ClubStudentMemberRepository;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.score.domain.ScoreRuleEntity;
import com.scms.core.score.domain.ScoreRuleStatus;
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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class AttendanceActivityService {

    private final AttendanceSessionRepository attendanceSessionRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final ActivityRepository activityRepository;
    private final ClubRepository clubRepository;
    private final ClubStudentMemberRepository clubStudentMemberRepository;
    private final ScoreRuleRepository scoreRuleRepository;
    private final StudentInfoRepository studentInfoRepository;
    private final UserRepository userRepository;
    private final CurrentUserProvider currentUserProvider;
    private final AuditService auditService;

    public AttendanceActivityService(AttendanceSessionRepository attendanceSessionRepository,
                                     AttendanceRecordRepository attendanceRecordRepository,
                                     ActivityRepository activityRepository,
                                     ClubRepository clubRepository,
                                     ClubStudentMemberRepository clubStudentMemberRepository,
                                     ScoreRuleRepository scoreRuleRepository,
                                     StudentInfoRepository studentInfoRepository,
                                     UserRepository userRepository,
                                     CurrentUserProvider currentUserProvider,
                                     AuditService auditService) {
        this.attendanceSessionRepository = attendanceSessionRepository;
        this.attendanceRecordRepository = attendanceRecordRepository;
        this.activityRepository = activityRepository;
        this.clubRepository = clubRepository;
        this.clubStudentMemberRepository = clubStudentMemberRepository;
        this.scoreRuleRepository = scoreRuleRepository;
        this.studentInfoRepository = studentInfoRepository;
        this.userRepository = userRepository;
        this.currentUserProvider = currentUserProvider;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public AttendanceActivityResponse getActivity(String shareToken) {
        AttendanceSessionEntity session = getRequiredSession(shareToken);
        return buildActivity(session, currentUserProvider.getOptionalUser());
    }

    @Transactional(readOnly = true)
    public List<PublicAttendanceSessionResponse> listPublicOpenSessions() {
        List<AttendanceSessionEntity> sessions = attendanceSessionRepository.findAllByStatus(AttendanceSessionStatus.OPEN);
        Instant now = Instant.now();
        List<PublicAttendanceSessionResponse> result = new ArrayList<>();
        for (AttendanceSessionEntity session : sessions) {
            if (session.getActivityId() == null) {
                continue;
            }
            AttendanceScope scope = activityRepository.findById(session.getActivityId())
                    .map(ActivityEntity::getAttendanceScope)
                    .orElse(AttendanceScope.SELF);
            if (scope == AttendanceScope.SELF) {
                continue;
            }
            if (session.getEndsAt() != null && !now.isBefore(session.getEndsAt())) {
                continue;
            }
            result.add(buildPublicSessionResponse(session, scope));
        }
        result.sort(Comparator.comparing(PublicAttendanceSessionResponse::endsAt,
                Comparator.nullsLast(Comparator.naturalOrder())));
        return result;
    }

    @Transactional
    public AttendanceActivityResponse checkIn(String shareToken, AttendanceCheckInRequest request) {
        AttendanceSessionEntity session = getRequiredSession(shareToken);
        if (session.getStatus() != AttendanceSessionStatus.OPEN) {
            throw new BusinessException(ErrorCode.CONFLICT, "attendance activity has ended");
        }
        Instant now = Instant.now();
        if (session.getEndsAt() != null && !now.isBefore(session.getEndsAt())) {
            throw new BusinessException(ErrorCode.CONFLICT, "attendance activity has ended");
        }

        AuthenticatedUser currentUser = currentUserProvider.getOptionalUser();
        AttendanceScope scope = resolveSessionScope(session);

        String targetName = trimToNull(request == null ? null : request.studentName());
        String targetClass = trimToNull(request == null ? null : request.className());

        if (targetName != null || targetClass != null) {
            if (targetName == null || targetClass == null) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR, "student name and class are required for proxy check-in");
            }
            if (scope == AttendanceScope.SELF) {
                throw new BusinessException(ErrorCode.FORBIDDEN, "proxy check-in is not allowed for this activity");
            }
            if (scope == AttendanceScope.CLUB_OPEN && currentUser == null) {
                throw new BusinessException(ErrorCode.UNAUTHORIZED, "authentication required for proxy check-in");
            }
            return proxyCheckIn(session, targetName, targetClass, now, currentUser);
        }

        if (currentUser == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "authentication required for attendance check-in");
        }
        if (currentUser.role() != UserRole.STUDENT) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "student role required for attendance check-in");
        }
        if (!clubStudentMemberRepository.existsByClubIdAndStudentUserId(session.getClubId(), currentUser.userId())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "only club members can check in");
        }

        AttendanceRecordEntity record = attendanceRecordRepository
                .findBySessionIdAndStudentUserId(session.getId(), currentUser.userId())
                .orElseGet(() -> {
                    AttendanceRecordEntity created = new AttendanceRecordEntity();
                    created.setSessionId(session.getId());
                    created.setStudentUserId(currentUser.userId());
                    created.setStatus(AttendanceRecordStatus.PENDING);
                    created.setSettled(false);
                    return created;
                });
        if (record.getCheckInAt() != null || record.getStatus() != AttendanceRecordStatus.PENDING) {
            throw new BusinessException(ErrorCode.CONFLICT, "you have already checked in");
        }

        record.setCheckInAt(now);
        record.setStatus(AttendanceRecordStatus.CHECKED_IN);
        attendanceRecordRepository.save(record);

        auditService.create(
                "ATTENDANCE_CHECKED_IN",
                currentUser.userId(),
                "ATTENDANCE_SESSION",
                String.valueOf(session.getId()),
                "Student checked in to attendance activity"
        );
        return buildActivity(session, currentUser);
    }

    private AttendanceActivityResponse proxyCheckIn(AttendanceSessionEntity session,
                                                    String targetName,
                                                    String targetClass,
                                                    Instant now,
                                                    AuthenticatedUser operator) {
        List<AttendanceRecordEntity> records = attendanceRecordRepository
                .findAllBySessionIdOrderByCreatedAtAscIdAsc(session.getId());
        Set<Long> studentIds = records.stream()
                .map(AttendanceRecordEntity::getStudentUserId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<Long, StudentInfoEntity> infoMap = loadStudentInfoMap(studentIds);

        List<AttendanceRecordEntity> matched = records.stream()
                .filter(record -> {
                    StudentInfoEntity info = infoMap.get(record.getStudentUserId());
                    return info != null
                            && matchesNormalized(info.getDisplayName(), targetName)
                            && matchesClass(info, targetClass);
                })
                .toList();

        if (matched.isEmpty()) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "no member matches the given name and class");
        }
        if (matched.size() > 1) {
            throw new BusinessException(ErrorCode.CONFLICT, "multiple members match the given name and class");
        }

        AttendanceRecordEntity record = matched.get(0);
        if (record.getCheckInAt() != null || record.getStatus() != AttendanceRecordStatus.PENDING) {
            throw new BusinessException(ErrorCode.CONFLICT, "this member has already checked in");
        }

        record.setCheckInAt(now);
        record.setStatus(AttendanceRecordStatus.CHECKED_IN);
        attendanceRecordRepository.save(record);

        String operatorId = operator == null ? "anonymous" : String.valueOf(operator.userId());
        auditService.create(
                "ATTENDANCE_CHECKED_IN_PROXY",
                operator == null ? null : operator.userId(),
                "ATTENDANCE_SESSION",
                String.valueOf(session.getId()),
                "Proxy check-in for student " + targetName + " (" + targetClass + ") by " + operatorId
        );
        return buildActivity(session, operator);
    }

    private boolean matchesNormalized(String actual, String expected) {
        String normalizedActual = normalizeForMatch(actual);
        String normalizedExpected = normalizeForMatch(expected);
        return !normalizedExpected.isEmpty() && normalizedActual.equals(normalizedExpected);
    }

    /**
     * Class input is flexible: students may type the class name, the grade label,
     * or a grade + class combination like "高一 6" while stored data keeps them separate.
     */
    private boolean matchesClass(StudentInfoEntity info, String expectedClass) {
        String expected = normalizeClassForMatch(expectedClass);
        if (expected.isEmpty()) {
            return false;
        }
        String gradeLabel = gradeDisplayName(info.getGrade());
        String className = normalizeClassForMatch(info.getClassName());
        Set<String> candidates = new LinkedHashSet<>();
        candidates.add(className);
        candidates.add(normalizeClassForMatch(gradeLabel));
        candidates.add(normalizeClassForMatch(gradeLabel) + className);
        candidates.add(className + normalizeClassForMatch(gradeLabel));
        candidates.remove("");
        return candidates.contains(expected);
    }

    /**
     * Students often type class names with the 班 suffix or parentheses,
     * e.g. "高二(8)班", while stored class names are plain numbers like "8".
     */
    private String normalizeClassForMatch(String value) {
        String normalized = normalizeForMatch(value);
        normalized = normalized.replace("（", "").replace("）", "")
                .replace("(", "").replace(")", "");
        if (normalized.endsWith("班")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        return normalized;
    }

    private String gradeDisplayName(String grade) {
        if (grade == null) {
            return "";
        }
        return switch (grade.trim().toUpperCase(Locale.ROOT)) {
            case "HIGH_1" -> "高一";
            case "HIGH_2" -> "高二";
            case "HIGH_3" -> "高三";
            default -> grade.trim();
        };
    }

    private String normalizeForMatch(String value) {
        if (value == null) {
            return "";
        }
        return value.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", "");
    }

    private AttendanceScope resolveSessionScope(AttendanceSessionEntity session) {
        if (session.getActivityId() == null) {
            return AttendanceScope.SELF;
        }
        return activityRepository.findById(session.getActivityId())
                .map(ActivityEntity::getAttendanceScope)
                .orElse(AttendanceScope.SELF);
    }

    /**
     * Inactive score rules are hidden from attendance displays so legacy sessions
     * referencing disabled rules no longer advertise them.
     */
    private ScoreRuleEntity resolveActiveRule(Long ruleId) {
        if (ruleId == null) {
            return null;
        }
        ScoreRuleEntity rule = scoreRuleRepository.findById(ruleId).orElse(null);
        return rule != null && rule.getStatus() == ScoreRuleStatus.ACTIVE ? rule : null;
    }

    private PublicAttendanceSessionResponse buildPublicSessionResponse(AttendanceSessionEntity session, AttendanceScope scope) {
        List<AttendanceRecordEntity> records = attendanceRecordRepository
                .findAllBySessionIdOrderByCreatedAtAscIdAsc(session.getId());
        long checkedInCount = records.stream()
                .filter(record -> record.getStatus() == AttendanceRecordStatus.CHECKED_IN
                        || record.getStatus() == AttendanceRecordStatus.CHECKED_OUT)
                .count();
        ScoreRuleEntity rule = resolveActiveRule(session.getScoreRuleId());
        String clubName = clubRepository.findById(session.getClubId())
                .map(club -> club.getName() == null ? "" : club.getName())
                .orElse("");

        return new PublicAttendanceSessionResponse(
                session.getId(),
                session.getShareToken(),
                session.getClubId(),
                clubName,
                defaultString(session.getTitle()),
                scope.name(),
                rule == null ? "" : defaultString(rule.getName()),
                rule == null ? 0 : rule.getScoreDelta(),
                records.size(),
                (int) checkedInCount,
                session.getEndsAt()
        );
    }

    private AttendanceActivityResponse buildActivity(AttendanceSessionEntity session, AuthenticatedUser currentUser) {
        Long currentUserId = currentUser == null ? null : currentUser.userId();

        List<AttendanceRecordEntity> records = attendanceRecordRepository
                .findAllBySessionIdOrderByCreatedAtAscIdAsc(session.getId());
        Set<Long> studentIds = records.stream()
                .map(AttendanceRecordEntity::getStudentUserId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<Long, UserEntity> userMap = loadStudentUserMap(studentIds);
        Map<Long, StudentInfoEntity> infoMap = loadStudentInfoMap(studentIds);
        ScoreRuleEntity rule = resolveActiveRule(session.getScoreRuleId());
        String clubName = clubRepository.findById(session.getClubId())
                .map(club -> club.getName() == null ? "" : club.getName())
                .orElse("");

        boolean memberOfClub = currentUser != null && clubStudentMemberRepository
                .existsByClubIdAndStudentUserId(session.getClubId(), currentUserId);

        List<AttendanceActivityMemberResponse> members = records.stream()
                .filter(record -> userMap.containsKey(record.getStudentUserId()))
                .sorted(Comparator
                        .comparing(
                                (AttendanceRecordEntity item) -> resolveDisplayName(item.getStudentUserId(), infoMap),
                                Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)
                        )
                        .thenComparing(AttendanceRecordEntity::getStudentUserId))
                .map(record -> {
                    StudentInfoEntity info = infoMap.get(record.getStudentUserId());
                    boolean checkedIn = record.getStatus() == AttendanceRecordStatus.CHECKED_IN
                            || record.getStatus() == AttendanceRecordStatus.CHECKED_OUT;
                    return new AttendanceActivityMemberResponse(
                            record.getStudentUserId(),
                            defaultString(resolveDisplayName(record.getStudentUserId(), infoMap)),
                            info == null ? "" : defaultString(info.getGrade()),
                            info == null ? "" : defaultString(info.getClassName()),
                            checkedIn,
                            Objects.equals(record.getStudentUserId(), currentUserId),
                            record.getCheckInAt()
                    );
                })
                .toList();

        boolean checkedIn = members.stream()
                .anyMatch(member -> member.currentUser() && member.checkedIn());

        return new AttendanceActivityResponse(
                session.getId(),
                session.getClubId(),
                clubName,
                defaultString(session.getTitle()),
                session.getStatus().name(),
                resolveSessionScope(session).name(),
                session.getEndsAt(),
                rule == null ? "" : defaultString(rule.getName()),
                rule == null ? 0 : rule.getScoreDelta(),
                members.size(),
                (int) members.stream().filter(AttendanceActivityMemberResponse::checkedIn).count(),
                currentUserId,
                memberOfClub,
                checkedIn,
                members
        );
    }

    private AttendanceSessionEntity getRequiredSession(String shareToken) {
        String token = shareToken == null ? "" : shareToken.trim();
        if (token.isEmpty()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "attendance share token is required");
        }
        return attendanceSessionRepository.findByShareToken(token)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "attendance activity not found"));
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

    private String resolveDisplayName(Long userId, Map<Long, StudentInfoEntity> infoMap) {
        StudentInfoEntity info = infoMap.get(userId);
        String displayName = info == null ? null : trimToNull(info.getDisplayName());
        return displayName == null ? null : displayName;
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
