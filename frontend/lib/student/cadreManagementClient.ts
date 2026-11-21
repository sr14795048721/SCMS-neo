import { authorizedFetch } from "../auth/client";

export type CadreJoinRequest = {
  requestId: number;
  clubId: number;
  studentUserId: number;
  username: string;
  displayName: string;
  studentNo: string;
  grade: string;
  className: string;
  reason: string;
  status: string;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type CadreScoreRule = {
  id: number;
  name: string;
  scoreDelta: number;
  scopeType: string;
  clubId: number | null;
  clubName?: string | null;
  status: string;
};

export type CadreScoreRecord = {
  id: number;
  userId: number;
  username: string;
  displayName: string;
  studentNo: string;
  ruleId?: number | null;
  ruleName?: string | null;
  scoreDelta: number;
  reason?: string | null;
  operatorName?: string | null;
  createdAt?: string | null;
};

export type CadreScoreRanking = {
  rank: number;
  userId: number;
  username: string;
  displayName: string;
  studentNo: string;
  score: number;
};

export type CadreAttendanceSummary = {
  sessionId: number;
  clubId: number;
  title: string;
  scoreRuleId: number;
  scoreRuleName: string;
  scoreDelta: number;
  status: string;
  shareToken: string;
  totalMembers: number;
  checkedInCount: number;
  settledCount: number;
  startedAt?: string | null;
  endsAt?: string | null;
  endedAt?: string | null;
  settledAt?: string | null;
};

export type CadreAttendanceMember = {
  studentUserId: number;
  displayName: string;
  grade: string;
  className: string;
  status: string;
  checkInAt?: string | null;
  settled: boolean;
};

export type CadreAttendanceDetail = {
  session: CadreAttendanceSummary;
  members: CadreAttendanceMember[];
};

type ProxyResponse<T> = {
  success?: boolean;
  data?: T;
  message?: string;
};

export type CadreResult<T> = {
  ok: boolean;
  data: T | null;
  message: string;
  unauthorized: boolean;
};

async function call<T>(url: string, init?: RequestInit): Promise<CadreResult<T>> {
  const response = await authorizedFetch(url, { cache: "no-store", ...init });
  if (!response) {
    return { ok: false, data: null, message: "", unauthorized: true };
  }

  const payload = (await response.json().catch(() => null)) as ProxyResponse<T> | null;
  if (!response.ok || payload?.success !== true) {
    return {
      ok: false,
      data: null,
      message: String(payload?.message || ""),
      unauthorized: response.status === 401 || response.status === 403
    };
  }

  return { ok: true, data: (payload?.data ?? null) as T | null, message: "", unauthorized: false };
}

function base(clubId: number) {
  return `/api/student/clubs/${clubId}/cadre`;
}

export function fetchCadreJoinRequestsRequest(clubId: number) {
  return call<CadreJoinRequest[]>(`${base(clubId)}/join-requests`);
}

export function reviewCadreJoinRequest(clubId: number, requestId: number, action: "approve" | "reject") {
  return call<null>(`${base(clubId)}/join-requests/${requestId}/${action}`, { method: "POST" });
}

export function fetchCadreScoreRulesRequest(clubId: number) {
  return call<CadreScoreRule[]>(`${base(clubId)}/score-rules`);
}

export function fetchCadreSelectableScoreRulesRequest(clubId: number) {
  return call<CadreScoreRule[]>(`${base(clubId)}/score-rules/selectable`);
}

export function createCadreScoreRuleRequest(
  clubId: number,
  payload: { name: string; scoreDelta: number; status?: string }
) {
  return call<CadreScoreRule>(`${base(clubId)}/score-rules`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export function updateCadreScoreRuleRequest(
  clubId: number,
  ruleId: number,
  payload: { name: string; scoreDelta: number; status?: string }
) {
  return call<CadreScoreRule>(`${base(clubId)}/score-rules/${ruleId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export function deleteCadreScoreRuleRequest(clubId: number, ruleId: number) {
  return call<null>(`${base(clubId)}/score-rules/${ruleId}`, { method: "DELETE" });
}

export function fetchCadreScoreRecordsRequest(clubId: number) {
  return call<CadreScoreRecord[]>(`${base(clubId)}/score-records`);
}

export function createCadreScoreRecordRequest(
  clubId: number,
  payload: { userId: number; ruleId?: number | null; scoreDelta?: number; reason?: string }
) {
  return call<CadreScoreRecord>(`${base(clubId)}/score-records`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export function deleteCadreScoreRecordRequest(clubId: number, recordId: number) {
  return call<null>(`${base(clubId)}/score-records/${recordId}`, { method: "DELETE" });
}

export type CadreScoreBatchCandidate = {
  userId: number;
  displayName: string;
  studentNo: string;
  grade: string;
  className: string;
};

export type CadreScoreBatchLine = {
  rawText: string;
  status: string;
  candidates: CadreScoreBatchCandidate[];
};

export type CadreScoreBatchOcrResult = {
  lines: CadreScoreBatchLine[];
  matchedCount: number;
  ambiguousCount: number;
  unmatchedCount: number;
  duplicateCount: number;
};

export type CadreScoreBatchApplyFailure = {
  userId: number;
  displayName: string;
  message: string;
};

export type CadreScoreBatchApplyResult = {
  successCount: number;
  failureCount: number;
  failures: CadreScoreBatchApplyFailure[];
};

export function fetchCadreScoreRankingsRequest(clubId: number, range: string) {
  return call<CadreScoreRanking[]>(`${base(clubId)}/score-rankings?range=${encodeURIComponent(range)}`);
}

export function ocrCadreScoreBatchRequest(clubId: number, file: File) {
  const form = new FormData();
  form.append("file", file);
  return call<CadreScoreBatchOcrResult>(`${base(clubId)}/score-batch/ocr`, {
    method: "POST",
    body: form
  });
}

export function applyCadreScoreBatchRequest(
  clubId: number,
  payload: { userIds: number[]; ruleId?: number | null; scoreDelta?: number; reason?: string }
) {
  return call<CadreScoreBatchApplyResult>(`${base(clubId)}/score-batch/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export function fetchCadreAttendanceSessionsRequest(clubId: number) {
  return call<CadreAttendanceSummary[]>(`${base(clubId)}/attendance-sessions`);
}

export function createCadreAttendanceSessionRequest(
  clubId: number,
  payload: { title: string; scoreRuleId: number; endsAt: string | null; activityId?: number | null }
) {
  return call<CadreAttendanceDetail>(`${base(clubId)}/attendance-sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export function fetchCadreAttendanceSessionDetailRequest(clubId: number, sessionId: number) {
  return call<CadreAttendanceDetail>(`${base(clubId)}/attendance-sessions/${sessionId}`);
}

export function endCadreAttendanceSessionRequest(clubId: number, sessionId: number) {
  return call<CadreAttendanceDetail>(`${base(clubId)}/attendance-sessions/${sessionId}/end`, { method: "POST" });
}
