import { proxyManagerClubMemberLoginUnban } from "../../../../../../../../lib/api/managerClubProxy";

const failure = {
  failureCode: "MANAGER_CLUB_MEMBER_LOGIN_UNBAN_FAILED",
  failureMessage: "manager club member login unban request failed",
  unavailableCode: "MANAGER_CLUB_MEMBER_LOGIN_UNBAN_UNAVAILABLE",
  unavailableMessage: "manager club member login unban backend unavailable"
} as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ clubId: string; studentUserId: string }> }
) {
  const { clubId, studentUserId } = await context.params;
  return proxyManagerClubMemberLoginUnban(request, clubId, studentUserId, failure);
}
