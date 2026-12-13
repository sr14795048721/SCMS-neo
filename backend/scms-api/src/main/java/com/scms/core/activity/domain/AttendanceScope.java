package com.scms.core.activity.domain;

/**
 * Who may check in to an ATTENDANCE activity.
 *
 * SELF: only the club member signs in for themselves (legacy behaviour).
 * CLUB_OPEN: any logged-in user can check in; signing for someone else requires the target name and class.
 * PUBLIC: same as CLUB_OPEN, plus anonymous check-in with name and class without login.
 */
public enum AttendanceScope {
    SELF,
    CLUB_OPEN,
    PUBLIC
}
