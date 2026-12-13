"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PaginationBar } from "../common/PaginationBar";
import { PortalShell } from "../portal/PortalShell";
import {
  fetchActivityRegistrationsRequest,
  reviewActivityRegistrationRequest
} from "../../lib/activity/registrationClient";
import { ActivityRegistrationItem } from "../../lib/activity/registrationTypes";
import { useT } from "../../lib/i18n/useT";
import { useNotify } from "../../lib/notify/useNotify";
import { useConfirm } from "../../lib/notify/useConfirm";
import { paginateItems } from "../../lib/pagination";
import { fetchManagerClubsRequest } from "../../lib/manager/clubClient";
import {
  closeManagerActivityRequest,
  createManagerActivityRequest,
  fetchManagerActivitiesRequest,
  publishManagerActivityRequest,
  updateManagerActivityRequest
} from "../../lib/manager/activityClient";
import { ManagerClubSummary } from "../../lib/manager/clubTypes";
import { ManagerActivityItem, ManagerActivityMutationPayload } from "../../lib/manager/activityTypes";
import {
  endManagerAttendanceSessionRequest,
  fetchManagerAttendanceSessionDetailRequest,
  fetchManagerAttendanceSessionsRequest
} from "../../lib/manager/attendanceClient";
import {
  ManagerAttendanceSessionDetail,
  ManagerAttendanceSessionSummary
} from "../../lib/manager/attendanceTypes";
import { fetchManagerScoreRulesRequest } from "../../lib/manager/scoreClient";
import { ManagerScoreRule } from "../../lib/manager/scoreTypes";
import { formatStudentClassName } from "../../lib/student/fieldConstraints";
import { useManagerPortalState } from "../../lib/manager/useManagerPortalState";
import shellStyles from "../../styles/teacherShell.module.css";
import styles from "../../styles/teacherActivities.module.css";

type ClubsResponse = {
  success?: boolean;
  data?: ManagerClubSummary[];
  message?: string;
};

type ActivitiesResponse = {
  success?: boolean;
  data?: ManagerActivityItem[];
  message?: string;
};

type ActivityMutationResponse = {
  success?: boolean;
  data?: ManagerActivityItem;
  message?: string;
};

type ActivityRegistrationsResponse = {
  success?: boolean;
  data?: ActivityRegistrationItem[];
  message?: string;
};

type ScoreRulesResponse = {
  success?: boolean;
  data?: ManagerScoreRule[];
  message?: string;
};

type AttendanceSessionsResponse = {
  success?: boolean;
  data?: ManagerAttendanceSessionSummary[];
  message?: string;
};

type AttendanceSessionDetailResponse = {
  success?: boolean;
  data?: ManagerAttendanceSessionDetail;
  message?: string;
};

type ActivityFormState = {
  clubId: string;
  title: string;
  description: string;
  location: string;
  startTime: string;
  endTime: string;
  capacity: string;
  activityType: "NORMAL" | "ATTENDANCE";
  registrationApprovalRequired: boolean;
  attendanceScoreRuleId: string;
  completionScoreRuleId: string;
  attendanceScope: "SELF" | "CLUB_OPEN" | "PUBLIC";
  recurringType: "NONE" | "WEEKLY" | "MONTHLY";
  recurringDays: number[];
};

const EMPTY_FORM: ActivityFormState = {
  clubId: "",
  title: "",
  description: "",
  location: "",
  startTime: "",
  endTime: "",
  capacity: "30",
  activityType: "NORMAL",
  registrationApprovalRequired: false,
  attendanceScoreRuleId: "",
  completionScoreRuleId: "",
  attendanceScope: "SELF",
  recurringType: "NONE",
  recurringDays: []
};

