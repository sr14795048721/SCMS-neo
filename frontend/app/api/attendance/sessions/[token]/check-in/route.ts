import { proxyAttendanceActivity } from "../../../../../../lib/api/attendanceActivityProxy";

const failure = {
  failureCode: "ATTENDANCE_CHECK_IN_REQUEST_FAILED",
  failureMessage: "attendance check-in request failed",
  unavailableCode: "ATTENDANCE_CHECK_IN_BACKEND_UNREACHABLE",
  unavailableMessage: "attendance check-in backend unavailable"
} as const;

export async function POST(
  request: Request,
  context: {
    params: Promise<{
      token: string;
    }>;
  }
) {
  const { token } = await context.params;
  return proxyAttendanceActivity(request, token, "check-in", failure);
}
