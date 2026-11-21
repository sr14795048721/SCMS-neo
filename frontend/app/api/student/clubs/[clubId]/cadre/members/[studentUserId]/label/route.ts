import { proxyStudentCadreRequest } from "../../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_CLUB_MEMBER_LABEL_FAILED",
  failureMessage: "student cadre club member label request failed",
  unavailableCode: "STUDENT_CADRE_CLUB_MEMBER_LABEL_UNAVAILABLE",
  unavailableMessage: "student cadre club member label service unavailable"
} as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ clubId: string; studentUserId: string }> }
) {
  const { clubId, studentUserId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/members/${studentUserId}/label`,
    "PATCH",
    failure
  );
}
