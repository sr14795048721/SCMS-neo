import { proxyManagerScoreRequest } from "../../../../../../../lib/api/managerScoreProxy";

const failure = {
  failureCode: "MANAGER_SCORE_RULE_MUTATE_REQUEST_FAILED",
  failureMessage: "manager score rule mutate request failed",
  unavailableCode: "MANAGER_SCORE_RULE_MUTATE_BACKEND_UNREACHABLE",
  unavailableMessage: "manager score rule mutate backend unavailable"
} as const;

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{
      clubId: string;
      ruleId: string;
    }>;
  }
) {
  const { clubId, ruleId } = await context.params;
  return proxyManagerScoreRequest(
    request,
    `/api/v1/managers/me/clubs/${clubId}/score-rules/${ruleId}`,
    "PATCH",
    failure
  );
}

export async function DELETE(
  request: Request,
  context: {
    params: Promise<{
      clubId: string;
      ruleId: string;
    }>;
  }
) {
  const { clubId, ruleId } = await context.params;
  return proxyManagerScoreRequest(
    request,
    `/api/v1/managers/me/clubs/${clubId}/score-rules/${ruleId}`,
    "DELETE",
    failure
  );
}
