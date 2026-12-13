import { NextResponse } from "next/server";
import { createProxyHeaders, parseJsonSafely, resolveBackendBaseUrl } from "../../../../../../lib/api/backend";

type BackendResponse<T> = {
  code?: string;
  message?: string;
  data?: T;
};

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0"
};

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ activityId: string; registrationId: string }>;
  }
) {
  const { activityId, registrationId } = await context.params;
  const authorization = request.headers.get("authorization");
  const body = (await request.json().catch(() => null)) as { approved?: boolean } | null;

  try {
    const response = await fetch(
      `${resolveBackendBaseUrl()}/api/v1/activities/${encodeURIComponent(activityId)}/registrations/${encodeURIComponent(registrationId)}`,
      {
        method: "PATCH",
        headers: {
          ...createProxyHeaders(authorization),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ approved: Boolean(body?.approved) }),
        cache: "no-store"
      }
    );
    const data = await parseJsonSafely<BackendResponse<unknown>>(response);

    if (!response.ok) {
      return NextResponse.json(
        {
          success: false,
          code: data?.code || "ACTIVITY_REGISTRATION_REVIEW_FAILED",
          message: data?.message || "activity registration review failed"
        },
        {
          status: response.status || 500,
          headers: NO_STORE_HEADERS
        }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: data?.data || null
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        code: "ACTIVITY_REGISTRATION_REVIEW_UNREACHABLE",
        message: "activity registration review backend unavailable"
      },
      {
        status: 503,
        headers: NO_STORE_HEADERS
      }
    );
  }
}
