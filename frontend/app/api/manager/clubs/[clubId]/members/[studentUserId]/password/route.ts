import { proxyManagerClubMemberPasswordReset } from "../../../../../../../../lib/api/managerClubProxy";

const failure = {
  failureCode: "MANAGER_CLUB_MEMBER_PASSWORD_RESET_FAILED",
  failureMessage: "manager club member password reset request failed",
  unavailableCode: "MANAGER_CLUB_MEMBER_PASSWORD_RESET_UNAVAILABLE",
  unavailableMessage: "manager club member password reset backend unavailable"
} as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ clubId: string; studentUserId: string }> }
) {
  const { clubId, studentUserId } = await context.params;
  return proxyManagerClubMemberPasswordReset(request, clubId, studentUserId, failure);
}
