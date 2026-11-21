import { proxyStudentCadreUpload } from "../../../../../../../../lib/api/studentCadreClubProxy";

const failure = {
  failureCode: "STUDENT_CADRE_SCORE_BATCH_OCR_FAILED",
  failureMessage: "student cadre score batch ocr request failed",
  unavailableCode: "STUDENT_CADRE_SCORE_BATCH_OCR_UNAVAILABLE",
  unavailableMessage: "student cadre score batch ocr service unavailable"
} as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ clubId: string }> }
) {
  const { clubId } = await context.params;
  return proxyStudentCadreUpload(
    request,
    `/api/v1/students/me/clubs/${clubId}/cadre/score-batch/ocr`,
    failure
  );
}
