-- Add attendance scope attribute to activities: SELF (default, members sign for themselves only),
-- CLUB_OPEN (any logged-in user may check in, proxy sign-in requires name + class),
-- PUBLIC (anonymous check-in with name + class, no login required).
ALTER TABLE activities
    ADD COLUMN attendance_scope VARCHAR(32) NOT NULL DEFAULT 'SELF';
