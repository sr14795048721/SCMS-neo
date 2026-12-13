import { proxyManagerClubMemberPermissions } from "../../../../../../../../lib/api/managerClubProxy";

const failure = {
  failureCode: "MANAGER_CLUB_MEMBER_PERMISSIONS_FAILED",
  failureMessage: "manager club member permissions request failed",
  unavailableCode: "MANAGER_CLUB_MEMBER_PERMISSIONS_UNAVAILABLE",
  unavailableMessage: "manager club member permissions backend unavailable"
} as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ clubId: string; studentUserId: string }> }
) {
  const { clubId, studentUserId } = await context.params;
  return proxyManagerClubMemberPermissions(request, clubId, studentUserId, failure);
}
