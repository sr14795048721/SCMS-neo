package com.scms.core.registration.dto;

import jakarta.validation.constraints.NotNull;

public record RegistrationReviewRequest(
        @NotNull Boolean approved
) {
}
