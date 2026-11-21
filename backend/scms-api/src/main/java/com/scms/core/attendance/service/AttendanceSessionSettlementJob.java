package com.scms.core.attendance.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class AttendanceSessionSettlementJob {

    private final ManagerAttendanceSessionService managerAttendanceSessionService;

    public AttendanceSessionSettlementJob(ManagerAttendanceSessionService managerAttendanceSessionService) {
        this.managerAttendanceSessionService = managerAttendanceSessionService;
    }

    @Scheduled(fixedDelay = 60_000L, initialDelay = 60_000L)
    public void settleExpiredSessions() {
        managerAttendanceSessionService.autoSettleExpiredSessions();
    }
}
