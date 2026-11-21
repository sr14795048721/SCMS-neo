package com.scms.core.attendance.controller;

import com.scms.core.attendance.dto.AttendanceActivityResponse;
import com.scms.core.attendance.service.AttendanceActivityService;
import com.scms.core.common.api.ApiResponse;
import com.scms.core.common.web.ApiResponseFactory;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/attendance/sessions")
@PreAuthorize("isAuthenticated()")
public class AttendanceActivityController {

    private final AttendanceActivityService attendanceActivityService;
    private final ApiResponseFactory responseFactory;

    public AttendanceActivityController(AttendanceActivityService attendanceActivityService,
                                        ApiResponseFactory responseFactory) {
        this.attendanceActivityService = attendanceActivityService;
        this.responseFactory = responseFactory;
    }

    @GetMapping("/{shareToken}")
    public ApiResponse<AttendanceActivityResponse> getActivity(@PathVariable("shareToken") String shareToken) {
        return responseFactory.success(attendanceActivityService.getActivity(shareToken));
    }

    @PostMapping("/{shareToken}/check-in")
    public ApiResponse<AttendanceActivityResponse> checkIn(@PathVariable("shareToken") String shareToken) {
        return responseFactory.success(attendanceActivityService.checkIn(shareToken));
    }
}
