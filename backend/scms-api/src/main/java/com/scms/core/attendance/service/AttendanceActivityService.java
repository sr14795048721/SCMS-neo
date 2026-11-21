package com.scms.core.attendance.service;

import com.scms.core.attendance.domain.AttendanceRecordEntity;
import com.scms.core.attendance.domain.AttendanceRecordStatus;
import com.scms.core.attendance.domain.AttendanceSessionEntity;
import com.scms.core.attendance.domain.AttendanceSessionStatus;
import com.scms.core.attendance.dto.AttendanceActivityMemberResponse;
import com.scms.core.attendance.dto.AttendanceActivityResponse;
import com.scms.core.attendance.repository.AttendanceRecordRepository;
import com.scms.core.attendance.repository.AttendanceSessionRepository;
import com.scms.core.audit.service.AuditService;
import com.scms.core.club.repository.ClubRepository;
import com.scms.core.club.repository.ClubStudentMemberRepository;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.score.domain.ScoreRuleEntity;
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
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class AttendanceActivityService {

    private final AttendanceSessionRepository attendanceSessionRepository;
    private final AttendanceRecordRepository attendanceRecordRepository;
    private final ClubRepository clubRepository;
    private final ClubStudentMemberRepository clubStudentMemberRepository;
    private final ScoreRuleRepository scoreRuleRepository;
    private final StudentInfoRepository studentInfoRepository;
    private final UserRepository userRepository;
    private final CurrentUserProvider currentUserProvider;
    private final AuditService auditService;

    public AttendanceActivityService(AttendanceSessionRepository attendanceSessionRepository,
                                     AttendanceRecordRepository attendanceRecordRepository,
                                     ClubRepository clubRepository,
                                     ClubStudentMemberRepository clubStudentMemberRepository,
                                     ScoreRuleRepository scoreRuleRepository,
                                     StudentInfoRepository studentInfoRepository,
                                     UserRepository userRepository,
                                     CurrentUserProvider currentUserProvider,
                                     AuditService auditService) {
        this.attendanceSessionRepository = attendanceSessionRepository;
        this.attendanceRecordRepository = attendanceRecordRepository;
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
        return buildActivity(getRequiredSession(shareToken));
    }

    @Transactional
    public AttendanceActivityResponse checkIn(String shareToken) {
        AuthenticatedUser currentUser = currentUserProvider.getRequiredUser();
        if (currentUser.role() != UserRole.STUDENT) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "student role required for attendance check-in");
        }

        AttendanceSessionEntity session = getRequiredSession(shareToken);
        if (session.getStatus() != AttendanceSessionStatus.OPEN) {
            throw new BusinessException(ErrorCode.CONFLICT, "attendance activity has ended");
        }
        Instant now = Instant.now();
        if (session.getEndsAt() != null && !now.isBefore(session.getEndsAt())) {
            throw new BusinessException(ErrorCode.CONFLICT, "attendance activity has ended");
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
        return buildActivity(session);
    }

    private AttendanceActivityResponse buildActivity(AttendanceSessionEntity session) {
        AuthenticatedUser currentUser = currentUserProvider.getRequiredUser();
        Long currentUserId = currentUser.userId();

        List<AttendanceRecordEntity> records = attendanceRecordRepository
                .findAllBySessionIdOrderByCreatedAtAscIdAsc(session.getId());
        Set<Long> studentIds = records.stream()
                .map(AttendanceRecordEntity::getStudentUserId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Map<Long, UserEntity> userMap = loadStudentUserMap(studentIds);
        Map<Long, StudentInfoEntity> infoMap = loadStudentInfoMap(studentIds);
        ScoreRuleEntity rule = session.getScoreRuleId() == null
                ? null
                : scoreRuleRepository.findById(session.getScoreRuleId()).orElse(null);
        String clubName = clubRepository.findById(session.getClubId())
                .map(club -> club.getName() == null ? "" : club.getName())
                .orElse("");

        boolean memberOfClub = clubStudentMemberRepository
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
