package com.scms.core.auth.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * 学生密码可逆副本（AES-GCM 加密存储），供教师端查看；仅保存设置之后的新密码。
 */
@Entity
@Table(name = "student_password_vault")
public class StudentPasswordVaultEntity {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "password_encrypted", nullable = false, columnDefinition = "text")
    private String passwordEncrypted;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    void onTouch() {
        this.updatedAt = Instant.now();
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public String getPasswordEncrypted() {
        return passwordEncrypted;
    }

    public void setPasswordEncrypted(String passwordEncrypted) {
        this.passwordEncrypted = passwordEncrypted;
    }
}
