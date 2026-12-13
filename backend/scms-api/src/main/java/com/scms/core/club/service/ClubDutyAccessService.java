package com.scms.core.club.service;

import com.scms.core.club.domain.ClubDutyEntity;
import com.scms.core.club.domain.ClubDutyPermission;
import com.scms.core.club.domain.ClubStudentMemberEntity;
import com.scms.core.club.repository.ClubDutyRepository;
import com.scms.core.club.repository.ClubStudentMemberRepository;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.security.AuthenticatedUser;
import com.scms.core.security.CurrentUserProvider;
import com.scms.core.user.domain.UserRole;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

@Service
public class ClubDutyAccessService {

    private final ClubStudentMemberRepository clubStudentMemberRepository;
    private final ClubDutyRepository clubDutyRepository;
    private final CurrentUserProvider currentUserProvider;

    public ClubDutyAccessService(ClubStudentMemberRepository clubStudentMemberRepository,
                                 ClubDutyRepository clubDutyRepository,
                                 CurrentUserProvider currentUserProvider) {
        this.clubStudentMemberRepository = clubStudentMemberRepository;
        this.clubDutyRepository = clubDutyRepository;
        this.currentUserProvider = currentUserProvider;
    }

    public AuthenticatedUser requireStudent() {
        AuthenticatedUser user = currentUserProvider.getRequiredUser();
        if (user.role() != UserRole.STUDENT) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "student role required");
        }
        return user;
    }

    public ClubStudentMemberEntity requireMembership(Long clubId) {
        AuthenticatedUser student = requireStudent();
        return clubStudentMemberRepository.findByClubIdAndStudentUserId(clubId, student.userId())
                .orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN, "student club membership required"));
    }

    public ClubStudentMemberEntity requirePermission(Long clubId, ClubDutyPermission permission) {
        ClubStudentMemberEntity membership = requireMembership(clubId);
        if (!hasPermission(membership, permission)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "student duty permission denied");
        }
        return membership;
    }

    public ClubStudentMemberEntity requireAnyPermission(Long clubId, ClubDutyPermission... permissions) {
        ClubStudentMemberEntity membership = requireMembership(clubId);
        for (ClubDutyPermission permission : permissions) {
            if (hasPermission(membership, permission)) {
                return membership;
            }
        }
        throw new BusinessException(ErrorCode.FORBIDDEN, "student duty permission denied");
    }

    public boolean hasPermission(ClubStudentMemberEntity membership, ClubDutyPermission permission) {
        if (membership == null || permission == null) {
            return false;
        }
        if (hasExtraPermission(membership, permission)) {
            return true;
        }
        if (membership.getDutyId() == null) {
            return false;
        }
        ClubDutyEntity duty = clubDutyRepository.findById(membership.getDutyId()).orElse(null);
        return duty != null && duty.getPermissions().contains(permission);
    }

    /**
     * 成员有效权限 = 职务权限 + 个人附加权限（extra_permissions）。
     */
    public List<ClubDutyPermission> getEffectivePermissions(ClubStudentMemberEntity membership) {
        if (membership == null) {
            return List.of();
        }
        Set<ClubDutyPermission> merged = new LinkedHashSet<>();
        for (ClubDutyPermission permission : ClubDutyPermission.values()) {
            if (hasExtraPermission(membership, permission)) {
                merged.add(permission);
            }
        }
        if (membership.getDutyId() != null) {
            clubDutyRepository.findById(membership.getDutyId())
                    .ifPresent(duty -> merged.addAll(duty.getPermissions()));
        }
        return List.copyOf(merged);
    }

    public ClubDutyEntity getDuty(ClubStudentMemberEntity membership) {
        if (membership == null || membership.getDutyId() == null) {
            return null;
        }
        return clubDutyRepository.findById(membership.getDutyId()).orElse(null);
    }

    public List<String> getExtraPermissionValues(ClubStudentMemberEntity membership) {
        if (membership == null || membership.getExtraPermissions() == null
                || membership.getExtraPermissions().isBlank()) {
            return List.of();
        }
        return Arrays.stream(membership.getExtraPermissions().split(","))
                .map(String::trim)
                .filter(item -> !item.isEmpty())
                .map(item -> {
                    for (ClubDutyPermission permission : ClubDutyPermission.values()) {
                        if (permission.name().equalsIgnoreCase(item)) {
                            return permission.name();
                        }
                    }
                    return null;
                })
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }

    private boolean hasExtraPermission(ClubStudentMemberEntity membership, ClubDutyPermission permission) {
        String raw = membership.getExtraPermissions();
        if (raw == null || raw.isBlank()) {
            return false;
        }
        for (String item : raw.split(",")) {
            if (item.trim().equalsIgnoreCase(permission.name())) {
                return true;
            }
        }
        return false;
    }
}
