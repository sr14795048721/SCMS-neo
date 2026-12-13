-- 登录失败封禁与学生密码金库（教师端可查看/重置学生密码）
CREATE TABLE IF NOT EXISTS login_lockouts (
    username VARCHAR(128) PRIMARY KEY,
    failed_count INT NOT NULL DEFAULT 0,
    window_started_at TIMESTAMP,
    locked_at TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS student_password_vault (
    user_id BIGINT PRIMARY KEY,
    password_encrypted TEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT now()
);
