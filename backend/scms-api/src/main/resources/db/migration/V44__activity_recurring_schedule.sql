ALTER TABLE activities
    ADD COLUMN recurring_type VARCHAR(20) NOT NULL DEFAULT 'NONE';
ALTER TABLE activities
    ADD COLUMN recurring_days VARCHAR(100);
