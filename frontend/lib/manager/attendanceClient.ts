"use client";

import { authorizedFetch } from "../auth/client";

export async function fetchManagerAttendanceSessionsRequest(clubId: number) {
  return authorizedFetch(`/api/manager/clubs/${clubId}/attendance-sessions`, {
    method: "GET",
    cache: "no-store"
  });
}

export async function createManagerAttendanceSessionRequest(
  clubId: number,
  payload: {
    title: string;
    scoreRuleId: number;
    endsAt?: string | null;
    activityId?: number | null;
  }
) {
  return authorizedFetch(`/api/manager/clubs/${clubId}/attendance-sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function fetchManagerAttendanceSessionDetailRequest(clubId: number, sessionId: number) {
  return authorizedFetch(`/api/manager/clubs/${clubId}/attendance-sessions/${sessionId}`, {
    method: "GET",
    cache: "no-store"
  });
}

export async function endManagerAttendanceSessionRequest(clubId: number, sessionId: number) {
  return authorizedFetch(`/api/manager/clubs/${clubId}/attendance-sessions/${sessionId}/end`, {
    method: "POST",
    cache: "no-store"
  });
}
