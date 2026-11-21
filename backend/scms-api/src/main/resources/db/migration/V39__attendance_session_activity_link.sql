ALTER TABLE attendance_sessions ADD COLUMN activity_id BIGINT;
CREATE INDEX idx_attendance_sessions_activity_id ON attendance_sessions (activity_id);
