package com.scms.core.attendance.dto;

import java.time.Instant;

public record AttendanceActivityMemberResponse(
        Long studentUserId,
        String displayName,
        String grade,
        String className,
        boolean checkedIn,
        boolean currentUser,
        Instant checkInAt
) {
}
