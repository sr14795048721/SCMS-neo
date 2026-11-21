import { proxyManagerAttendanceSessionDetail } from "../../../../../../../../lib/api/managerAttendanceProxy";

const failure = {
  failureCode: "MANAGER_ATTENDANCE_SESSION_END_REQUEST_FAILED",
  failureMessage: "manager attendance session end request failed",
  unavailableCode: "MANAGER_ATTENDANCE_SESSION_END_BACKEND_UNREACHABLE",
  unavailableMessage: "manager attendance session end backend unavailable"
} as const;

export async function POST(
  request: Request,
  context: {
    params: Promise<{
      clubId: string;
      sessionId: string;
    }>;
  }
) {
  const { clubId, sessionId } = await context.params;
  return proxyManagerAttendanceSessionDetail(request, clubId, sessionId, "end", failure);
}
