ALTER TABLE activities ADD COLUMN activity_type VARCHAR(32) NOT NULL DEFAULT 'NORMAL';
ALTER TABLE activities ADD COLUMN attendance_score_rule_id BIGINT;
CREATE INDEX idx_activities_activity_type ON activities (activity_type);
