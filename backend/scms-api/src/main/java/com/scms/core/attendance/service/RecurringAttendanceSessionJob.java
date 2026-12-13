package com.scms.core.attendance.service;

import com.scms.core.activity.domain.ActivityEntity;
import com.scms.core.activity.domain.ActivityRecurrence;
import com.scms.core.activity.domain.ActivityRecurrenceType;
import com.scms.core.activity.domain.ActivityStatus;
import com.scms.core.activity.domain.ActivityType;
import com.scms.core.activity.repository.ActivityRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

/**
 * 长期（周期）签到活动：在开放日自动开启当日签到场次。
 * openSessionForActivity 幂等（已有 OPEN 场次则直接返回），因此按小时重复触发安全。
 */
@Component
public class RecurringAttendanceSessionJob {

    private static final Logger log = LoggerFactory.getLogger(RecurringAttendanceSessionJob.class);

    private final ActivityRepository activityRepository;
    private final ManagerAttendanceSessionService attendanceSessionService;

    public RecurringAttendanceSessionJob(ActivityRepository activityRepository,
                                         ManagerAttendanceSessionService attendanceSessionService) {
        this.activityRepository = activityRepository;
        this.attendanceSessionService = attendanceSessionService;
    }

    @Scheduled(fixedDelay = 3600_000L, initialDelay = 30_000L)
    public void openRecurringSessions() {
        List<ActivityEntity> activities = activityRepository
                .findAllByStatusAndActivityType(ActivityStatus.PUBLISHED, ActivityType.ATTENDANCE);
        LocalDate today = LocalDate.now(ActivityRecurrence.ZONE);
        for (ActivityEntity activity : activities) {
            if (activity.getRecurringType() == null || activity.getRecurringType() == ActivityRecurrenceType.NONE) {
                continue;
            }
            if (!ActivityRecurrence.matchesToday(activity.getRecurringType(), activity.getRecurringDays(), today)) {
                continue;
            }
            try {
                attendanceSessionService.openSessionForActivity(
                        activity.getClubId(),
                        activity.getId(),
                        activity.getTitle(),
                        activity.getAttendanceScoreRuleId(),
                        ActivityRecurrence.endOfDayInstant(today),
                        activity.getCreatedBy()
                );
            } catch (Exception ex) {
                log.warn("recurring attendance session open failed for activity {}: {}",
                        activity.getId(), ex.getMessage());
            }
        }
    }
}
