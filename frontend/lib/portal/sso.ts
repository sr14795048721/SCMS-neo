"use client";

import { authorizedFetch } from "../auth/client";
import { UserRole } from "../auth/session";

export type PortalTarget = "course" | "material";

type SsoTicketPayload = {
  success?: boolean;
  message?: string;
  data?: {
    ticket?: string;
    expiresInSeconds?: number;
  };
};

const PORTAL_TARGETS: ReadonlySet<PortalTarget> = new Set(["course", "material"]);

/**
 * Entry URLs of the sub-systems. Both are same-origin paths served by nginx
 * (production) or Next rewrites (development), so no host switching happens.
 */
const ENTRY_URLS: Record<PortalTarget, string> = {
  course: process.env.NEXT_PUBLIC_PORTAL_COURSE_URL || "/scms/course/sso/",
  material: process.env.NEXT_PUBLIC_PORTAL_MATERIAL_URL || "/scms/material/"
};

/**
 * Sub-systems each role may enter, aligned with SCMS unified authorization.
 * Students can only enter the course system; materials are for staff roles.
 */
const ROLE_TARGETS: Record<UserRole, ReadonlyArray<PortalTarget>> = {
  SUPER_ADMIN: ["course", "material"],
  ADMIN: ["course", "material"],
  CLUB_MANAGER: ["course", "material"],
  STUDENT: ["course"]
};

export function isPortalTarget(value: string | null | undefined): value is PortalTarget {
  return typeof value === "string" && PORTAL_TARGETS.has(value as PortalTarget);
}

export function isPortalTargetAllowed(role: UserRole | null | undefined, target: PortalTarget): boolean {
  if (!role) {
    return false;
  }
  return ROLE_TARGETS[role].includes(target);
}

/** In-app page path that hosts a sub-system (basePath is auto-prefixed by Next.js). */
export function portalPagePath(target: PortalTarget): string {
  return `/portal/${target}`;
}

/** Deep-link entry of the login bridge (basePath is auto-prefixed by Next.js). */
export function portalBridgePath(target: PortalTarget, next?: string | null): string {
  const params = new URLSearchParams({ target });
  if (next) {
    params.set("next", next);
  }
  return `/sso/bridge?${params.toString()}`;
}

/** Only same-origin sub-system paths may be used as a post-login destination. */
export function sanitizePortalNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/scms/") || next.startsWith("/scms/sso/")) {
    return null;
  }
  return next;
}

/** Real sub-system entry URL carrying the one-time ticket. */
export function buildPortalEntryUrl(target: PortalTarget, ticket: string, next?: string | null): string {
  const base = ENTRY_URLS[target];
  const separator = base.includes("?") ? "&" : "?";
  const nextParam = next ? `&next=${encodeURIComponent(next)}` : "";
  return `${base}${separator}ticket=${encodeURIComponent(ticket)}${nextParam}`;
}

/**
 * Request a one-time SSO ticket from the SCMS backend.
 * On failure, `message` carries the backend error text.
 */
export async function requestPortalTicket(): Promise<{
  ok: boolean;
  ticket?: string;
  message?: string;
  status?: number;
}> {
  const response = await authorizedFetch("/api/portal/sso-ticket", {
    method: "POST",
    cache: "no-store"
  });

  if (!response) {
    return { ok: false };
  }

  const payload = (await response.json().catch(() => null)) as SsoTicketPayload | null;
  const ticket = payload?.data?.ticket;
  if (!response.ok || payload?.success !== true || !ticket) {
    return { ok: false, message: payload?.message, status: response.status };
  }

  return { ok: true, ticket };
}
