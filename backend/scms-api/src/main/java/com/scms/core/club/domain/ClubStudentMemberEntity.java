package com.scms.core.club.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;

@Entity
@Table(
        name = "club_student_members",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_club_student_member", columnNames = {"club_id", "student_user_id"}),
                @UniqueConstraint(name = "uk_club_student_member_user", columnNames = {"student_user_id"})
        }
)
public class ClubStudentMemberEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "club_id", nullable = false)
    private Long clubId;

    @Column(name = "student_user_id", nullable = false)
    private Long studentUserId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private ClubMemberRole role = ClubMemberRole.MEMBER;

    @Enumerated(EnumType.STRING)
    @Column(name = "member_label", nullable = false, length = 16)
    private ClubMemberLabel memberLabel = ClubMemberLabel.FORMAL;

    @Column(name = "duty_id")
    private Long dutyId;

    /**
     * 成员个人附加权限（逗号分隔），与职务权限合并后生效。
     */
    @Column(name = "extra_permissions", length = 200)
    private String extraPermissions;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public Long getClubId() {
        return clubId;
    }

    public void setClubId(Long clubId) {
        this.clubId = clubId;
    }

    public Long getStudentUserId() {
        return studentUserId;
    }

    public void setStudentUserId(Long studentUserId) {
        this.studentUserId = studentUserId;
    }

    public ClubMemberRole getRole() {
        return role;
    }

    public void setRole(ClubMemberRole role) {
        this.role = role;
    }

    public ClubMemberLabel getMemberLabel() {
        return memberLabel;
    }

    public void setMemberLabel(ClubMemberLabel memberLabel) {
        this.memberLabel = memberLabel;
    }

    public Long getDutyId() {
        return dutyId;
    }

    public void setDutyId(Long dutyId) {
        this.dutyId = dutyId;
    }

    public String getExtraPermissions() {
        return extraPermissions;
    }

    public void setExtraPermissions(String extraPermissions) {
        this.extraPermissions = extraPermissions;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
