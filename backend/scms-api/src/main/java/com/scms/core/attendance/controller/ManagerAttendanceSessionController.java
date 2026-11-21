package com.scms.core.attendance.controller;

import com.scms.core.attendance.dto.ManagerAttendanceSessionCreateRequest;
import com.scms.core.attendance.dto.ManagerAttendanceSessionDetailResponse;
import com.scms.core.attendance.dto.ManagerAttendanceSessionSummaryResponse;
import com.scms.core.attendance.service.ManagerAttendanceSessionService;
import com.scms.core.common.api.ApiResponse;
import com.scms.core.common.web.ApiResponseFactory;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/managers/me/clubs/{clubId}/attendance-sessions")
@PreAuthorize("hasAnyRole('CLUB_MANAGER','STUDENT','ADMIN','SUPER_ADMIN')")
public class ManagerAttendanceSessionController {

    private final ManagerAttendanceSessionService managerAttendanceSessionService;
    private final ApiResponseFactory responseFactory;

    public ManagerAttendanceSessionController(ManagerAttendanceSessionService managerAttendanceSessionService,
                                              ApiResponseFactory responseFactory) {
        this.managerAttendanceSessionService = managerAttendanceSessionService;
        this.responseFactory = responseFactory;
    }

    @GetMapping
    public ApiResponse<List<ManagerAttendanceSessionSummaryResponse>> listSessions(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(managerAttendanceSessionService.listSessions(clubId));
    }

    @PostMapping
    public ApiResponse<ManagerAttendanceSessionDetailResponse> createSession(@PathVariable("clubId") Long clubId,
                                                                             @Valid @RequestBody ManagerAttendanceSessionCreateRequest request) {
        return responseFactory.success(managerAttendanceSessionService.createSession(clubId, request));
    }

    @GetMapping("/{sessionId}")
    public ApiResponse<ManagerAttendanceSessionDetailResponse> getSession(@PathVariable("clubId") Long clubId,
                                                                          @PathVariable("sessionId") Long sessionId) {
        return responseFactory.success(managerAttendanceSessionService.getSession(clubId, sessionId));
    }

    @PostMapping("/{sessionId}/end")
    public ApiResponse<ManagerAttendanceSessionDetailResponse> endSession(@PathVariable("clubId") Long clubId,
                                                                         @PathVariable("sessionId") Long sessionId) {
        return responseFactory.success(managerAttendanceSessionService.endSession(clubId, sessionId));
    }
}
