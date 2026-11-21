import { proxyManagerClubMemberLabel } from "../../../../../../../../lib/api/managerClubProxy";

const failure = {
  failureCode: "MANAGER_CLUB_MEMBER_LABEL_FAILED",
  failureMessage: "manager club member label request failed",
  unavailableCode: "MANAGER_CLUB_MEMBER_LABEL_UNAVAILABLE",
  unavailableMessage: "manager club member label backend unavailable"
} as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ clubId: string; studentUserId: string }> }
) {
  const { clubId, studentUserId } = await context.params;
  return proxyManagerClubMemberLabel(request, clubId, studentUserId, failure);
}
