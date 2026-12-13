package com.scms.core.registration.dto;

import java.time.Instant;

public record ActivityRegistrationRosterResponse(
        Long registrationId,
        String status,
        Long userId,
        String username,
        String displayName,
        String studentNo,
        String grade,
        String className,
        Instant registeredAt
) {
}