export function TeacherActivitiesPage() {
  const t = useT("teacherActivities");
  const tPagination = useT("pagination");
  const notify = useNotify();
  const confirm = useConfirm();
  const router = useRouter();
  const portal = useManagerPortalState(t("common.defaultName"));
  const [clubs, setClubs] = useState<ManagerClubSummary[]>([]);
  const [scoreRules, setScoreRules] = useState<ManagerScoreRule[]>([]);
  const [activities, setActivities] = useState<ManagerActivityItem[]>([]);
  const [activityPage, setActivityPage] = useState(1);
  const [editingActivityId, setEditingActivityId] = useState<number | null>(null);
  const [form, setForm] = useState<ActivityFormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionActivityId, setActionActivityId] = useState<number | null>(null);
  const [openRosterActivityId, setOpenRosterActivityId] = useState<number | null>(null);
  const [rosterLoadingActivityId, setRosterLoadingActivityId] = useState<number | null>(null);
  const [reviewingRegistrationId, setReviewingRegistrationId] = useState<number | null>(null);
  const [activityRegistrations, setActivityRegistrations] = useState<Record<number, ActivityRegistrationItem[]>>({});
  const [attendanceSessions, setAttendanceSessions] = useState<Record<number, ManagerAttendanceSessionSummary[]>>({});
  const [attendanceDetails, setAttendanceDetails] = useState<Record<number, ManagerAttendanceSessionDetail>>({});
  const [openAttendanceActivityId, setOpenAttendanceActivityId] = useState<number | null>(null);
  const [attendanceLoadingActivityId, setAttendanceLoadingActivityId] = useState<number | null>(null);
  const [attendanceEndingActivityId, setAttendanceEndingActivityId] = useState<number | null>(null);
  const [shareOrigin, setShareOrigin] = useState("");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setShareOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    if (!portal.authorized) {
      return;
    }
    void loadData();
  }, [portal.authorized]);

  useEffect(() => {
    const clubId = Number(form.clubId);
    if (!portal.authorized || !clubId) {
      setScoreRules([]);
      return;
    }

    let active = true;
    void (async () => {
      const response = await fetchManagerScoreRulesRequest(clubId);
      if (!active || !response) {
        return;
      }
      const result = (await response.json().catch(() => null)) as ScoreRulesResponse | null;
      if (!active) {
        return;
      }
      const rules = response.ok && result?.success ? result.data || [] : [];
      setScoreRules(rules.filter((rule) => rule.status === "ACTIVE"));
    })();

    return () => {
      active = false;
    };
  }, [form.clubId, portal.authorized]);

  const draftCount = useMemo(
    () => activities.filter((item) => item.status === "DRAFT").length,
    [activities]
  );
  const pagedActivities = useMemo(() => paginateItems(activities, activityPage, 10), [activities, activityPage]);

  if (portal.checking) {
    return (
      <main className={shellStyles.page}>
        <section className={shellStyles.loadingCard}>
          <p>{t("common.loading")}</p>
        </section>
      </main>
    );
  }

  if (!portal.authorized || portal.redirecting) {
    return null;
  }

  return (
    <PortalShell
      title={t("header.title")}
      subtitle={t("meta.description")}
      profileName={portal.profileName}
      profileHint={t("common.profileHint")}
      avatarUrl={portal.avatarUrl}
      profileLoading={!portal.managerInfo}
      onProfileClick={() => router.push("/club-admin/profile")}
      logoutLabel={t("common.logout")}
      logoutPendingLabel={t("common.loggingOut")}
      logoutSubmitting={portal.logoutSubmitting}
      onLogout={portal.handleLogout}
    >
      <section className={styles.stack}>
        <div className={styles.topBar}>
          <button type="button" className={styles.backButton} onClick={() => router.push("/club-admin", { scroll: true })}>
            <i className="fas fa-arrow-left" />
            {t("common.back")}
          </button>
        </div>

        <article className={styles.panel}>
          <h2 className={styles.panelTitle}>
            <i className="fas fa-chart-line" />
            {t("summary.title")}
          </h2>
          <p className={styles.panelHint}>{t("summary.description")}</p>
          <div className={styles.metaGrid}>
            <div className={styles.metaBox}>
              <dt>{t("summary.items.total")}</dt>
              <dd>{activities.length}</dd>
            </div>
            <div className={styles.metaBox}>
              <dt>{t("summary.items.draft")}</dt>
              <dd>{draftCount}</dd>
            </div>
            <div className={styles.metaBox}>
              <dt>{t("summary.items.clubs")}</dt>
              <dd>{clubs.length}</dd>
            </div>
          </div>
        </article>

        <section className={styles.layout}>
          <article className={styles.panel}>
            <h3 className={styles.panelTitle}>
              <i className="fas fa-pen-ruler" />
              {editingActivityId ? t("form.editTitle") : t("form.createTitle")}
            </h3>
            <p className={styles.panelHint}>{t("form.description")}</p>

            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label htmlFor="activity-club">{t("form.fields.club")}</label>
                <select
                  id="activity-club"
                  value={form.clubId}
                  onChange={(event) => setForm((prev) => ({ ...prev, clubId: event.target.value }))}
                >
                  <option value="">{t("form.fields.clubPlaceholder")}</option>
                  {clubs.map((club) => (
                    <option key={club.clubId} value={String(club.clubId)}>
                      {club.clubName}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="activity-type">{t("form.fields.activityType")}</label>
                <select
                  id="activity-type"
                  value={form.activityType}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      activityType: event.target.value === "ATTENDANCE" ? "ATTENDANCE" : "NORMAL"
                    }))
                  }
                >
                  <option value="NORMAL">{t("form.fields.activityTypeNormal")}</option>
                  <option value="ATTENDANCE">{t("form.fields.activityTypeAttendance")}</option>
                </select>
              </div>
              {form.activityType === "ATTENDANCE" ? (
                <div className={styles.field}>
                  <label htmlFor="activity-score-rule">{t("form.fields.attendanceScoreRule")}</label>
                  <select
                    id="activity-score-rule"
                    value={form.attendanceScoreRuleId}
                    onChange={(event) => setForm((prev) => ({ ...prev, attendanceScoreRuleId: event.target.value }))}
                  >
                    <option value="">{t("form.fields.attendanceScoreRulePlaceholder")}</option>
                    {scoreRules.map((rule) => (
                      <option key={rule.id} value={String(rule.id)}>
                        {`${rule.name} (${rule.scoreDelta > 0 ? `+${rule.scoreDelta}` : rule.scoreDelta})`}
                      </option>
                    ))}
                  </select>
                  <small className={styles.fieldHint}>{t("form.fields.attendanceScoreRuleHint")}</small>
                </div>
              ) : null}
              {form.activityType === "NORMAL" ? (
                <>
                  <div className={styles.field}>
                    <label htmlFor="activity-approval" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <input
                        id="activity-approval"
                        type="checkbox"
                        checked={form.registrationApprovalRequired}
                        style={{ width: "auto" }}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, registrationApprovalRequired: event.target.checked }))
                        }
                      />
                      {t("form.fields.registrationApprovalRequired")}
                    </label>
                    <small className={styles.fieldHint}>{t("form.fields.registrationApprovalRequiredHint")}</small>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="activity-completion-score-rule">{t("form.fields.completionScoreRule")}</label>
                    <select
                      id="activity-completion-score-rule"
                      value={form.completionScoreRuleId}
                      onChange={(event) => setForm((prev) => ({ ...prev, completionScoreRuleId: event.target.value }))}
                    >
                      <option value="">{t("form.fields.completionScoreRulePlaceholder")}</option>
                      {scoreRules.map((rule) => (
                        <option key={rule.id} value={String(rule.id)}>
                          {`${rule.name} (${rule.scoreDelta > 0 ? `+${rule.scoreDelta}` : rule.scoreDelta})`}
                        </option>
                      ))}
                    </select>
                    <small className={styles.fieldHint}>{t("form.fields.completionScoreRuleHint")}</small>
                  </div>
                </>
              ) : null}
              {form.activityType === "ATTENDANCE" ? (
                <div className={styles.field}>
                  <label htmlFor="activity-attendance-scope">{t("form.fields.attendanceScope")}</label>
                  <select
                    id="activity-attendance-scope"
                    value={form.attendanceScope}
                    onChange={(event) =>
                      setForm((prev) => {
                        const next = event.target.value;
                        return {
                          ...prev,
                          attendanceScope: next === "CLUB_OPEN" || next === "PUBLIC" ? next : "SELF"
                        };
                      })
                    }
                  >
                    <option value="SELF">{t("form.fields.attendanceScopeSelf")}</option>
                    <option value="CLUB_OPEN">{t("form.fields.attendanceScopeClubOpen")}</option>
                    <option value="PUBLIC">{t("form.fields.attendanceScopePublic")}</option>
                  </select>
                  <small className={styles.fieldHint}>{t("form.fields.attendanceScopeHint")}</small>
                </div>
              ) : null}
              {form.activityType === "ATTENDANCE" ? (
                <div className={styles.field}>
                  <label htmlFor="activity-recurring-type">{t("form.fields.recurringType")}</label>
                  <select
                    id="activity-recurring-type"
                    value={form.recurringType}
                    onChange={(event) =>
                      setForm((prev) => {
                        const next = event.target.value;
                        return {
                          ...prev,
                          recurringType: next === "WEEKLY" || next === "MONTHLY" ? next : "NONE",
                          recurringDays: next === "WEEKLY" || next === "MONTHLY" ? prev.recurringDays : []
                        };
                      })
                    }
                  >
                    <option value="NONE">{t("form.fields.recurringTypeNone")}</option>
                    <option value="WEEKLY">{t("form.fields.recurringTypeWeekly")}</option>
                    <option value="MONTHLY">{t("form.fields.recurringTypeMonthly")}</option>
                  </select>
                  <small className={styles.fieldHint}>{t("form.fields.recurringTypeHint")}</small>
                  {form.recurringType !== "NONE" ? (
                    <div className={styles.recurringDays}>
                      {(form.recurringType === "WEEKLY"
                        ? [1, 2, 3, 4, 5, 6, 7]
                        : Array.from({ length: 31 }, (_, index) => index + 1)
                      ).map((day) => (
                        <button
                          key={day}
                          type="button"
                          className={
                            form.recurringDays.includes(day)
                              ? `${styles.recurringDayChip} ${styles.recurringDayChipActive}`
                              : styles.recurringDayChip
                          }
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              recurringDays: prev.recurringDays.includes(day)
                                ? prev.recurringDays.filter((item) => item !== day)
                                : [...prev.recurringDays, day].sort((left, right) => left - right)
                            }))
                          }
                        >
                          {form.recurringType === "WEEKLY"
                            ? t(`form.fields.weekdays.${day}`)
                            : String(day)}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className={styles.field}>
                <label htmlFor="activity-title">{t("form.fields.title")}</label>
                <input
                  id="activity-title"
                  value={form.title}
                  onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="activity-location">{t("form.fields.location")}</label>
                <input
                  id="activity-location"
                  value={form.location}
                  onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="activity-start">{t("form.fields.startTime")}</label>
                <input
                  id="activity-start"
                  type="datetime-local"
                  value={form.startTime}
                  onChange={(event) => setForm((prev) => ({ ...prev, startTime: event.target.value }))}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="activity-end">{t("form.fields.endTime")}</label>
                <input
                  id="activity-end"
                  type="datetime-local"
                  value={form.endTime}
                  onChange={(event) => setForm((prev) => ({ ...prev, endTime: event.target.value }))}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="activity-capacity">{t("form.fields.capacity")}</label>
                <input
                  id="activity-capacity"
                  type="number"
                  min={1}
                  value={form.capacity}
                  onChange={(event) => setForm((prev) => ({ ...prev, capacity: event.target.value }))}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="activity-description">{t("form.fields.description")}</label>
                <textarea
                  id="activity-description"
                  value={form.description}
                  onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                />
              </div>
            </div>

            <div className={styles.formActions}>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={submitting}
                onClick={() => {
                  void handleSubmit();
                }}
              >
                {submitting ? t("form.submitting") : editingActivityId ? t("form.save") : t("form.create")}
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => {
                  setEditingActivityId(null);
                  setForm(EMPTY_FORM);
                }}
              >
                {t("form.reset")}
              </button>
            </div>
          </article>

          <article className={styles.panel}>
            <h3 className={styles.panelTitle}>
              <i className="fas fa-calendar-check" />
              {t("list.title")}
            </h3>
            <p className={styles.panelHint}>{t("list.description")}</p>

            {loading ? (
              <div className={styles.emptyPanel}>
                <p>{t("common.loading")}</p>
              </div>
            ) : activities.length ? (
              <>
              <div className={styles.cards}>
                {pagedActivities.items.map((activity) => {
                  const registrations = activityRegistrations[activity.id] || [];
                  const rosterOpen = openRosterActivityId === activity.id;
                  const attendanceSession = resolveAttendanceSession(activity);
                  const attendanceOpen = openAttendanceActivityId === activity.id;
                  const attendanceDetail = attendanceSession
                    ? attendanceDetails[attendanceSession.sessionId]
                    : undefined;
                  const attendanceShareUrl =
                    shareOrigin && attendanceSession
                      ? `${shareOrigin}/scms/attendance/sign/${attendanceSession.shareToken}`
                      : "";

                  return (
                    <article key={activity.id} className={styles.activityCard}>
                      <div className={styles.head}>
                        <div>
                          <h4 className={styles.title}>{activity.title}</h4>
                          <p className={styles.clubName}>{activity.clubName}</p>
                          {activity.activityType === "ATTENDANCE" ||
                          activity.registrationApprovalRequired ||
                          activity.completionScoreRuleId ? (
                            <div className={styles.badgeRow}>
                              {activity.activityType === "ATTENDANCE" ? (
                                <span className={styles.attendanceBadge}>
                                  <i className="fas fa-clipboard-check" />
                                  {t("list.badges.attendance")}
                                </span>
                              ) : null}
                              {activity.activityType === "ATTENDANCE" &&
                              activity.recurringType !== "NONE" ? (
                                <span className={styles.recurringBadge}>
                                  <i className="fas fa-repeat" />
                                  {activity.recurringType === "WEEKLY"
                                    ? t("list.badges.recurringWeekly", {
                                        days: formatRecurringDays(activity.recurringType, activity.recurringDays)
                                      })
                                    : t("list.badges.recurringMonthly", {
                                        days: formatRecurringDays(activity.recurringType, activity.recurringDays)
                                      })}
                                </span>
                              ) : null}
                              {activity.activityType !== "ATTENDANCE" &&
                              activity.registrationApprovalRequired ? (
                                <span className={styles.approvalBadge}>
                                  <i className="fas fa-user-check" />
                                  {t("list.badges.approvalRequired")}
                                </span>
                              ) : null}
                              {activity.activityType !== "ATTENDANCE" &&
                              activity.completionScoreRuleId ? (
                                <span className={styles.scoreBadge}>
                                  <i className="fas fa-star" />
                                  {resolveCompletionScoreRuleName(activity.completionScoreRuleId)
                                    ? t("list.badges.completionScore", {
                                        rule: resolveCompletionScoreRuleName(
                                          activity.completionScoreRuleId
                                        )
                                      })
                                    : t("list.badges.completionScoreGeneric")}
                                </span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                        <span
                          className={
                            activity.status === "PUBLISHED"
                              ? styles.statusPublished
                              : activity.status === "CLOSED"
                                ? styles.statusClosed
                                : styles.statusDraft
                          }
                        >
                          {t(`status.${activity.status || "DRAFT"}`)}
                        </span>
                      </div>
                      <p className={styles.description}>
                        {activity.description || t("list.descriptionFallback")}
                      </p>
                      <dl className={styles.metaGrid}>
                        <div className={styles.metaBox}>
                          <dt>{t("list.meta.time")}</dt>
                          <dd>{formatDateTimeRange(activity.startTime, activity.endTime, t("common.timeFallback"))}</dd>
                        </div>
                        <div className={styles.metaBox}>
                          <dt>{t("list.meta.location")}</dt>
                          <dd>{activity.location || t("list.locationFallback")}</dd>
                        </div>
                        <div className={styles.metaBox}>
                          <dt>{t("list.meta.capacity")}</dt>
                          <dd>{activity.capacity}</dd>
                        </div>
                        <div className={styles.metaBox}>
                          <dt>{t("list.meta.registrationCount")}</dt>
                          <dd>{activity.registrationCount}</dd>
                        </div>
                        {attendanceSession ? (
                          <div className={styles.metaBox}>
                            <dt>{t("list.meta.attendanceCount")}</dt>
                            <dd>
                              {t("list.attendanceCount", {
                                checked: attendanceSession.checkedInCount,
                                total: attendanceSession.totalMembers
                              })}
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                      <div className={styles.actions}>
                        {attendanceSession ? (
                          <button
                            type="button"
                            className={styles.secondaryButton}
                            onClick={() => {
                              void handleAttendanceToggle(activity, attendanceSession);
                            }}
                          >
                            {attendanceOpen ? t("list.actions.hideAttendance") : t("list.actions.viewAttendance")}
                          </button>
                        ) : null}
                        {attendanceSession && attendanceShareUrl ? (
                          <button
                            type="button"
                            className={styles.secondaryButton}
                            onClick={() => {
                              void copyAttendanceLink(attendanceShareUrl);
                            }}
                          >
                            <i className="fas fa-link" />
                            {t("list.actions.copyAttendanceLink")}
                          </button>
                        ) : null}
                        {attendanceSession && attendanceSession.status === "OPEN" ? (
                          <button
                            type="button"
                            className={styles.dangerButton}
                            disabled={attendanceEndingActivityId === activity.id}
                            onClick={() => {
                              void handleEndAttendance(activity, attendanceSession);
                            }}
                          >
                            {attendanceEndingActivityId === activity.id
                              ? t("list.actions.ending")
                              : t("list.actions.endAttendance")}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className={styles.secondaryButton}
                          onClick={() => {
                            void handleRosterToggle(activity.id);
                          }}
                        >
                          {rosterOpen ? t("list.actions.hideRoster") : t("list.actions.viewRoster")}
                        </button>
                        <button
                          type="button"
                          className={styles.secondaryButton}
                          onClick={() => fillFormForEdit(activity)}
                        >
                          {t("list.actions.edit")}
                        </button>
                        {activity.status === "DRAFT" ? (
                          <button
                            type="button"
                            className={styles.primaryButton}
                            disabled={actionActivityId === activity.id}
                            onClick={() => {
                              void handleStatusAction(activity.id, "publish");
                            }}
                          >
                            {actionActivityId === activity.id ? t("list.actions.submitting") : t("list.actions.publish")}
                          </button>
                        ) : null}
                        {activity.status === "PUBLISHED" ? (
                          <button
                            type="button"
                            className={styles.dangerButton}
                            disabled={actionActivityId === activity.id}
                            onClick={() => {
                              void handleStatusAction(activity.id, "close");
                            }}
                          >
                            {actionActivityId === activity.id ? t("list.actions.submitting") : t("list.actions.close")}
                          </button>
                        ) : null}
                      </div>
                      {rosterOpen ? (
                        <section className={styles.registrationPanel}>
                          <div className={styles.registrationPanelHead}>
                            <strong>{t("list.registrationsTitle")}</strong>
                            <span>{t("list.registrationsCount", { count: activity.registrationCount })}</span>
                          </div>
                          {rosterLoadingActivityId === activity.id ? (
                            <div className={styles.registrationEmpty}>
                              <p>{t("list.registrationsLoading")}</p>
                            </div>
                          ) : registrations.length ? (
                            <div className={styles.tableWrap}>
                              <table className={styles.table}>
                                <thead>
                                  <tr>
                                    <th>{t("table.registration.displayName")}</th>
                                    <th>{t("table.registration.grade")}</th>
                                    <th>{t("table.registration.className")}</th>
                                    <th>{t("table.registration.registeredAt")}</th>
                                    <th>{t("table.registration.status")}</th>
                                    <th>{t("table.registration.actions")}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {registrations.map((registration) => (
                                    <tr key={registration.registrationId}>
                                      <td>{registration.displayName || t("common.emptyValue")}</td>
                                      <td>{formatGradeLabel(registration.grade, t("common.emptyValue"), t)}</td>
                                      <td>
                                        {registration.className
                                          ? formatStudentClassName(registration.className)
                                          : t("common.emptyValue")}
                                      </td>
                                      <td>{formatDateTime(registration.registeredAt, t("common.emptyValue"))}</td>
                                      <td>
                                        {registration.status === "PENDING" ? (
                                          <span className={styles.statusPending}>
                                            {t("list.registrationStatus.pending")}
                                          </span>
                                        ) : registration.status === "REJECTED" ? (
                                          <span className={styles.statusRejected}>
                                            {t("list.registrationStatus.rejected")}
                                          </span>
                                        ) : (
                                          <span className={styles.statusRegistered}>
                                            {t("list.registrationStatus.registered")}
                                          </span>
                                        )}
                                      </td>
                                      <td>
                                        {registration.status === "PENDING" ? (
                                          <div className={styles.tableActions}>
                                            <button
                                              type="button"
                                              className={styles.approveButton}
                                              disabled={reviewingRegistrationId !== null}
                                              onClick={() => {
                                                void handleReviewRegistration(
                                                  activity.id,
                                                  registration.registrationId,
                                                  true
                                                );
                                              }}
                                            >
                                              {reviewingRegistrationId === registration.registrationId
                                                ? t("list.actions.reviewing")
                                                : t("list.actions.approve")}
                                            </button>
                                            <button
                                              type="button"
                                              className={styles.rejectButton}
                                              disabled={reviewingRegistrationId !== null}
                                              onClick={() => {
                                                void handleReviewRegistration(
                                                  activity.id,
                                                  registration.registrationId,
                                                  false
                                                );
                                              }}
                                            >
                                              {reviewingRegistrationId === registration.registrationId
                                                ? t("list.actions.reviewing")
                                                : t("list.actions.reject")}
                                            </button>
                                          </div>
                                        ) : (
                                          <span className={styles.emptyValue}>{t("common.emptyValue")}</span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <div className={styles.registrationEmpty}>
                              <p>{t("list.registrationsEmpty")}</p>
                            </div>
                          )}
                        </section>
                      ) : null}
                      {attendanceOpen && attendanceSession ? (
                        <section className={styles.registrationPanel}>
                          <div className={styles.registrationPanelHead}>
                            <strong>{t("list.attendanceTitle")}</strong>
                            <span>
                              {t("list.attendanceCount", {
                                checked: attendanceSession.checkedInCount,
                                total: attendanceSession.totalMembers
                              })}
                            </span>
                          </div>
                          {attendanceShareUrl ? (
                            <code className={styles.attendanceShare}>{attendanceShareUrl}</code>
                          ) : null}
                          {attendanceLoadingActivityId === activity.id ? (
                            <div className={styles.registrationEmpty}>
                              <p>{t("list.attendanceLoading")}</p>
                            </div>
                          ) : attendanceDetail && attendanceDetail.members.length ? (
                            <div className={styles.tableWrap}>
                              <table className={styles.table}>
                                <thead>
                                  <tr>
                                    <th>{t("table.attendance.displayName")}</th>
                                    <th>{t("table.attendance.className")}</th>
                                    <th>{t("table.attendance.checkInAt")}</th>
                                    <th>{t("table.attendance.status")}</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {attendanceDetail.members.map((member) => (
                                    <tr key={member.studentUserId}>
                                      <td>{member.displayName || t("common.emptyValue")}</td>
                                      <td>
                                        {member.className
                                          ? formatStudentClassName(member.className)
                                          : t("common.emptyValue")}
                                      </td>
                                      <td>{formatDateTime(member.checkInAt, t("common.emptyValue"))}</td>
                                      <td>
                                        {member.status === "CHECKED_IN" || member.status === "CHECKED_OUT"
                                          ? t("list.attendanceStatus.checked")
                                          : t("list.attendanceStatus.pending")}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <div className={styles.registrationEmpty}>
                              <p>{t("list.attendanceEmpty")}</p>
                            </div>
                          )}
                        </section>
                      ) : null}
                    </article>
                  );
                })}
              </div>
              <PaginationBar
                currentPage={pagedActivities.page}
                totalPages={pagedActivities.totalPages}
                prevLabel={tPagination("prev")}
                nextLabel={tPagination("next")}
                pageLabel={tPagination("status", { page: pagedActivities.page, total: pagedActivities.totalPages })}
                onPageChange={setActivityPage}
              />
              </>
            ) : (
              <div className={styles.emptyPanel}>
                <p>{t("list.empty")}</p>
              </div>
            )}
          </article>
        </section>
      </section>
    </PortalShell>
  );

  async function loadData() {
    setLoading(true);
    try {
      const [clubsResponse, activitiesResponse] = await Promise.all([
        fetchManagerClubsRequest(),
        fetchManagerActivitiesRequest()
      ]);

      if (!clubsResponse || !activitiesResponse) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }

      if (!(await portal.handleAuthStatus(clubsResponse.status))) {
        return;
      }
      if (!(await portal.handleAuthStatus(activitiesResponse.status))) {
        return;
      }

      const clubsResult = (await clubsResponse.json().catch(() => null)) as ClubsResponse | null;
      const activitiesResult = (await activitiesResponse.json().catch(() => null)) as ActivitiesResponse | null;

      const nextActivities = activitiesResponse.ok && activitiesResult?.success ? activitiesResult.data || [] : [];
      setClubs(clubsResponse.ok && clubsResult?.success ? clubsResult.data || [] : []);
      setActivities(nextActivities);
      setOpenRosterActivityId(null);
      setActivityRegistrations({});
      setOpenAttendanceActivityId(null);
      setAttendanceDetails({});
      await loadAttendanceSessions(nextActivities);
    } finally {
      setLoading(false);
    }
  }

  // i18n-allow 内部注释，不面向用户
  // Attendance sessions always hang off an activity, so the list is fetched per club.
  async function loadAttendanceSessions(list: ManagerActivityItem[]) {
    const clubIds = Array.from(
      new Set(list.filter((item) => item.activityType === "ATTENDANCE").map((item) => item.clubId))
    );
    if (!clubIds.length) {
      setAttendanceSessions({});
      return;
    }

    const entries = await Promise.all(
      clubIds.map(async (clubId) => {
        const response = await fetchManagerAttendanceSessionsRequest(clubId);
        if (!response || !(await portal.handleAuthStatus(response.status))) {
          return [clubId, [] as ManagerAttendanceSessionSummary[]] as const;
        }
        const result = (await response.json().catch(() => null)) as AttendanceSessionsResponse | null;
        return [clubId, response.ok && result?.success ? result.data || [] : []] as const;
      })
    );
    setAttendanceSessions(Object.fromEntries(entries));
  }

  function resolveAttendanceSession(activity: ManagerActivityItem) {
    const sessions = attendanceSessions[activity.clubId] || [];
    const matched = sessions.filter((session) => session.activityId === activity.id);
    return matched.find((session) => session.status === "OPEN") || matched[0] || null;
  }

  async function handleAttendanceToggle(
    activity: ManagerActivityItem,
    session: ManagerAttendanceSessionSummary
  ) {
    if (openAttendanceActivityId === activity.id) {
      setOpenAttendanceActivityId(null);
      return;
    }

    setOpenAttendanceActivityId(activity.id);
    if (
      Object.prototype.hasOwnProperty.call(attendanceDetails, session.sessionId) ||
      attendanceLoadingActivityId === activity.id
    ) {
      return;
    }

    setAttendanceLoadingActivityId(activity.id);
    try {
      const response = await fetchManagerAttendanceSessionDetailRequest(activity.clubId, session.sessionId);
      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }
      if (!(await portal.handleAuthStatus(response.status))) {
        setOpenAttendanceActivityId(null);
        return;
      }

      const result = (await response.json().catch(() => null)) as AttendanceSessionDetailResponse | null;
      if (!response.ok || result?.success !== true || !result.data) {
        notify.error(result?.message || t("list.actions.loadAttendanceFailed"));
        setOpenAttendanceActivityId(null);
        return;
      }

      setAttendanceDetails((prev) => ({ ...prev, [session.sessionId]: result.data as ManagerAttendanceSessionDetail }));
    } finally {
      setAttendanceLoadingActivityId(null);
    }
  }

  async function copyAttendanceLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      notify.success(t("list.actions.attendanceLinkCopied"));
    } catch {
      notify.error(t("list.actions.attendanceLinkCopyFailed"));
    }
  }

  async function handleEndAttendance(
    activity: ManagerActivityItem,
    session: ManagerAttendanceSessionSummary
  ) {
    if (attendanceEndingActivityId !== null) {
      return;
    }

    const accepted = await confirm.confirm({
      title: t("list.actions.confirmEndAttendanceTitle"),
      message: t("list.actions.confirmEndAttendance", { title: session.title }),
      confirmText: t("list.actions.endAttendance"),
      cancelText: t("common.cancel"),
      tone: "danger"
    });
    if (!accepted) {
      return;
    }

    setAttendanceEndingActivityId(activity.id);
    try {
      const response = await endManagerAttendanceSessionRequest(activity.clubId, session.sessionId);
      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }
      if (!(await portal.handleAuthStatus(response.status))) {
        return;
      }

      const result = (await response.json().catch(() => null)) as AttendanceSessionDetailResponse | null;
      if (!response.ok || result?.success !== true || !result.data) {
        notify.error(result?.message || t("list.actions.endAttendanceFailed"));
        return;
      }

      setAttendanceDetails((prev) => ({ ...prev, [session.sessionId]: result.data as ManagerAttendanceSessionDetail }));
      notify.success(t("list.actions.attendanceEnded"));
      await loadAttendanceSessions(activities);
    } finally {
      setAttendanceEndingActivityId(null);
    }
  }

  function fillFormForEdit(activity: ManagerActivityItem) {
    setEditingActivityId(activity.id);
    setForm({
      clubId: String(activity.clubId),
      title: activity.title,
      description: activity.description || "",
      location: activity.location || "",
      startTime: toLocalDateTimeInput(activity.startTime),
      endTime: toLocalDateTimeInput(activity.endTime),
      capacity: String(activity.capacity || 1),
      activityType: activity.activityType === "ATTENDANCE" ? "ATTENDANCE" : "NORMAL",
      registrationApprovalRequired: Boolean(activity.registrationApprovalRequired),
      attendanceScoreRuleId: activity.attendanceScoreRuleId ? String(activity.attendanceScoreRuleId) : "",
      completionScoreRuleId: activity.completionScoreRuleId ? String(activity.completionScoreRuleId) : "",
      attendanceScope:
        activity.attendanceScope === "CLUB_OPEN" || activity.attendanceScope === "PUBLIC"
          ? activity.attendanceScope
          : "SELF",
      recurringType:
        activity.recurringType === "WEEKLY" || activity.recurringType === "MONTHLY"
          ? activity.recurringType
          : "NONE",
      recurringDays: Array.isArray(activity.recurringDays) ? [...activity.recurringDays] : []
    });
  }

  async function handleSubmit() {
    if (submitting) {
      return;
    }

    if (form.activityType === "ATTENDANCE" && !form.attendanceScoreRuleId) {
      notify.warning(t("form.invalidScoreRule"));
      return;
    }

    if (form.activityType === "ATTENDANCE" && form.recurringType !== "NONE" && form.recurringDays.length === 0) {
      notify.warning(t("form.invalidRecurringDays"));
      return;
    }

    const payload = buildPayload(form);
    if (!payload) {
      notify.warning(t("form.invalid"));
      return;
    }

    setSubmitting(true);
    try {
      const response = editingActivityId
        ? await updateManagerActivityRequest(editingActivityId, payload)
        : await createManagerActivityRequest(payload);

      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }

      if (!(await portal.handleAuthStatus(response.status))) {
        return;
      }

      const result = (await response.json().catch(() => null)) as ActivityMutationResponse | null;
      if (!response.ok || result?.success !== true || !result.data) {
        notify.error(result?.message || t("form.submitFailed"));
        return;
      }

      notify.success(editingActivityId ? t("form.saved") : t("form.created"));
      setEditingActivityId(null);
      setForm(EMPTY_FORM);
      void loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusAction(activityId: number, action: "publish" | "close") {
    if (actionActivityId) {
      return;
    }

    setActionActivityId(activityId);
    try {
      const response =
        action === "publish"
          ? await publishManagerActivityRequest(activityId)
          : await closeManagerActivityRequest(activityId);

      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }

      if (!(await portal.handleAuthStatus(response.status))) {
        return;
      }

      const result = (await response.json().catch(() => null)) as ActivityMutationResponse | null;
      if (!response.ok || result?.success !== true) {
        notify.error(result?.message || t("list.actions.failed"));
        return;
      }

      notify.success(action === "publish" ? t("list.actions.published") : t("list.actions.closed"));
      void loadData();
    } finally {
      setActionActivityId(null);
    }
  }

  async function handleRosterToggle(activityId: number) {
    if (openRosterActivityId === activityId) {
      setOpenRosterActivityId(null);
      return;
    }

    setOpenRosterActivityId(activityId);
    if (Object.prototype.hasOwnProperty.call(activityRegistrations, activityId) || rosterLoadingActivityId === activityId) {
      return;
    }

    setRosterLoadingActivityId(activityId);
    try {
      const response = await fetchActivityRegistrationsRequest(activityId);
      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }

      if (!(await portal.handleAuthStatus(response.status))) {
        setOpenRosterActivityId(null);
        return;
      }

      const result = (await response.json().catch(() => null)) as ActivityRegistrationsResponse | null;
      if (!response.ok || result?.success !== true) {
        notify.error(result?.message || t("list.actions.loadRosterFailed"));
        setOpenRosterActivityId(null);
        return;
      }

      setActivityRegistrations((prev) => ({
        ...prev,
        [activityId]: result.data || []
      }));
    } finally {
      setRosterLoadingActivityId(null);
    }
  }

  function resolveCompletionScoreRuleName(ruleId: number) {
    return scoreRules.find((rule) => rule.id === ruleId)?.name || "";
  }

  function formatRecurringDays(recurringType: "NONE" | "WEEKLY" | "MONTHLY", days: number[]) {
    if (!days || days.length === 0) {
      return "";
    }
    if (recurringType === "WEEKLY") {
      return days.map((day) => t(`form.fields.weekdays.${day}`)).join("、");
    }
    return days.map((day) => String(day)).join("、");
  }

  async function handleReviewRegistration(activityId: number, registrationId: number, approved: boolean) {
    if (reviewingRegistrationId !== null) {
      return;
    }

    setReviewingRegistrationId(registrationId);
    try {
      const response = await reviewActivityRegistrationRequest(activityId, registrationId, approved);
      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }

      if (!(await portal.handleAuthStatus(response.status))) {
        return;
      }

      const result = (await response.json().catch(() => null)) as ActivityMutationResponse | null;
      if (!response.ok || result?.success !== true) {
        notify.error(result?.message || t("list.actions.reviewFailed"));
        return;
      }

      notify.success(approved ? t("list.actions.approved") : t("list.actions.rejected"));

      const rosterResponse = await fetchActivityRegistrationsRequest(activityId);
      if (rosterResponse?.ok) {
        const rosterResult = (await rosterResponse.json().catch(() => null)) as ActivityRegistrationsResponse | null;
        if (rosterResult?.success === true) {
          setActivityRegistrations((prev) => ({
            ...prev,
            [activityId]: rosterResult.data || []
          }));
        }
      }

      const activitiesResponse = await fetchManagerActivitiesRequest();
      if (activitiesResponse?.ok) {
        const activitiesResult = (await activitiesResponse.json().catch(() => null)) as ActivitiesResponse | null;
        if (activitiesResult?.success === true) {
          setActivities(activitiesResult.data || []);
        }
      }
    } finally {
      setReviewingRegistrationId(null);
    }
  }
}

function buildPayload(form: ActivityFormState): ManagerActivityMutationPayload | null {
  const clubId = Number(form.clubId);
  const capacity = Number(form.capacity);
  const startTime = toIsoString(form.startTime);
  const endTime = toIsoString(form.endTime);

  if (!clubId || !form.title.trim() || !startTime || !endTime || !Number.isFinite(capacity) || capacity < 1) {
    return null;
  }

  return {
    clubId,
    title: form.title.trim(),
    description: form.description.trim(),
    location: form.location.trim(),
    startTime,
    endTime,
    capacity,
    activityType: form.activityType,
    registrationApprovalRequired: form.activityType === "NORMAL" && form.registrationApprovalRequired,
    attendanceScoreRuleId:
      form.activityType === "ATTENDANCE" && form.attendanceScoreRuleId
        ? Number(form.attendanceScoreRuleId)
        : null,
    completionScoreRuleId:
      form.activityType === "NORMAL" && form.completionScoreRuleId
        ? Number(form.completionScoreRuleId)
        : null,
    attendanceScope: form.activityType === "ATTENDANCE" ? form.attendanceScope : "SELF",
    recurringType: form.activityType === "ATTENDANCE" ? form.recurringType : "NONE",
    recurringDays: form.activityType === "ATTENDANCE" && form.recurringType !== "NONE" ? form.recurringDays : []
  };
}

function toIsoString(value: string) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString();
}

function toLocalDateTimeInput(value: string | null) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

function formatDateTimeRange(start: string | null, end: string | null, fallback: string) {
  const startText = formatDateTime(start, fallback);
  const endText = formatDateTime(end, fallback);
  return `${startText} - ${endText}`;
}

function formatDateTime(value: string | null, fallback: string) {
  if (!value) {
    return fallback;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return fallback;
  }

  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function formatGradeLabel(grade: string, fallback: string, t: (key: string) => string) {
  if (grade === "HIGH_1") {
    return t("common.gradeLabels.HIGH_1");
  }
  if (grade === "HIGH_2") {
    return t("common.gradeLabels.HIGH_2");
  }
  if (grade === "HIGH_3") {
    return t("common.gradeLabels.HIGH_3");
  }
  return fallback;
}
