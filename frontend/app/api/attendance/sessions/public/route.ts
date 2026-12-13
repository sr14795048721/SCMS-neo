import { proxyPublicAttendanceSessions } from "../../../../../lib/api/attendanceActivityProxy";

const failure = {
  failureCode: "PUBLIC_ATTENDANCE_SESSIONS_REQUEST_FAILED",
  failureMessage: "public attendance sessions request failed",
  unavailableCode: "PUBLIC_ATTENDANCE_SESSIONS_BACKEND_UNREACHABLE",
  unavailableMessage: "public attendance sessions backend unavailable"
} as const;

export async function GET() {
  return proxyPublicAttendanceSessions(failure);
}
