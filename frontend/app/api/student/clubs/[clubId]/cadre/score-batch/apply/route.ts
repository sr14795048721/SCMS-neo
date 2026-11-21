import { proxyStudentCadreRequest } from "../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_SCORE_BATCH_APPLY_FAILED",
  failureMessage: "student cadre score batch apply request failed",
  unavailableCode: "STUDENT_CADRE_SCORE_BATCH_APPLY_UNAVAILABLE",
  unavailableMessage: "student cadre score batch apply service unavailable"
} as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-batch/apply`,
    "POST",
    failure
  );
}
