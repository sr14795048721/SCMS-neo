"use client";

import { authorizedFetch } from "../auth/client";

export async function fetchActivityRegistrationsRequest(activityId: number) {
  return authorizedFetch(`/api/activities/${activityId}/registrations`, {
    method: "GET",
    cache: "no-store"
  });
}

export async function reviewActivityRegistrationRequest(
  activityId: number,
  registrationId: number,
  approved: boolean
) {
  return authorizedFetch(`/api/activities/${activityId}/registrations/${registrationId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approved })
  });
}
