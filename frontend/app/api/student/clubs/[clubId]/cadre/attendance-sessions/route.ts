import { proxyStudentCadreRequest } from "../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_ATTENDANCE_SESSIONS_FAILED",
  failureMessage: "student cadre attendance session request failed",
  unavailableCode: "STUDENT_CADRE_ATTENDANCE_SESSIONS_UNAVAILABLE",
  unavailableMessage: "student cadre attendance session service unavailable"
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/managers/me/clubs/${clubId}/attendance-sessions`,
    "GET",
    failure
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/managers/me/clubs/${clubId}/attendance-sessions`,
    "POST",
    failure
  );
}
