import { proxyStudentCadreRequest } from "../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_SCORE_RULES_FAILED",
  failureMessage: "student cadre score rule request failed",
  unavailableCode: "STUDENT_CADRE_SCORE_RULES_UNAVAILABLE",
  unavailableMessage: "student cadre score rule service unavailable"
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-rules/managed`,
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
    `/api/v1/students/me/clubs/${clubId}/cadre/score-rules`,
    "POST",
    failure
  );
}
