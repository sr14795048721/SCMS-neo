"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { authorizedFetch } from "../../lib/auth/client";
import { useT } from "../../lib/i18n/useT";
import {
  AttendanceActivity,
  AttendanceActivityMember
} from "../../lib/attendance/attendanceActivityTypes";
import styles from "../../styles/publicAttendanceSign.module.css";

type PageState = "loading" | "unauthorized" | "invalid" | "ready" | "ended" | "success";

type ActivityResponse = {
  success?: boolean;
  data?: AttendanceActivity;
  message?: string;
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

  const members = useMemo(() => activity?.members ?? [], [activity?.members]);
  const canCheckIn = Boolean(activity?.memberOfClub) && Boolean(activity) && activity?.status === "OPEN";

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
        ) : state === "unauthorized" ? (
          <section className={styles.stateCard}>
            <i className={`fas fa-user-lock ${styles.stateIconMuted}`} />
            <p className={styles.stateTitle}>{t("state.loginRequired")}</p>
            <p className={styles.stateHint}>{t("state.loginRequiredHint")}</p>
            <Link className={styles.loginButton} href="/login">
              <i className="fas fa-right-to-bracket" /> {t("state.loginAction")}
            </Link>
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
            </div>

            {!activity.memberOfClub ? (
              <p className={styles.notice}>
                <i className="fas fa-circle-info" /> {t("notice.notMember")}
              </p>
            ) : (
              <p className={styles.notice}>
                <i className="fas fa-hand-pointer" /> {t("notice.selfOnly")}
              </p>
            )}

            <div className={styles.memberGrid}>
              {members.map((member) => (
                <MemberTile
                  key={member.studentUserId}
                  member={member}
                  disabled={!canCheckIn || !member.currentUser || member.checkedIn || submitting}
                  busy={submitting && member.currentUser}
                  onCheckIn={() => void handleCheckIn()}
                  t={t}
                />
              ))}
            </div>

            {!members.length ? (
              <p className={styles.notice}>{t("notice.emptyMembers")}</p>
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

  async function loadActivity(shareToken: string) {
    setState("loading");
    setStateMessage("");
    try {
      const response = await authorizedFetch(
        `/api/attendance/sessions/${encodeURIComponent(shareToken)}`,
        { cache: "no-store" }
      );
      if (!response) {
        setState("unauthorized");
        return;
      }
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

  async function handleCheckIn() {
    if (!activity || submitting) {
      return;
    }
    if (!activity.memberOfClub) {
      setErrorMessage(t("notice.notMember"));
      return;
    }
    if (activity.checkedIn) {
      setErrorMessage(t("notice.alreadyCheckedIn"));
      return;
    }

    setSubmitting(true);
    setErrorMessage("");
    try {
      const response = await authorizedFetch(`/api/attendance/sessions/${encodeURIComponent(token)}/check-in`, {
        method: "POST",
        cache: "no-store"
      });
      if (!response) {
        setState("unauthorized");
        return;
      }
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
}

function MemberTile({
  member,
  disabled,
  busy,
  onCheckIn,
  t
}: {
  member: AttendanceActivityMember;
  disabled: boolean;
  busy: boolean;
  onCheckIn: () => void;
  t: ReturnType<typeof useT>;
}) {
  const initial = (member.displayName || "").trim().charAt(0) || "#";
  const classText = classLabel(member, t);

  return (
    <button
      type="button"
      className={[
        styles.memberTile,
        member.checkedIn ? styles.memberTileChecked : "",
        member.currentUser ? styles.memberTileSelf : "",
        disabled ? styles.memberTileDisabled : ""
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={disabled}
      onClick={onCheckIn}
    >
      <span className={styles.avatar}>{initial}</span>
      <span className={styles.memberName}>{member.displayName || t("common.authorFallback")}</span>
      <span className={styles.memberMeta}>{classText}</span>
      {member.currentUser ? <span className={styles.selfBadge}>{t("member.self")}</span> : null}
      {member.checkedIn ? (
        <span className={styles.checkBadge}>
          <i className={`fas ${busy ? "fa-spinner fa-spin" : "fa-circle-check"}`} />
          {t("member.checkedIn")}
        </span>
      ) : null}
    </button>
  );
}

function classLabel(member: AttendanceActivityMember, t: ReturnType<typeof useT>) {
  const gradeKey = `common.gradeLabels.${member.grade}`;
  const gradeLabel = member.grade ? t(gradeKey) : "";
  const parts = [gradeLabel === gradeKey ? "" : gradeLabel, member.className].filter(Boolean);
  return parts.join(" ") || t("common.classFallback");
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
