package com.scms.core.club.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record ClubMemberPermissionsUpdateRequest(
        @NotNull(message = "permissions is required")
        @Size(max = 20, message = "permissions too many")
        List<String> permissions
) {
}
