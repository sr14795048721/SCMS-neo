import { proxyStudentCadreRequest } from "../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_SCORE_RANKINGS_FAILED",
  failureMessage: "student cadre score ranking request failed",
  unavailableCode: "STUDENT_CADRE_SCORE_RANKINGS_UNAVAILABLE",
  unavailableMessage: "student cadre score ranking service unavailable"
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  const search = new URL(request.url).search;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-rankings${search}`,
    "GET",
    failure
  );
}
