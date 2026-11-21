import { proxyStudentCadreRequest } from "../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_SELECTABLE_RULES_FAILED",
  failureMessage: "student cadre selectable score rule request failed",
  unavailableCode: "STUDENT_CADRE_SELECTABLE_RULES_UNAVAILABLE",
  unavailableMessage: "student cadre selectable score rule service unavailable"
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-rules/selectable`,
    "GET",
    failure
  );
}
