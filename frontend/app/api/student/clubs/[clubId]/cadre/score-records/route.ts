import { proxyStudentCadreRequest } from "../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_SCORE_RECORDS_FAILED",
  failureMessage: "student cadre score record request failed",
  unavailableCode: "STUDENT_CADRE_SCORE_RECORDS_UNAVAILABLE",
  unavailableMessage: "student cadre score record service unavailable"
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  const search = new URL(request.url).search;
  return proxyStudentCadreRequest(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-records${search}`,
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
    `/api/v1/students/me/clubs/${clubId}/cadre/score-records`,
    "POST",
    failure
  );
}
