import { proxyStudentCadreRequest } from "../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_ATTENDANCE_SESSION_DETAIL_FAILED",
  failureMessage: "student cadre attendance session detail failed",
  unavailableCode: "STUDENT_CADRE_ATTENDANCE_SESSION_DETAIL_UNAVAILABLE",
  unavailableMessage: "student cadre attendance session detail service unavailable"
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ clubId: string; sessionId: string }> }
) {
  const { clubId, sessionId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/managers/me/clubs/${clubId}/attendance-sessions/${sessionId}`,
    "GET",
    failure
  );
}
