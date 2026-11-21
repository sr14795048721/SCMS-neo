import { proxyStudentCadreRequest } from "../../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_ATTENDANCE_SESSION_END_FAILED",
  failureMessage: "student cadre attendance session end failed",
  unavailableCode: "STUDENT_CADRE_ATTENDANCE_SESSION_END_UNAVAILABLE",
  unavailableMessage: "student cadre attendance session end service unavailable"
} as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ clubId: string; sessionId: string }> }
) {
  const { clubId, sessionId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/managers/me/clubs/${clubId}/attendance-sessions/${sessionId}/end`,
    "POST",
    failure
  );
}
