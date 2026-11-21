-- 社团成员标签：正式 / 旁听
ALTER TABLE club_student_members
    ADD COLUMN member_label VARCHAR(16) NOT NULL DEFAULT 'FORMAL';
