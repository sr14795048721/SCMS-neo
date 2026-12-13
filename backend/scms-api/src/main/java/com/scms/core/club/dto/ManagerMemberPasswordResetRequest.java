package com.scms.core.club.dto;

import jakarta.validation.constraints.NotBlank;

public record ManagerMemberPasswordResetRequest(@NotBlank String newPassword) {
}
