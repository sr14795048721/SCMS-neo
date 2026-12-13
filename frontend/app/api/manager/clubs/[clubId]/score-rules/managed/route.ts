import { proxyManagerScoreRequest } from "../../../../../../../lib/api/managerScoreProxy";

const failure = {
  failureCode: "MANAGER_SCORE_MANAGED_RULES_REQUEST_FAILED",
  failureMessage: "manager score managed rules request failed",
  unavailableCode: "MANAGER_SCORE_MANAGED_RULES_BACKEND_UNREACHABLE",
  unavailableMessage: "manager score managed rules backend unavailable"
} as const;

export async function GET(
  request: Request,
  context: {
    params: Promise<{
      clubId: string;
    }>;
  }
) {
  const { clubId } = await context.params;
  return proxyManagerScoreRequest(
    request,
    `/api/v1/managers/me/clubs/${clubId}/score-rules/managed`,
    "GET",
    failure
  );
}
