"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getValidAccessToken } from "../../lib/auth/client";
import { useT } from "../../lib/i18n/useT";
import { AttendanceActivity } from "../../lib/attendance/attendanceActivityTypes";
import styles from "../../styles/publicAttendanceSign.module.css";

type PageState = "loading" | "invalid" | "ready" | "ended" | "success";

type ActivityResponse = {
  success?: boolean;
  data?: AttendanceActivity;
  message?: string;
};

type CheckInBody = {
  className?: string;
  studentName?: string;
};

export function PublicAttendanceSignPage() {
  const t = useT("publicAttendanceSign");
  const params = useParams<{ token: string }>();
  const token = String(params?.token || "");

  const [state, setState] = useState<PageState>("loading");
  const [stateMessage, setStateMessage] = useState("");
  const [activity, setActivity] = useState<AttendanceActivity | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [proxyClassName, setProxyClassName] = useState("");
  const [proxyStudentName, setProxyStudentName] = useState("");

  const isOpen = Boolean(activity) && activity?.status === "OPEN";
  const scope = activity?.attendanceScope ?? "SELF";
  const openScope = scope === "CLUB_OPEN" || scope === "PUBLIC";

  useEffect(() => {
    if (!token) {
      setState("invalid");
      return;
    }
    void loadActivity(token);
  }, [token]);

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <header className={styles.header}>
          <span className={styles.brand}>
            <i className="fas fa-fingerprint" /> SCMS Plus
          </span>
          <h1 className={styles.title}>{t("page.title")}</h1>
          <p className={styles.subtitle}>{t("page.subtitle")}</p>
        </header>

        {state === "loading" ? (
          <section className={styles.stateCard}>
            <i className={`fas fa-spinner fa-spin ${styles.stateIcon}`} />
            <p className={styles.stateTitle}>{t("state.loading")}</p>
          </section>
        ) : state === "invalid" || state === "ended" ? (
          <section className={styles.stateCard}>
            <i className={`fas ${state === "ended" ? "fa-flag-checkered" : "fa-triangle-exclamation"} ${styles.stateIconMuted}`} />
            <p className={styles.stateTitle}>
              {state === "ended" ? stateMessage || t("state.ended") : stateMessage || t("state.invalid")}
            </p>
            <p className={styles.stateHint}>{state === "ended" ? t("state.endedHint") : t("state.invalidHint")}</p>
          </section>
        ) : state === "success" && activity ? (
          <section className={styles.card}>
            <div className={styles.successCard}>
              <i className={`fas fa-circle-check ${styles.successIcon}`} />
              <h2 className={styles.successTitle}>{t("result.title")}</h2>
              <div className={styles.successList}>
                <div className={styles.successRow}>
                  <span className={styles.successLabel}>{t("result.activity")}</span>
                  <span className={styles.successValue}>{activity.title}</span>
                </div>
                <div className={styles.successRow}>
                  <span className={styles.successLabel}>{t("result.club")}</span>
                  <span className={styles.successValue}>{activity.clubName}</span>
                </div>
                <div className={styles.successRow}>
                  <span className={styles.successLabel}>{t("result.scored")}</span>
                  <span className={styles.successValue}>
                    {activity.scoreDelta > 0 ? `+${activity.scoreDelta}` : activity.scoreDelta}
                  </span>
                </div>
                <div className={styles.successRow}>
                  <span className={styles.successLabel}>{t("result.count")}</span>
                  <span className={styles.successValue}>
                    {t("session.progress", {
                      checked: activity.checkedInCount,
                      total: activity.totalMembers
                    })}
                  </span>
                </div>
              </div>
              <p className={styles.successHint}>{t("result.hint")}</p>
            </div>
          </section>
        ) : activity ? (
          <section className={styles.card}>
            <div className={styles.sessionInfo}>
              <p className={styles.clubName}>{activity.clubName}</p>
              <h2 className={styles.sessionTitle}>{activity.title}</h2>
              <div className={styles.sessionMeta}>
                {activity.scoreDelta ? (
                  <span className={styles.scoreBadge}>
                    <i className="fas fa-coins" /> {t("session.scoreValue", { delta: activity.scoreDelta })}
                  </span>
                ) : null}
                {activity.scoreRuleName ? <span>{activity.scoreRuleName}</span> : null}
                <span className={`${styles.sessionStatus} ${styles.sessionStatusOpen}`}>
                  {t("session.statusOPEN")}
                </span>
              </div>
              <p className={styles.sessionEndsAt}>
                <i className="fas fa-hourglass-half" />
                {activity.endsAt
                  ? t("session.endsAt", { time: formatDateTime(activity.endsAt, t("common.timeFallback")) })
                  : t("session.endsAtFallback")}
              </p>
              <p className={styles.sessionEndsAt}>
                <i className="fas fa-user-check" />
                {t("session.progress", {
                  checked: activity.checkedInCount,
                  total: activity.totalMembers
                })}
              </p>
            </div>

            {openScope ? (
              <p className={styles.notice}>
                <i className="fas fa-hand-pointer" /> {t("notice.openScope")}
              </p>
            ) : !activity.memberOfClub ? (
              <p className={styles.notice}>
                <i className="fas fa-circle-info" /> {t("notice.notMember")}
              </p>
            ) : null}

            {activity.memberOfClub && !activity.checkedIn ? (
              <button
                type="button"
                className={styles.selfAction}
                disabled={submitting}
                onClick={() => void handleSelfCheckIn()}
              >
                <i className="fas fa-user-check" />
                {submitting ? t("action.submitting") : t("action.selfCheckIn")}
              </button>
            ) : null}

            {activity.memberOfClub && activity.checkedIn ? (
              <p className={styles.notice}>
                <i className="fas fa-circle-check" /> {t("notice.alreadyCheckedIn")}
              </p>
            ) : null}

            {openScope ? (
              <div className={styles.proxySection}>
                <h3 className={styles.proxyTitle}>{t("proxy.title")}</h3>
                <p className={styles.proxyHint}>
                  {scope === "PUBLIC" && !activity.currentUserId
                    ? t("proxy.hintAnonymous")
                    : t("proxy.hint")}
                </p>
                {scope === "CLUB_OPEN" && !activity.currentUserId ? (
                  <Link className={styles.loginButton} href={`/login?redirect=/attendance/sign/${encodeURIComponent(token)}`}>
                    <i className="fas fa-right-to-bracket" /> {t("state.loginAction")}
                  </Link>
                ) : (
                  <>
                    <div className={styles.proxyFields}>
                      <input
                        className={styles.proxyInput}
                        value={proxyClassName}
                        placeholder={t("proxy.classPlaceholder")}
                        onChange={(event) => setProxyClassName(event.target.value)}
                      />
                      <input
                        className={styles.proxyInput}
                        value={proxyStudentName}
                        placeholder={t("proxy.namePlaceholder")}
                        onChange={(event) => setProxyStudentName(event.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className={styles.proxySubmit}
                      disabled={submitting}
                      onClick={() => void handleProxyCheckIn()}
                    >
                      <i className={`fas ${submitting ? "fa-spinner fa-spin" : "fa-user-pen"}`} />
                      {submitting ? t("action.submitting") : t("proxy.submit")}
                    </button>
                  </>
                )}
              </div>
            ) : null}

            {errorMessage ? (
              <p className={styles.error} role="alert">
                <i className="fas fa-circle-exclamation" /> {errorMessage}
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </main>
  );

  async function requestAttendance(path: string, method: "GET" | "POST", body?: CheckInBody) {
    let headers: Record<string, string> = {};
    try {
      const accessToken = await getValidAccessToken();
      if (accessToken) {
        headers = { Authorization: `Bearer ${accessToken}` };
      }
    } catch {
      headers = {};
    }
    if (body) {
      headers["Content-Type"] = "application/json";
    }
    return fetch(path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
  }

  async function loadActivity(shareToken: string) {
    setState("loading");
    setStateMessage("");
    try {
      const response = await requestAttendance(
        `/api/attendance/sessions/${encodeURIComponent(shareToken)}`,
        "GET"
      );
      const payload = (await response.json().catch(() => null)) as ActivityResponse | null;

      if (!response.ok || payload?.success !== true || !payload.data) {
        setState("invalid");
        setStateMessage(payload?.message && payload.message !== "attendance activity request failed" ? payload.message : "");
        return;
      }

      setActivity(payload.data);
      if (payload.data.status !== "OPEN") {
        setState("ended");
        return;
      }
      setState("ready");
    } catch {
      setState("invalid");
      setStateMessage(t("state.networkFailed"));
    }
  }

  async function handleSelfCheckIn() {
    if (!activity || submitting) {
      return;
    }
    if (activity.checkedIn) {
      setErrorMessage(t("notice.alreadyCheckedIn"));
      return;
    }

    setSubmitting(true);
    setErrorMessage("");
    try {
      const response = await requestAttendance(
        `/api/attendance/sessions/${encodeURIComponent(token)}/check-in`,
        "POST"
      );
      const payload = (await response.json().catch(() => null)) as ActivityResponse | null;

      if (!response.ok || payload?.success !== true || !payload.data) {
        setErrorMessage(payload?.message || t("state.checkInFailed"));
        return;
      }

      setActivity(payload.data);
      setState("success");
    } catch {
      setErrorMessage(t("state.networkFailed"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleProxyCheckIn() {
    if (!activity || submitting) {
      return;
    }
    const className = proxyClassName.trim();
    const studentName = proxyStudentName.trim();
    if (!className || !studentName) {
      setErrorMessage(t("proxy.missingFields"));
      return;
    }

    setSubmitting(true);
    setErrorMessage("");
    try {
      const response = await requestAttendance(
        `/api/attendance/sessions/${encodeURIComponent(token)}/check-in`,
        "POST",
        { className, studentName }
      );
      const payload = (await response.json().catch(() => null)) as ActivityResponse | null;

      if (!response.ok || payload?.success !== true || !payload.data) {
        setErrorMessage(payload?.message || t("state.checkInFailed"));
        return;
      }

      setActivity(payload.data);
      setProxyClassName("");
      setProxyStudentName("");
      setState("success");
    } catch {
      setErrorMessage(t("state.networkFailed"));
    } finally {
      setSubmitting(false);
    }
  }
}

function formatDateTime(value: string | null, fallback: string) {
  if (!value) {
    return fallback;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return fallback;
  }
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
