import { proxyStudentCadreRequest } from "../../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_JOIN_REVIEW_FAILED",
  failureMessage: "student cadre join review request failed",
  unavailableCode: "STUDENT_CADRE_JOIN_REVIEW_UNAVAILABLE",
  unavailableMessage: "student cadre join review service unavailable"
} as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ clubId: string; requestId: string; action: string }> }
) {
  const { clubId, requestId, action } = await context.params;
  if (action !== "approve" && action !== "reject") {
    return Response.json({ success: false, code: "INVALID_ACTION", message: "invalid join review action" }, { status: 400 });
  }

  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/join-requests/${requestId}/${action}`,
    "POST",
    failure
  );
}
