import { proxyStudentCadreRequest } from "../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_SCORE_RECORD_DELETE_FAILED",
  failureMessage: "student cadre score record delete failed",
  unavailableCode: "STUDENT_CADRE_SCORE_RECORD_DELETE_UNAVAILABLE",
  unavailableMessage: "student cadre score record delete service unavailable"
} as const;

export async function DELETE(
  request: Request,
  context: { params: Promise<{ clubId: string; recordId: string }> }
) {
  const { clubId, recordId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-records/${recordId}`,
    "DELETE",
    failure
  );
}
