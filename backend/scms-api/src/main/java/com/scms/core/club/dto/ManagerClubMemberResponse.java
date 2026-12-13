package com.scms.core.club.dto;

import java.time.Instant;

public record ManagerClubMemberResponse(
        Long userId,
        String username,
        String displayName,
        String studentNo,
        String grade,
        String className,
        String role,
        String memberLabel,
        Long dutyId,
        String dutyName,
        java.util.List<String> dutyPermissions,
        java.util.List<String> extraPermissions,
        Instant joinedAt,
        String revealedPassword,
        boolean loginLocked
) {
}
