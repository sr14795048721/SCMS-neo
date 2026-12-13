package com.scms.core.attendance.dto;

public record AttendanceCheckInRequest(
        String className,
        String studentName
) {
}
