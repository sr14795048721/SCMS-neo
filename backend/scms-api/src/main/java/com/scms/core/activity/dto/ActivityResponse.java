package com.scms.core.activity.dto;

import java.time.Instant;
import java.util.List;

public record ActivityResponse(
        Long id,
        Long clubId,
        String title,
        String description,
        String location,
        Instant startTime,
        Instant endTime,
        int capacity,
        String status,
        String activityType,
        boolean registrationApprovalRequired,
        Long attendanceScoreRuleId,
        String recurringType,
        List<Integer> recurringDays,
        Long createdBy,
        Instant createdAt,
        String openAttendanceShareToken
) {
}
