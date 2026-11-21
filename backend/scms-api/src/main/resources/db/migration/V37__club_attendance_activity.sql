-- 签到活动化：新增截止时间（未设置时由服务端默认当天 23:59:59），移除手写签字字段
ALTER TABLE attendance_sessions
    ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ;

UPDATE attendance_sessions
SET ends_at = COALESCE(ended_at, started_at + INTERVAL '1 day')
WHERE ends_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_status_ends
    ON attendance_sessions (status, ends_at);

ALTER TABLE attendance_records
    DROP COLUMN IF EXISTS signed_name;

ALTER TABLE attendance_records
    DROP COLUMN IF EXISTS signed_role;

ALTER TABLE attendance_records
    DROP COLUMN IF EXISTS signature_path;
