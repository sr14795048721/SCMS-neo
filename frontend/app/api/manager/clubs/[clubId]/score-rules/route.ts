import { proxyManagerScoreRequest } from "../../../../../../lib/api/managerScoreProxy";

const failure = {
  failureCode: "MANAGER_SCORE_RULES_REQUEST_FAILED",
  failureMessage: "manager score rules request failed",
  unavailableCode: "MANAGER_SCORE_RULES_BACKEND_UNREACHABLE",
  unavailableMessage: "manager score rules backend unavailable"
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
  return proxyManagerScoreRequest(request, `/api/v1/managers/me/clubs/${clubId}/score-rules`, "GET", failure);
}

export async function POST(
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
    `/api/v1/managers/me/clubs/${clubId}/score-rules`,
    "POST",
    {
      ...failure,
      failureCode: "MANAGER_SCORE_RULE_CREATE_REQUEST_FAILED",
      failureMessage: "manager score rule create request failed"
    }
  );
}
