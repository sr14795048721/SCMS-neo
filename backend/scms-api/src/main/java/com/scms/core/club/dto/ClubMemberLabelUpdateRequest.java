package com.scms.core.club.dto;

import com.scms.core.club.domain.ClubMemberLabel;
import jakarta.validation.constraints.NotNull;

public record ClubMemberLabelUpdateRequest(@NotNull ClubMemberLabel label) {
}
