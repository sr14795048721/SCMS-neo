package com.scms.core.attendance.controller;

import com.scms.core.attendance.dto.AttendanceActivityResponse;
import com.scms.core.attendance.dto.AttendanceCheckInRequest;
import com.scms.core.attendance.dto.PublicAttendanceSessionResponse;
import com.scms.core.attendance.service.AttendanceActivityService;
import com.scms.core.common.api.ApiResponse;
import com.scms.core.common.web.ApiResponseFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Share-token based attendance access. Anonymous access is allowed; the service layer
 * enforces activity attendance scope (SELF / CLUB_OPEN / PUBLIC).
 */
@RestController
@RequestMapping("/api/v1/attendance/sessions")
public class AttendanceActivityController {

    private final AttendanceActivityService attendanceActivityService;
    private final ApiResponseFactory responseFactory;

    public AttendanceActivityController(AttendanceActivityService attendanceActivityService,
                                        ApiResponseFactory responseFactory) {
        this.attendanceActivityService = attendanceActivityService;
        this.responseFactory = responseFactory;
    }

    @GetMapping("/public")
    public ApiResponse<List<PublicAttendanceSessionResponse>> listPublicSessions() {
        return responseFactory.success(attendanceActivityService.listPublicOpenSessions());
    }

    @GetMapping("/{shareToken}")
    public ApiResponse<AttendanceActivityResponse> getActivity(@PathVariable("shareToken") String shareToken) {
        return responseFactory.success(attendanceActivityService.getActivity(shareToken));
    }

    @PostMapping("/{shareToken}/check-in")
    public ApiResponse<AttendanceActivityResponse> checkIn(@PathVariable("shareToken") String shareToken,
                                                           @RequestBody(required = false) AttendanceCheckInRequest request) {
        return responseFactory.success(attendanceActivityService.checkIn(shareToken, request));
    }
}
