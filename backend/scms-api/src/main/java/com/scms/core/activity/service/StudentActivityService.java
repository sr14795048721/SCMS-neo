package com.scms.core.activity.service;

import com.scms.core.activity.dto.ActivityResponse;
import com.scms.core.activity.dto.AdminActivityMutationRequest;
import com.scms.core.activity.repository.ActivityRepository;
import com.scms.core.attendance.domain.AttendanceSessionEntity;
import com.scms.core.attendance.domain.AttendanceSessionStatus;
import com.scms.core.attendance.repository.AttendanceSessionRepository;
import com.scms.core.club.domain.ClubDutyPermission;
import com.scms.core.club.domain.ClubStudentMemberEntity;
import com.scms.core.club.repository.ClubStudentMemberRepository;
import com.scms.core.club.service.ClubDutyAccessService;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.registration.domain.RegistrationStatus;
import com.scms.core.registration.repository.RegistrationRepository;
import com.scms.core.security.AuthenticatedUser;
import com.scms.core.security.CurrentUserProvider;
import com.scms.core.user.domain.UserRole;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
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

    public StudentActivityService(ActivityRepository activityRepository,
                                  ClubStudentMemberRepository clubStudentMemberRepository,
                                  CurrentUserProvider currentUserProvider,
                                  ClubDutyAccessService clubDutyAccessService,
                                  RegistrationRepository registrationRepository,
                                  AttendanceSessionRepository attendanceSessionRepository) {
        this.activityRepository = activityRepository;
        this.clubStudentMemberRepository = clubStudentMemberRepository;
        this.currentUserProvider = currentUserProvider;
        this.clubDutyAccessService = clubDutyAccessService;
        this.registrationRepository = registrationRepository;
        this.attendanceSessionRepository = attendanceSessionRepository;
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
        entity.setActivityType(com.scms.core.activity.domain.ActivityType.NORMAL);
        entity.setRegistrationApprovalRequired(Boolean.TRUE.equals(request.registrationApprovalRequired()));
        entity.setStatus(com.scms.core.activity.domain.ActivityStatus.PUBLISHED);
        entity.setCreatedBy(student.userId());

        return toResponse(activityRepository.save(entity));
    }

    @Transactional
    public ActivityResponse update(Long activityId, AdminActivityMutationRequest request) {
        com.scms.core.activity.domain.ActivityEntity activity = activityRepository.findByIdForUpdate(activityId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "activity not found"));
        requireManageableActivity(activity, request.clubId());

        long registeredCount = registrationRepository.countByActivityIdAndStatus(activityId, RegistrationStatus.REGISTERED);
        validateMutationRequest(request, registeredCount, activity.getStatus() == com.scms.core.activity.domain.ActivityStatus.PUBLISHED);

        activity.setTitle(normalizeTitle(request.title()));
        activity.setDescription(trimToNull(request.description()));
        activity.setLocation(trimToNull(request.location()));
        activity.setStartTime(request.startTime());
        activity.setEndTime(request.endTime());
        activity.setCapacity(request.capacity());

        return toResponse(activityRepository.save(activity));
    }

    private AuthenticatedUser requireStudent() {
        AuthenticatedUser user = currentUserProvider.getRequiredUser();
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
