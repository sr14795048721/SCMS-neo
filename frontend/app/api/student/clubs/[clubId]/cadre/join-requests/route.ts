import { proxyStudentCadreRequest } from "../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_JOIN_REQUESTS_FAILED",
  failureMessage: "student cadre join request failed",
  unavailableCode: "STUDENT_CADRE_JOIN_REQUESTS_UNAVAILABLE",
  unavailableMessage: "student cadre join request service unavailable"
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/join-requests`,
    "GET",
    failure
  );
}
