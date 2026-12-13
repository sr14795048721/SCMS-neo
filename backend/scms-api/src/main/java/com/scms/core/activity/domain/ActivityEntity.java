package com.scms.core.activity.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "activities")
public class ActivityEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "club_id", nullable = false)
    private Long clubId;

    @Column(nullable = false, length = 180)
    private String title;

    @Column
    private String description;

    @Column(length = 160)
    private String location;

    @Column(name = "start_time", nullable = false)
    private Instant startTime;

    @Column(name = "end_time", nullable = false)
    private Instant endTime;

    @Column(nullable = false)
    private int capacity;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private ActivityStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "activity_type", nullable = false, length = 32)
    private ActivityType activityType = ActivityType.NORMAL;

    @Enumerated(EnumType.STRING)
    @Column(name = "attendance_scope", nullable = false, length = 32)
    private AttendanceScope attendanceScope = AttendanceScope.SELF;

    @Enumerated(EnumType.STRING)
    @Column(name = "recurring_type", nullable = false, length = 20)
    private ActivityRecurrenceType recurringType = ActivityRecurrenceType.NONE;

    /**
     * 周期开放日，逗号分隔数字：WEEKLY 为 1-7（周一=1），MONTHLY 为 1-31。
     */
    @Column(name = "recurring_days", length = 100)
    private String recurringDays;

    @Column(name = "attendance_score_rule_id")
    private Long attendanceScoreRuleId;

    @Column(name = "registration_approval_required", nullable = false)
    private boolean registrationApprovalRequired = false;

    @Column(name = "completion_score_rule_id")
    private Long completionScoreRuleId;

    @Column(name = "created_by", nullable = false)
    private Long createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.activityType == null) {
            this.activityType = ActivityType.NORMAL;
        }
        if (this.attendanceScope == null) {
            this.attendanceScope = AttendanceScope.SELF;
        }
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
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

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public Instant getStartTime() {
        return startTime;
    }

    public void setStartTime(Instant startTime) {
        this.startTime = startTime;
    }

    public Instant getEndTime() {
        return endTime;
    }

    public void setEndTime(Instant endTime) {
        this.endTime = endTime;
    }

    public int getCapacity() {
        return capacity;
    }

    public void setCapacity(int capacity) {
        this.capacity = capacity;
    }

    public ActivityStatus getStatus() {
        return status;
    }

    public void setStatus(ActivityStatus status) {
        this.status = status;
    }

    public ActivityType getActivityType() {
        return activityType;
    }

    public void setActivityType(ActivityType activityType) {
        this.activityType = activityType;
    }

    public AttendanceScope getAttendanceScope() {
        return attendanceScope;
    }

    public void setAttendanceScope(AttendanceScope attendanceScope) {
        this.attendanceScope = attendanceScope;
    }

    public ActivityRecurrenceType getRecurringType() {
        return recurringType;
    }

    public void setRecurringType(ActivityRecurrenceType recurringType) {
        this.recurringType = recurringType;
    }

    public String getRecurringDays() {
        return recurringDays;
    }

    public void setRecurringDays(String recurringDays) {
        this.recurringDays = recurringDays;
    }

    public Long getAttendanceScoreRuleId() {
        return attendanceScoreRuleId;
    }

    public void setAttendanceScoreRuleId(Long attendanceScoreRuleId) {
        this.attendanceScoreRuleId = attendanceScoreRuleId;
    }

    public boolean isRegistrationApprovalRequired() {
        return registrationApprovalRequired;
    }

    public void setRegistrationApprovalRequired(boolean registrationApprovalRequired) {
        this.registrationApprovalRequired = registrationApprovalRequired;
    }

    public Long getCompletionScoreRuleId() {
        return completionScoreRuleId;
    }

    public void setCompletionScoreRuleId(Long completionScoreRuleId) {
        this.completionScoreRuleId = completionScoreRuleId;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(Long createdBy) {
        this.createdBy = createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
