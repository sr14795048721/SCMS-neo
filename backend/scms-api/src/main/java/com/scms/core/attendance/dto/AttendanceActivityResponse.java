package com.scms.core.attendance.dto;

import java.time.Instant;
import java.util.List;

public record AttendanceActivityResponse(
        Long sessionId,
        Long clubId,
        String clubName,
        String title,
        String status,
        String attendanceScope,
        Instant endsAt,
        String scoreRuleName,
        int scoreDelta,
        int totalMembers,
        int checkedInCount,
        Long currentUserId,
        boolean memberOfClub,
        boolean checkedIn,
        List<AttendanceActivityMemberResponse> members
) {
}
