"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getValidAccessToken } from "../../../lib/auth/client";
import { extractRoleFromAccessToken, resolveRoleRedirect, UserRole } from "../../../lib/auth/session";
import { useT } from "../../../lib/i18n/useT";
import { isPortalTarget, isPortalTargetAllowed, PortalTarget, portalBridgePath } from "../../../lib/portal/sso";
import styles from "../../../styles/portalEmbed.module.css";

type PageStatus = "loading" | "forbidden" | "error";

/**
 * Role gate in front of the subsystem bridge. It never renders the subsystem
 * itself; it only verifies authorization and forwards to /sso/bridge.
 */
export default function PortalEntryPage() {
  const params = useParams<{ target: string | string[] }>();
  const router = useRouter();
  const t = useT("portal");

  const [status, setStatus] = useState<PageStatus>("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [role, setRole] = useState<UserRole | null>(null);

  const rawTarget = Array.isArray(params?.target) ? params.target[0] : params?.target;
  const target: PortalTarget | null = isPortalTarget(rawTarget) ? rawTarget : null;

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
        router.replace("/login");
        return;
      }

      if (!isPortalTargetAllowed(currentRole, target)) {
        setStatus("forbidden");
        return;
      }

      router.replace(portalBridgePath(target));
    };

    void run();

    return () => {
      active = false;
    };
  }, [target, router, t]);

  const handleBack = () => {
    router.push(resolveRoleRedirect(role));
  };

  return (
    <div className={styles.page}>
      <main className={styles.body}>
        <div className={styles.state}>
          {status === "loading" ? (
            <>
              <span className={styles.spinner} aria-hidden="true" />
              <p>{t("embed.loading")}</p>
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
