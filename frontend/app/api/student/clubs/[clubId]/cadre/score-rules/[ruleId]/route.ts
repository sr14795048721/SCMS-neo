import { proxyStudentCadreRequest } from "../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_SCORE_RULE_MUTATION_FAILED",
  failureMessage: "student cadre score rule mutation failed",
  unavailableCode: "STUDENT_CADRE_SCORE_RULE_MUTATION_UNAVAILABLE",
  unavailableMessage: "student cadre score rule mutation service unavailable"
} as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ clubId: string; ruleId: string }> }
) {
  const { clubId, ruleId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-rules/${ruleId}`,
    "PATCH",
    failure
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ clubId: string; ruleId: string }> }
) {
  const { clubId, ruleId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-rules/${ruleId}`,
    "DELETE",
    failure
  );
}
