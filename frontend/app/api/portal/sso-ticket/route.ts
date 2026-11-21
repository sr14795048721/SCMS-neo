import { NextResponse } from "next/server";
import { loadApiMessages } from "../../../../lib/i18n/apiMessages";
import { loadMessages } from "../../../../lib/i18n/loadMessages";
import { resolveLocaleFromAcceptLanguage } from "../../../../lib/i18n/locale";

type BackendResponse<T> = {
  code?: string;
  message?: string;
  data?: T;
};

type SsoTicketPayload = {
  ticket?: string;
  expiresInSeconds?: number;
};

/**
 * Issue a portal SSO ticket for the current logged-in user (used by the course and material systems).
 */
export async function POST(request: Request) {
  const locale = resolveLocaleFromAcceptLanguage(request.headers.get("accept-language"));
  const [messages, portalMessages] = await Promise.all([
    loadApiMessages(request.headers.get("accept-language")),
    loadMessages(locale, "portal")
  ]);
  const authorization = request.headers.get("authorization") || "";

  if (!authorization) {
    return NextResponse.json(
      {
        success: false,
        code: "PORTAL_SSO_LOGIN_REQUIRED",
        message: portalMessages["auth.loginRequired"] || messages.auth.loginRequired
      },
      { status: 401 }
    );
  }

  const backendBase = process.env.BACKEND_BASE_URL || "http://localhost:8080";

  try {
    const response = await fetch(`${backendBase}/api/v1/portal/sso-ticket`, {
      method: "POST",
      headers: {
        Authorization: authorization
      },
      cache: "no-store"
    });

    const body = (await response.json().catch(() => null)) as BackendResponse<SsoTicketPayload> | null;
    const payload = body?.data;
    if (!response.ok || !payload?.ticket) {
      return NextResponse.json(
        {
          success: false,
          code: body?.code || "PORTAL_SSO_FAILED",
          message: body?.message || messages.auth.serviceUnavailable
        },
        { status: response.status || 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        ticket: payload.ticket,
        expiresInSeconds: payload.expiresInSeconds
      }
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: "PORTAL_SSO_BACKEND_UNREACHABLE",
        message: messages.auth.serviceUnavailable
      },
      { status: 503 }
    );
  }
}
