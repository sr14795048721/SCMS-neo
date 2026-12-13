import { proxyStudentActivities, proxyStudentActivityMutation } from "../../../../lib/api/studentActivityProxy";

const failure = {
  failureCode: "STUDENT_ACTIVITIES_FAILED",
  failureMessage: "student activities request failed",
  unavailableCode: "STUDENT_ACTIVITIES_UNAVAILABLE",
  unavailableMessage: "student activities service unavailable"
} as const;

export async function GET(request: Request) {
  return proxyStudentActivities(request, failure);
}

const createFailure = {
  failureCode: "STUDENT_ACTIVITY_CREATE_FAILED",
  failureMessage: "student activity create failed",
  unavailableCode: "STUDENT_ACTIVITY_CREATE_UNAVAILABLE",
  unavailableMessage: "student activity create service unavailable"
} as const;

export async function POST(request: Request) {
  return proxyStudentActivityMutation(request, "/api/v1/students/me/activities", "POST", createFailure);
}
