package com.scms.core.activity.service;

import com.scms.core.activity.domain.ActivityRecurrence;
import com.scms.core.activity.domain.ActivityRecurrenceType;
import com.scms.core.activity.domain.ActivityType;
import com.scms.core.activity.domain.AttendanceScope;
import com.scms.core.activity.dto.ActivityResponse;
import com.scms.core.activity.dto.AdminActivityMutationRequest;
import com.scms.core.activity.repository.ActivityRepository;
import com.scms.core.attendance.domain.AttendanceSessionEntity;
import com.scms.core.attendance.domain.AttendanceSessionStatus;
import com.scms.core.attendance.repository.AttendanceSessionRepository;
import com.scms.core.attendance.service.ManagerAttendanceSessionService;
import com.scms.core.audit.service.AuditService;
import com.scms.core.club.domain.ClubEntity;
import com.scms.core.club.domain.ClubDutyPermission;
import com.scms.core.club.domain.ClubStudentMemberEntity;
import com.scms.core.club.repository.ClubRepository;
import com.scms.core.club.repository.ClubStudentMemberRepository;
import com.scms.core.club.service.ClubDutyAccessService;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.event.DomainEvent;
import com.scms.core.event.DomainEventPublisher;
import com.scms.core.event.DomainEventTopics;
import com.scms.core.notification.service.NotificationService;
import com.scms.core.registration.domain.RegistrationStatus;
import com.scms.core.registration.repository.RegistrationRepository;
import com.scms.core.security.AuthenticatedUser;
import com.scms.core.security.CurrentUserProvider;
import com.scms.core.user.domain.UserEntity;
import com.scms.core.user.domain.UserRole;
import com.scms.core.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class StudentActivityService {

    private final ActivityRepository activityRepository;
    private final ClubStudentMemberRepository clubStudentMemberRepository;
    private final CurrentUserProvider currentUserProvider;
    private final ClubDutyAccessService clubDutyAccessService;
    private final RegistrationRepository registrationRepository;
    private final AttendanceSessionRepository attendanceSessionRepository;
    private final ClubRepository clubRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final DomainEventPublisher domainEventPublisher;
    private final ManagerAttendanceSessionService attendanceSessionService;

    public StudentActivityService(ActivityRepository activityRepository,
                                  ClubStudentMemberRepository clubStudentMemberRepository,
                                  CurrentUserProvider currentUserProvider,
                                  ClubDutyAccessService clubDutyAccessService,
                                  RegistrationRepository registrationRepository,
                                  AttendanceSessionRepository attendanceSessionRepository,
                                  ClubRepository clubRepository,
                                  UserRepository userRepository,
                                  NotificationService notificationService,
                                  AuditService auditService,
                                  DomainEventPublisher domainEventPublisher,
                                  ManagerAttendanceSessionService attendanceSessionService) {
        this.activityRepository = activityRepository;
        this.clubStudentMemberRepository = clubStudentMemberRepository;
        this.currentUserProvider = currentUserProvider;
        this.clubDutyAccessService = clubDutyAccessService;
        this.registrationRepository = registrationRepository;
        this.attendanceSessionRepository = attendanceSessionRepository;
        this.clubRepository = clubRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.domainEventPublisher = domainEventPublisher;
        this.attendanceSessionService = attendanceSessionService;
    }

    @Transactional(readOnly = true)
    public List<ActivityResponse> listMyClubActivities() {
        AuthenticatedUser student = requireStudent();
        List<ClubStudentMemberEntity> memberships =
                clubStudentMemberRepository.findAllByStudentUserIdOrderByCreatedAtAscIdAsc(student.userId());
        if (memberships.isEmpty()) {
            return List.of();
        }

        Long clubId = memberships.get(0).getClubId();
        List<com.scms.core.activity.domain.ActivityEntity> activities =
                activityRepository.findAllStudentVisibleByClubId(clubId);
        Map<Long, String> openAttendanceTokens = buildOpenAttendanceTokenMap(activities);
        return activities.stream()
                .map(activity -> toResponse(activity, openAttendanceTokens.get(activity.getId())))
                .toList();
    }

    /**
     * 找出每个活动当天仍在开放的签到场次，返回 activityId -> shareToken。
     */
    private Map<Long, String> buildOpenAttendanceTokenMap(List<com.scms.core.activity.domain.ActivityEntity> activities) {
        List<Long> activityIds = activities.stream()
                .map(com.scms.core.activity.domain.ActivityEntity::getId)
                .toList();
        if (activityIds.isEmpty()) {
            return Map.of();
        }
        Instant now = Instant.now();
        return attendanceSessionRepository
                .findAllByActivityIdInAndStatus(activityIds, AttendanceSessionStatus.OPEN)
                .stream()
                .filter(session -> session.getEndsAt() == null || session.getEndsAt().isAfter(now))
                .collect(Collectors.toMap(
                        AttendanceSessionEntity::getActivityId,
                        AttendanceSessionEntity::getShareToken,
                        (first, second) -> first
                ));
    }

    @Transactional
    public ActivityResponse create(AdminActivityMutationRequest request) {
        AuthenticatedUser student = requireStudent();
        requireManageableClub(request.clubId());
        validateMutationRequest(request, 0L, false);

        com.scms.core.activity.domain.ActivityEntity entity = new com.scms.core.activity.domain.ActivityEntity();
        entity.setClubId(request.clubId());
        entity.setTitle(normalizeTitle(request.title()));
        entity.setDescription(trimToNull(request.description()));
        entity.setLocation(trimToNull(request.location()));
        entity.setStartTime(request.startTime());
        entity.setEndTime(request.endTime());
        entity.setCapacity(request.capacity());
        ActivityType activityType = resolveActivityType(request.activityType());
        entity.setActivityType(activityType);
        entity.setRegistrationApprovalRequired(activityType == ActivityType.NORMAL
                && Boolean.TRUE.equals(request.registrationApprovalRequired()));
        entity.setAttendanceScoreRuleId(resolveAttendanceScoreRuleId(request.clubId(), activityType, request.attendanceScoreRuleId()));
        entity.setAttendanceScope(resolveAttendanceScope(activityType, request.attendanceScope()));
        entity.setRecurringType(resolveRecurrenceType(activityType, request.recurringType()));
        entity.setRecurringDays(resolveRecurrenceDays(entity.getRecurringType(), request.recurringDays()));
        entity.setStatus(com.scms.core.activity.domain.ActivityStatus.PUBLISHED);
        entity.setCreatedBy(student.userId());

        com.scms.core.activity.domain.ActivityEntity saved = activityRepository.save(entity);
        notifyClubStudentsActivityPublished(saved);
        publishActivityEvent(saved, student.userId());
        openAttendanceSessionForNewActivity(saved, student.userId());
        auditService.create("STUDENT_ACTIVITY_CREATED", student.userId(), "ACTIVITY", String.valueOf(saved.getId()), "Student cadre created an activity");
        return toResponse(saved);
    }

    @Transactional
    public ActivityResponse update(Long activityId, AdminActivityMutationRequest request) {
        com.scms.core.activity.domain.ActivityEntity activity = activityRepository.findByIdForUpdate(activityId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "activity not found"));
        requireManageableActivity(activity, request.clubId());

        long registeredCount = registrationRepository.countByActivityIdAndStatus(activityId, RegistrationStatus.REGISTERED);
        validateMutationRequest(request, registeredCount, activity.getStatus() == com.scms.core.activity.domain.ActivityStatus.PUBLISHED);

        ActivityType activityType = resolveActivityType(request.activityType());
        if (activity.getStatus() == com.scms.core.activity.domain.ActivityStatus.PUBLISHED
                && activityType != activity.getActivityType()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "published activity cannot change activity type");
        }

        activity.setTitle(normalizeTitle(request.title()));
        activity.setDescription(trimToNull(request.description()));
        activity.setLocation(trimToNull(request.location()));
        activity.setStartTime(request.startTime());
        activity.setEndTime(request.endTime());
        activity.setCapacity(request.capacity());
        activity.setActivityType(activityType);
        activity.setRegistrationApprovalRequired(activityType == ActivityType.NORMAL
                && Boolean.TRUE.equals(request.registrationApprovalRequired()));
        activity.setAttendanceScoreRuleId(resolveAttendanceScoreRuleId(activity.getClubId(), activityType, request.attendanceScoreRuleId()));
        activity.setAttendanceScope(resolveAttendanceScope(activityType, request.attendanceScope()));
        activity.setRecurringType(resolveRecurrenceType(activityType, request.recurringType()));
        activity.setRecurringDays(resolveRecurrenceDays(activity.getRecurringType(), request.recurringDays()));

        com.scms.core.activity.domain.ActivityEntity saved = activityRepository.save(activity);
        if (saved.getActivityType() == ActivityType.ATTENDANCE
                && saved.getStatus() == com.scms.core.activity.domain.ActivityStatus.PUBLISHED) {
            attendanceSessionService.syncOpenSessionForActivity(
                    saved.getClubId(),
                    saved.getId(),
                    saved.getTitle(),
                    saved.getEndTime()
            );
        }
        return toResponse(saved);
    }

    private void notifyClubStudentsActivityPublished(com.scms.core.activity.domain.ActivityEntity activity) {
        String title = trimToNull(activity.getTitle());
        String clubName = clubRepository.findById(activity.getClubId())
                .map(club -> trimToNull(club.getName()))
                .orElse(null);
        String activityName = title == null ? "Untitled activity" : title;
        String content = clubName == null
                ? "A club cadre published a new activity: " + activityName
                : "A club cadre published a new activity for " + clubName + ": " + activityName;

        List<Long> memberUserIds = clubStudentMemberRepository.findAllByClubId(activity.getClubId()).stream()
                .map(ClubStudentMemberEntity::getStudentUserId)
                .distinct()
                .toList();
        if (memberUserIds.isEmpty()) {
            return;
        }
        userRepository.findAllById(memberUserIds).stream()
                .filter(UserEntity::isEnabled)
                .map(UserEntity::getId)
                .forEach(studentUserId -> notificationService.create(
                        studentUserId,
                        "ACTIVITY",
                        "activity published",
                        content,
                        "/student/activities"
                ));
    }

    private void publishActivityEvent(com.scms.core.activity.domain.ActivityEntity activity, Long operatorId) {
        Map<String, Object> payload = new HashMap<>();
        payload.put("activityId", activity.getId());
        payload.put("clubId", activity.getClubId());
        payload.put("operatorId", operatorId);
        payload.put("title", activity.getTitle());
        domainEventPublisher.publish(new DomainEvent(
                DomainEventTopics.ACTIVITY_PUBLISHED,
                String.valueOf(activity.getId()),
                Instant.now(),
                payload
        ));
    }

    private AuthenticatedUser requireStudent() {        AuthenticatedUser user = currentUserProvider.getRequiredUser();
        if (user.role() != UserRole.STUDENT) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "student role required");
        }
        return user;
    }

    private void requireManageableActivity(com.scms.core.activity.domain.ActivityEntity activity, Long requestClubId) {
        if (requestClubId == null || !requestClubId.equals(activity.getClubId())) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "student cannot change activity club");
        }
        requireManageableClub(requestClubId);
    }

    private void requireManageableClub(Long clubId) {
        if (clubId == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "clubId is required");
        }
        clubDutyAccessService.requirePermission(clubId, ClubDutyPermission.ACTIVITY_MANAGEMENT);
    }

    /**
     * 干部创建的签到活动即时发布，发布即按教师端同款规则自动开启首场次。
     */
    private void openAttendanceSessionForNewActivity(com.scms.core.activity.domain.ActivityEntity activity, Long operatorId) {
        if (activity.getActivityType() != ActivityType.ATTENDANCE) {
            return;
        }
        if (activity.getRecurringType() != ActivityRecurrenceType.NONE) {
            if (ActivityRecurrence.matchesToday(activity)) {
                attendanceSessionService.openSessionForActivity(
                        activity.getClubId(),
                        activity.getId(),
                        activity.getTitle(),
                        activity.getAttendanceScoreRuleId(),
                        ActivityRecurrence.endOfDayInstant(LocalDate.now(ActivityRecurrence.ZONE)),
                        operatorId
                );
            }
        } else {
            attendanceSessionService.openSessionForActivity(
                    activity.getClubId(),
                    activity.getId(),
                    activity.getTitle(),
                    activity.getAttendanceScoreRuleId(),
                    activity.getEndTime(),
                    operatorId
            );
        }
    }

    private ActivityType resolveActivityType(String rawType) {
        String normalized = trimToNull(rawType);
        if (normalized == null) {
            return ActivityType.NORMAL;
        }
        try {
            return ActivityType.valueOf(normalized.toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "invalid activity type");
        }
    }

    private AttendanceScope resolveAttendanceScope(ActivityType activityType, String rawScope) {
        if (activityType != ActivityType.ATTENDANCE) {
            return AttendanceScope.SELF;
        }
        String normalized = trimToNull(rawScope);
        if (normalized == null) {
            return AttendanceScope.SELF;
        }
        try {
            return AttendanceScope.valueOf(normalized.toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "invalid attendance scope");
        }
    }

    private ActivityRecurrenceType resolveRecurrenceType(ActivityType activityType, String rawType) {
        if (activityType != ActivityType.ATTENDANCE) {
            return ActivityRecurrenceType.NONE;
        }
        String normalized = trimToNull(rawType);
        if (normalized == null) {
            return ActivityRecurrenceType.NONE;
        }
        try {
            return ActivityRecurrenceType.valueOf(normalized.toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "invalid recurring type");
        }
    }

    private String resolveRecurrenceDays(ActivityRecurrenceType recurringType, java.util.List<Integer> days) {
        if (recurringType == null || recurringType == ActivityRecurrenceType.NONE) {
            return null;
        }
        java.util.List<Integer> normalized = days == null
                ? java.util.List.of()
                : days.stream().filter(day -> day != null && day >= 1)
                        .map(Integer::intValue)
                        .distinct()
                        .toList();
        if (normalized.isEmpty()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "recurring days are required for recurring activities");
        }
        int max = recurringType == ActivityRecurrenceType.WEEKLY ? 7 : 31;
        boolean invalid = normalized.stream().anyMatch(day -> day > max);
        if (invalid) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "recurring days out of range");
        }
        return ActivityRecurrence.formatDays(normalized);
    }

    private Long resolveAttendanceScoreRuleId(Long clubId, ActivityType activityType, Long scoreRuleId) {
        if (activityType != ActivityType.ATTENDANCE) {
            return null;
        }
        if (scoreRuleId == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "attendance score rule is required");
        }
        return attendanceSessionService.resolveAttendanceScoreRule(clubId, scoreRuleId).getId();
    }

    private void validateMutationRequest(AdminActivityMutationRequest request, long registeredCount, boolean published) {
        if (!request.endTime().isAfter(request.startTime())) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "endTime must be after startTime");
        }
        if (request.capacity() < 1) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "capacity must be greater than 0");
        }
        if (published && request.capacity() < registeredCount) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "capacity cannot be less than current registrations");
        }
    }

    private String normalizeTitle(String title) {
        String normalized = trimToNull(title);
        if (normalized == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "title is required");
        }
        return normalized;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String normalized = value.trim();
        return normalized.isEmpty() ? null : normalized;
    }

    private ActivityResponse toResponse(com.scms.core.activity.domain.ActivityEntity entity) {
        return toResponse(entity, null);
    }

    private ActivityResponse toResponse(com.scms.core.activity.domain.ActivityEntity entity, String openAttendanceShareToken) {
        return new ActivityResponse(
                entity.getId(),
                entity.getClubId(),
                entity.getTitle(),
                entity.getDescription(),
                entity.getLocation(),
                entity.getStartTime(),
                entity.getEndTime(),
                entity.getCapacity(),
                entity.getStatus().name(),
                entity.getActivityType().name(),
                entity.isRegistrationApprovalRequired(),
                entity.getAttendanceScoreRuleId(),
                entity.getRecurringType().name(),
                com.scms.core.activity.domain.ActivityRecurrence.parseDays(entity.getRecurringDays()),
                entity.getCreatedBy(),
                entity.getCreatedAt(),
                openAttendanceShareToken
        );
    }
}
