-- Activity registration approval: when enabled, new registrations are PENDING
-- until a club manager approves or rejects them.
ALTER TABLE activities
    ADD COLUMN registration_approval_required BOOLEAN NOT NULL DEFAULT FALSE;

-- Completion score rule: for NORMAL activities, applied to approved/registered
-- students when the activity is closed.
ALTER TABLE activities
    ADD COLUMN completion_score_rule_id BIGINT;

-- Traceability and idempotency for activity score settlement.
ALTER TABLE score_records
    ADD COLUMN activity_id BIGINT;

CREATE INDEX idx_score_records_activity_id ON score_records (activity_id);
