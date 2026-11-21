"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getValidAccessToken } from "../../../lib/auth/client";
import {
  clearPersistedAuthTokens,
  extractRoleFromAccessToken,
  resolveRoleRedirect,
  UserRole
} from "../../../lib/auth/session";
import { useT } from "../../../lib/i18n/useT";
import { GlobalTopBar } from "../../../components/shell/GlobalTopBar";
import {
  buildPortalEntryUrl,
  isPortalTarget,
  isPortalTargetAllowed,
  PortalTarget,
  requestPortalTicket,
  sanitizePortalNext
} from "../../../lib/portal/sso";
import styles from "../../../styles/portalEmbed.module.css";

type BridgeStatus = "loading" | "forbidden" | "error";

/**
 * Deep-link bridge: exchanges the SCMS session for a one-time subsystem ticket
 * and forwards to the real subsystem URL. Bookmarks, stale tabs and expired
 * sessions all funnel through here instead of showing a second login form.
 */
function PortalBridge() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const t = useT("portal");

  const [status, setStatus] = useState<BridgeStatus>("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [role, setRole] = useState<UserRole | null>(null);

  const rawTarget = searchParams?.get("target") ?? null;
  const target: PortalTarget | null = isPortalTarget(rawTarget) ? rawTarget : null;
  const next = sanitizePortalNext(searchParams?.get("next"));

  useEffect(() => {
    if (!target) {
      setStatus("error");
      setErrorMessage(t("embed.invalid.message"));
      return;
    }

    let active = true;

    const run = async () => {
      let accessToken: string | null = null;
      try {
        accessToken = await getValidAccessToken();
      } catch {
        accessToken = null;
      }
      if (!active) {
        return;
      }

      const currentRole = extractRoleFromAccessToken(accessToken);
      setRole(currentRole);

      if (!accessToken || !currentRole) {
        // Remember the deep link so the login page can come back here instead of
        // dropping the user on the role dashboard.
        const resume = `/sso/bridge?target=${target}${
          next ? `&next=${encodeURIComponent(next)}` : ""
        }`;
        try {
          window.sessionStorage.setItem("scms.sso.resume", resume);
        } catch {
          /* Private mode may block storage; fall back to the role dashboard. */
        }
        router.replace("/login");
        return;
      }

      if (!isPortalTargetAllowed(currentRole, target)) {
        setStatus("forbidden");
        return;
      }

      const result = await requestPortalTicket();
      if (!active) {
        return;
      }

      if (!result.ok || !result.ticket) {
        if (result.status === 401) {
          clearPersistedAuthTokens();
          router.replace("/login");
          return;
        }
        setStatus("error");
        setErrorMessage(result.message || t("embed.ticketFailed"));
        return;
      }

      window.location.replace(buildPortalEntryUrl(target, result.ticket, next));
    };

    void run();

    return () => {
      active = false;
    };
  }, [target, next, router, t]);

  const handleBack = () => {
    router.push(resolveRoleRedirect(role));
  };

  return (
    <div className={styles.page}>
      <GlobalTopBar active="home" showCourse showMaterial />
      <main className={styles.body}>
        <div className={styles.state}>
          {status === "loading" ? (
            <>
              <span className={styles.spinner} aria-hidden="true" />
              <p>{t("bridge.loading")}</p>
            </>
          ) : (
            <>
              <i
                className={`fas ${status === "forbidden" ? "fa-lock" : "fa-circle-exclamation"} ${styles.stateIcon}`}
              />
              <h2>{status === "forbidden" ? t("embed.forbidden.title") : t("embed.invalid.title")}</h2>
              <p>{status === "forbidden" ? t("embed.forbidden.message") : errorMessage || t("embed.invalid.message")}</p>
              <button type="button" className={styles.backButton} onClick={handleBack}>
                {t("embed.back")}
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function PortalBridgePage() {
  return (
    <Suspense fallback={null}>
      <PortalBridge />
    </Suspense>
  );
}
