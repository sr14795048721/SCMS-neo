import { proxyAttendanceActivity } from "../../../../../lib/api/attendanceActivityProxy";

const failure = {
  failureCode: "ATTENDANCE_ACTIVITY_REQUEST_FAILED",
  failureMessage: "attendance activity request failed",
  unavailableCode: "ATTENDANCE_ACTIVITY_BACKEND_UNREACHABLE",
  unavailableMessage: "attendance activity backend unavailable"
} as const;

export async function GET(
  request: Request,
  context: {
    params: Promise<{
      token: string;
    }>;
  }
) {
  const { token } = await context.params;
  return proxyAttendanceActivity(request, token, "detail", failure);
}
