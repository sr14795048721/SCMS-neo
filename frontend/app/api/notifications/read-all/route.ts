import { proxyNotificationMarkAll } from "../../../../lib/api/managerTeacherProxy";

const FAILURE = {
  failureCode: "NOTIFICATION_READ_ALL_FAILED",
  failureMessage: "notification read-all failed",
  unavailableCode: "NOTIFICATION_READ_ALL_UNAVAILABLE",
  unavailableMessage: "notification read-all unavailable"
} as const;

export async function POST(request: Request) {
  return proxyNotificationMarkAll(request, FAILURE);
}
