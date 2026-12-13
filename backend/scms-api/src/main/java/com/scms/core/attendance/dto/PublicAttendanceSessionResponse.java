package com.scms.core.attendance.dto;

import java.time.Instant;

public record PublicAttendanceSessionResponse(
        Long sessionId,
        String shareToken,
        Long clubId,
        String clubName,
        String title,
        String attendanceScope,
        String scoreRuleName,
        int scoreDelta,
        int totalMembers,
        int checkedInCount,
        Instant endsAt
) {
}
