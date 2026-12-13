import { NextResponse } from "next/server";
import { createForwardHeaders, fetchWithCoreFallback, parseJsonSafely } from "./backend";

type FailureConfig = {
  failureCode: string;
  failureMessage: string;
  unavailableCode: string;
  unavailableMessage: string;
};

type BackendResponse<T> = {
  code?: string;
  message?: string;
  data?: T;
};

type BackendActivityMember = {
  studentUserId?: number;
  displayName?: string;
  grade?: string;
  className?: string;
  checkedIn?: boolean;
  currentUser?: boolean;
  checkInAt?: string | null;
};

type BackendActivity = {
  sessionId?: number;
  clubId?: number;
  clubName?: string;
  title?: string;
  status?: string;
  attendanceScope?: string;
  endsAt?: string | null;
  scoreRuleName?: string;
  scoreDelta?: number;
  totalMembers?: number;
  checkedInCount?: number;
  currentUserId?: number;
  memberOfClub?: boolean;
  checkedIn?: boolean;
  members?: BackendActivityMember[] | null;
};

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0"
};

export async function proxyPublicAttendanceSessions(failure: FailureConfig) {
  try {
    const response = await fetchWithCoreFallback("/api/v1/attendance/sessions/public", {
      method: "GET",
      headers: createForwardHeaders("application/json", null),
      cache: "no-store"
    });
    const data = await parseJsonSafely<BackendResponse<BackendPublicSession[]>>(response);

    if (!response.ok) {
      return createFailureResponse(response.status, data?.code, data?.message, failure);
    }

    return NextResponse.json(
      {
        success: true,
        data: Array.isArray(data?.data) ? data.data.map(normalizePublicSession) : []
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return createUnavailableResponse(failure);
  }
}

type BackendPublicSession = {
  sessionId?: number;
  shareToken?: string;
  clubId?: number;
  clubName?: string;
  title?: string;
  attendanceScope?: string;
  scoreRuleName?: string;
  scoreDelta?: number;
  totalMembers?: number;
  checkedInCount?: number;
  endsAt?: string | null;
};

function normalizePublicSession(item?: BackendPublicSession | null) {
  return {
    sessionId: Number(item?.sessionId || 0),
    shareToken: String(item?.shareToken || ""),
    clubId: Number(item?.clubId || 0),
    clubName: String(item?.clubName || ""),
    title: String(item?.title || ""),
    attendanceScope:
      item?.attendanceScope === "CLUB_OPEN" || item?.attendanceScope === "PUBLIC"
        ? item.attendanceScope
        : "SELF",
    scoreRuleName: String(item?.scoreRuleName || ""),
    scoreDelta: Number(item?.scoreDelta || 0),
    totalMembers: Number(item?.totalMembers || 0),
    checkedInCount: Number(item?.checkedInCount || 0),
    endsAt: item?.endsAt ? String(item.endsAt) : null
  };
}

function createFailureResponse(
  status: number,
  code: string | undefined,
  message: string | undefined,
  failure: FailureConfig
) {
  return NextResponse.json(
    {
      success: false,
      code: code || failure.failureCode,
      message: message || failure.failureMessage
    },
    {
      status: status || 500,
      headers: NO_STORE_HEADERS
    }
  );
}

function createUnavailableResponse(failure: FailureConfig) {
  return NextResponse.json(
    {
      success: false,
      code: failure.unavailableCode,
      message: failure.unavailableMessage
    },
    {
      status: 503,
      headers: NO_STORE_HEADERS
    }
  );
}

function normalizeActivity(item?: BackendActivity | null) {
  return {
    sessionId: Number(item?.sessionId || 0),
    clubId: Number(item?.clubId || 0),
    clubName: String(item?.clubName || ""),
    title: String(item?.title || ""),
    status: String(item?.status || ""),
    attendanceScope:
      item?.attendanceScope === "CLUB_OPEN" || item?.attendanceScope === "PUBLIC"
        ? item.attendanceScope
        : "SELF",
    endsAt: item?.endsAt ? String(item.endsAt) : null,
    scoreRuleName: String(item?.scoreRuleName || ""),
    scoreDelta: Number(item?.scoreDelta || 0),
    totalMembers: Number(item?.totalMembers || 0),
    checkedInCount: Number(item?.checkedInCount || 0),
    currentUserId: Number(item?.currentUserId || 0),
    memberOfClub: Boolean(item?.memberOfClub),
    checkedIn: Boolean(item?.checkedIn),
    members: Array.isArray(item?.members)
      ? item.members.map((member) => ({
          studentUserId: Number(member?.studentUserId || 0),
          displayName: String(member?.displayName || ""),
          grade: String(member?.grade || ""),
          className: String(member?.className || ""),
          checkedIn: Boolean(member?.checkedIn),
          currentUser: Boolean(member?.currentUser),
          checkInAt: member?.checkInAt ? String(member.checkInAt) : null
        }))
      : []
  };
}

export async function proxyAttendanceActivity(
  request: Request,
  shareToken: string,
  action: "detail" | "check-in",
  failure: FailureConfig
) {
  const authorization = request.headers.get("authorization");
  const encodedToken = encodeURIComponent(shareToken);
  const suffix =
    action === "detail"
      ? `/api/v1/attendance/sessions/${encodedToken}`
      : `/api/v1/attendance/sessions/${encodedToken}/check-in`;
  const body = action === "check-in" ? await request.text().catch(() => undefined) : undefined;

  try {
    const response = await fetchWithCoreFallback(suffix, {
      method: action === "detail" ? "GET" : "POST",
      headers: createForwardHeaders("application/json", authorization),
      body,
      cache: "no-store"
    });
    const data = await parseJsonSafely<BackendResponse<BackendActivity>>(response);

    if (!response.ok) {
      return createFailureResponse(response.status, data?.code, data?.message, failure);
    }

    return NextResponse.json(
      {
        success: true,
        data: normalizeActivity(data?.data)
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return createUnavailableResponse(failure);
  }
}
