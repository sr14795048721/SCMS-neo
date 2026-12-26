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
import {
  cancelActivityRegistrationRequest,
  createStudentActivityRequest,
  fetchMyRegistrationIdsRequest,
  fetchStudentActivitiesRequest,
  fetchStudentDiscoverClubsRequest,
  registerActivityRequest,
  updateStudentActivityRequest,
  sortActivitiesByStartTime
} from "../../lib/student/client";
import { formatStudentClassName } from "../../lib/student/fieldConstraints";
import {
  createManagerAttendanceSessionRequest,
  endManagerAttendanceSessionRequest,
  fetchManagerAttendanceSessionDetailRequest,
  fetchManagerAttendanceSessionsRequest
} from "../../lib/manager/attendanceClient";
import {
  ManagerAttendanceSessionDetail,
  ManagerAttendanceSessionSummary
} from "../../lib/manager/attendanceTypes";
import { useStudentPortalState } from "../../lib/student/useStudentPortalState";
import { StudentActivityItem, StudentActivityMutationPayload, StudentDiscoverClubsState } from "../../lib/student/types";
import { CadreScoreRule, fetchCadreSelectableScoreRulesRequest } from "../../lib/student/cadreManagementClient";
import { paginateItems } from "../../lib/pagination";
import shellStyles from "../../styles/teacherShell.module.css";
import styles from "../../styles/studentFeaturePages.module.css";

type ActivitiesResponse = {
  success?: boolean;
  activities?: StudentActivityItem[];
  message?: string;
};

type RegistrationIdsResponse = {
  success?: boolean;
  activityIds?: number[];
  registrations?: MyRegistrationItem[];
  message?: string;
};

type MyRegistrationItem = {
  activityId: number;
  status: string;
};

type DiscoverResponse = {
  success?: boolean;
  data?: StudentDiscoverClubsState;
  message?: string;
};

type ActivityRegistrationsResponse = {
  success?: boolean;
  data?: ActivityRegistrationItem[];
  message?: string;
};

type ActivityMutationResponse = {
  success?: boolean;
  data?: StudentActivityItem;
  message?: string;
};

type AttendanceSessionsResponse = {
  success?: boolean;
  data?: ManagerAttendanceSessionSummary[];
  message?: string;
};

type AttendanceDetailResponse = {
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
  attendanceScoreRuleId: string;
  registrationApprovalRequired: boolean;
};

const EMPTY_DISCOVER_STATE: StudentDiscoverClubsState = {
  joinedClub: null,
  pendingRequest: null,
  clubs: []
};

const EMPTY_ACTIVITY_FORM: ActivityFormState = {
  clubId: "",
  title: "",
  description: "",
  location: "",
  startTime: "",
  endTime: "",
  capacity: "30",
  activityType: "NORMAL",
  attendanceScoreRuleId: "",
  registrationApprovalRequired: false
};

export function StudentActivitiesPage() {
  const t = useT("studentActivities");
  const tPagination = useT("pagination");
  const notify = useNotify();
  const router = useRouter();
  const portal = useStudentPortalState(t("common.defaultName"));
  const [activities, setActivities] = useState<StudentActivityItem[]>([]);
  const [registeredIds, setRegisteredIds] = useState<number[]>([]);
  const [pendingRegistrationIds, setPendingRegistrationIds] = useState<number[]>([]);
  const [discoverState, setDiscoverState] = useState<StudentDiscoverClubsState>(EMPTY_DISCOVER_STATE);
  const [activityPage, setActivityPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pendingActivityId, setPendingActivityId] = useState<number | null>(null);
  const [editingActivityId, setEditingActivityId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [activityForm, setActivityForm] = useState<ActivityFormState>(EMPTY_ACTIVITY_FORM);
  const [savingActivity, setSavingActivity] = useState(false);
  const [openRosterActivityId, setOpenRosterActivityId] = useState<number | null>(null);
  const [rosterLoadingActivityId, setRosterLoadingActivityId] = useState<number | null>(null);
  const [reviewingRegistrationId, setReviewingRegistrationId] = useState<number | null>(null);
  const [activityRegistrations, setActivityRegistrations] = useState<Record<number, ActivityRegistrationItem[]>>({});
  const [attendanceSessions, setAttendanceSessions] = useState<Record<number, ManagerAttendanceSessionSummary[]>>({});
  const [attendanceDetails, setAttendanceDetails] = useState<Record<number, ManagerAttendanceSessionDetail>>({});
  const [openAttendanceActivityId, setOpenAttendanceActivityId] = useState<number | null>(null);
  const [attendanceLoadingActivityId, setAttendanceLoadingActivityId] = useState<number | null>(null);
  const [attendanceActionSessionId, setAttendanceActionSessionId] = useState<number | null>(null);
  const [shareOrigin, setShareOrigin] = useState("");
  const [scoreRules, setScoreRules] = useState<CadreScoreRule[]>([]);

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

  const registeredCount = useMemo(
    () => activities.filter((item) => registeredIds.includes(item.id)).length,
    [activities, registeredIds]
  );
  const pagedActivities = useMemo(() => paginateItems(activities, activityPage, 6), [activities, activityPage]);
  const canManageActivities = Boolean(discoverState.joinedClub?.dutyPermissions.includes("ACTIVITY_MANAGEMENT"));
  const canManageAttendance =
    canManageActivities ||
    Boolean(discoverState.joinedClub?.dutyPermissions.includes("ATTENDANCE_MANAGEMENT"));

  const joinedClubId = discoverState.joinedClub?.clubId;
  useEffect(() => {
    if (!portal.authorized || !canManageActivities || !joinedClubId) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const result = await fetchCadreSelectableScoreRulesRequest(joinedClubId);
      if (cancelled || !result?.ok) {
        return;
      }
      setScoreRules(result.data || []);
    })();
    return () => {
      cancelled = true;
    };
  }, [portal.authorized, canManageActivities, joinedClubId]);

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
      profileLoading={!portal.studentInfo}
      onProfileClick={() => router.push("/student/profile")}
      logoutLabel={t("common.logout")}
      logoutPendingLabel={t("common.loggingOut")}
      logoutSubmitting={portal.logoutSubmitting}
      onLogout={portal.handleLogout}
    >
      <section className={styles.stack}>
        <div className={styles.topBar}>
          <button type="button" className={styles.backButton} onClick={() => router.push("/student", { scroll: true })}>
            <i className="fas fa-arrow-left" />
            {t("common.back")}
          </button>
        </div>

        <section className={styles.overviewGrid}>
          <article className={styles.overviewCard}>
            <span>{t("summary.totalLabel")}</span>
            <strong>{activities.length}</strong>
            <p>{t("summary.totalHint")}</p>
          </article>
          <article className={styles.overviewCard}>
            <span>{t("summary.registeredLabel")}</span>
            <strong>{registeredCount}</strong>
            <p>{t("summary.registeredHint")}</p>
          </article>
        </section>

        {canManageActivities ? (
          <article className={styles.panel}>
            <div className={styles.panelHead}>
              <div>
                <h2 className={styles.panelTitle}>
                  <i className="fas fa-pen-ruler" />
                  {editingActivityId
                    ? t("manage.titleEditing")
                    : editorOpen
                      ? t("manage.titleCreating")
                      : t("manage.titleIdle")}
                </h2>
                <p className={styles.panelDescription}>
                  {editingActivityId
                    ? t("manage.descriptionEditing")
                    : editorOpen
                      ? t("manage.descriptionCreating")
                      : t("manage.descriptionIdle")}
                </p>
              </div>
              {!editingActivityId && !editorOpen ? (
                <button type="button" className={styles.primaryButton} onClick={openActivityCreator}>
                  <i className="fas fa-plus" />
                  {t("manage.createAction")}
                </button>
              ) : null}
            </div>

            {editingActivityId || editorOpen ? (
              <>
                <div className={styles.manageGrid}>
                  <label className={styles.field}>
                    <span>{t("manage.fields.title")}</span>
                    <input
                      value={activityForm.title}
                      onChange={(event) => setActivityForm((prev) => ({ ...prev, title: event.target.value }))}
                    />
                  </label>
                  <label className={styles.field}>
                    <span>{t("manage.fields.location")}</span>
                    <input
                      value={activityForm.location}
                      onChange={(event) => setActivityForm((prev) => ({ ...prev, location: event.target.value }))}
                    />
                  </label>
                  <label className={styles.field}>
                    <span>{t("manage.fields.startTime")}</span>
                    <input
                      type="datetime-local"
                      value={activityForm.startTime}
                      onChange={(event) => setActivityForm((prev) => ({ ...prev, startTime: event.target.value }))}
                    />
                  </label>
                  <label className={styles.field}>
                    <span>{t("manage.fields.endTime")}</span>
                    <input
                      type="datetime-local"
                      value={activityForm.endTime}
                      onChange={(event) => setActivityForm((prev) => ({ ...prev, endTime: event.target.value }))}
                    />
                  </label>
                  <label className={styles.field}>
                    <span>{t("manage.fields.capacity")}</span>
                    <input
                      type="number"
                      min={1}
                      value={activityForm.capacity}
                      onChange={(event) => setActivityForm((prev) => ({ ...prev, capacity: event.target.value }))}
                    />
                  </label>
                  <label className={styles.field}>
                    <span>{t("manage.fields.activityType")}</span>
                    <select
                      value={activityForm.activityType}
                      onChange={(event) =>
                        setActivityForm((prev) => ({
                          ...prev,
                          activityType: event.target.value === "ATTENDANCE" ? "ATTENDANCE" : "NORMAL"
                        }))
                      }
                    >
                      <option value="NORMAL">{t("manage.fields.typeNormal")}</option>
                      <option value="ATTENDANCE">{t("manage.fields.typeAttendance")}</option>
                    </select>
                  </label>
                  {activityForm.activityType === "ATTENDANCE" ? (
                    <label className={styles.field}>
                      <span>{t("manage.fields.attendanceScoreRule")}</span>
                      <select
                        value={activityForm.attendanceScoreRuleId}
                        onChange={(event) =>
                          setActivityForm((prev) => ({ ...prev, attendanceScoreRuleId: event.target.value }))
                        }
                      >
                        <option value="">{t("manage.fields.attendanceScoreRulePlaceholder")}</option>
                        {scoreRules.map((rule) => (
                          <option key={rule.id} value={String(rule.id)}>
                            {rule.name}（+{rule.scoreDelta}）
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className={styles.field}>
                      <span>{t("manage.fields.registrationApproval")}</span>
                      <select
                        value={activityForm.registrationApprovalRequired ? "yes" : "no"}
                        onChange={(event) =>
                          setActivityForm((prev) => ({
                            ...prev,
                            registrationApprovalRequired: event.target.value === "yes"
                          }))
                        }
                      >
                        <option value="no">{t("manage.fields.registrationApprovalOff")}</option>
                        <option value="yes">{t("manage.fields.registrationApprovalOn")}</option>
                      </select>
                    </label>
                  )}
                  <label className={`${styles.field} ${styles.fieldWide}`}>
                    <span>{t("manage.fields.description")}</span>
                    <textarea
                      value={activityForm.description}
                      onChange={(event) => setActivityForm((prev) => ({ ...prev, description: event.target.value }))}
                    />
                  </label>
                </div>
                <div className={styles.actionRow}>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={savingActivity}
                    onClick={() => {
                      void handleActivitySave();
                    }}
                  >
                    <i className="fas fa-floppy-disk" />
                    {savingActivity
                      ? t("manage.actions.saving")
                      : editingActivityId
                        ? t("manage.actions.save")
                        : t("manage.actions.create")}
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={resetActivityEditor}
                    disabled={savingActivity}
                  >
                    <i className="fas fa-xmark" />
                    {t("manage.actions.cancel")}
                  </button>
                </div>
              </>
            ) : (
              <div className={styles.emptyPanel}>
                <p>{t("manage.empty")}</p>
                <div className={styles.actionRow}>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    onClick={openActivityCreator}
                  >
                    <i className="fas fa-plus" />
                    {t("manage.actions.openCreator")}
                  </button>
                </div>
              </div>
            )}
          </article>
        ) : null}

        <article className={styles.panel}>
          <div className={styles.panelHead}>
            <div>
              <h2 className={styles.panelTitle}>
                <i className="fas fa-calendar-check" />
                {t("list.title")}
              </h2>
              <p className={styles.panelDescription}>{t("list.description")}</p>
            </div>
            <div className={styles.panelActions}>
              <button type="button" className={styles.secondaryButton} onClick={() => void loadData()} disabled={loading}>
                <i className="fas fa-rotate-right" />
                {loading ? t("common.loading") : t("list.refresh")}
              </button>
            </div>
          </div>

          {loading ? (
            <div className={styles.emptyPanel}>
              <p>{t("common.loading")}</p>
            </div>
          ) : activities.length ? (
            <>
            <div className={styles.cards}>
              {pagedActivities.items.map((activity) => {
                const registered = registeredIds.includes(activity.id);
                const pendingApproval = pendingRegistrationIds.includes(activity.id);
                const joined = registered || pendingApproval;
                const actionDisabled = pendingActivityId === activity.id;
                const rosterOpen = openRosterActivityId === activity.id;
                const registrations = activityRegistrations[activity.id] || [];

                return (
                  <article key={activity.id} className={styles.activityCard}>
                    <div className={styles.head}>
                      <div>
                        <h3 className={styles.title}>{activity.title || t("list.untitled")}</h3>
                        <p className={styles.clubName}>{activity.location || t("list.locationFallback")}</p>
                        {activity.activityType === "ATTENDANCE" ? (
                          <span className={styles.attendanceBadge}>
                            <i className="fas fa-clipboard-check" />
                            {t("list.attendanceBadge")}
                          </span>
                        ) : null}
                        {activity.activityType === "ATTENDANCE" && activity.recurringType !== "NONE" ? (
                          <span className={styles.recurringBadge}>
                            <i className="fas fa-repeat" />
                            {activity.recurringType === "WEEKLY"
                              ? t("list.recurringWeekly", { days: formatRecurringDays(activity.recurringType, activity.recurringDays) })
                              : t("list.recurringMonthly", { days: formatRecurringDays(activity.recurringType, activity.recurringDays) })}
                          </span>
                        ) : null}
                        {activity.activityType !== "ATTENDANCE" && activity.registrationApprovalRequired ? (
                          <span className={styles.approvalBadge}>
                            <i className="fas fa-user-check" />
                            {t("list.approvalBadge")}
                          </span>
                        ) : null}
                      </div>
                      <span className={`${styles.statusBadge} ${registered ? styles.statusActive : styles.statusPending}`}>
                        {registered
                          ? t("list.status.registered")
                          : pendingApproval
                            ? t("list.status.pendingApproval")
                            : t("list.status.open")}
                      </span>
                    </div>
                    <p className={styles.description}>{activity.description || t("list.descriptionFallback")}</p>
                    <dl className={styles.metaGrid}>
                      <div className={styles.metaBox}>
                        <dt>{t("list.meta.time")}</dt>
                        <dd>{formatDateTimeRange(activity.startTime, activity.endTime, t("list.timeFallback"))}</dd>
                      </div>
                      <div className={styles.metaBox}>
                        <dt>{t("list.meta.capacity")}</dt>
                        <dd>{activity.capacity > 0 ? activity.capacity : t("list.capacityFallback")}</dd>
                      </div>
                    </dl>
                    <div className={styles.actionRow}>
                      {activity.openAttendanceShareToken ? (
                        <button
                          type="button"
                          className={styles.primaryButton}
                          onClick={() => {
                            router.push(`/attendance/sign/${activity.openAttendanceShareToken}`);
                          }}
                        >
                          <i className="fas fa-clipboard-check" />
                          {t("list.checkInAction")}
                        </button>
                      ) : null}
                      {canManageActivities ? (
                        <button
                          type="button"
                          className={styles.secondaryButton}
                          onClick={() => {
                            fillActivityEditor(activity);
                          }}
                        >
                          <i className="fas fa-pen" />
                          {t("list.editAction")}
                        </button>
                      ) : null}
                      {activity.activityType !== "ATTENDANCE" ? (
                        <button
                          type="button"
                          className={joined ? styles.secondaryButton : styles.primaryButton}
                          onClick={() => {
                            void handleActivityAction(activity.id, joined);
                          }}
                          disabled={actionDisabled}
                        >
                          <i className={joined ? "fas fa-ban" : "fas fa-pen-to-square"} />
                          {pendingActivityId === activity.id
                            ? t("list.submitting")
                            : joined
                              ? pendingApproval
                                ? t("list.withdrawAction")
                                : t("list.cancelAction")
                              : t("list.registerAction")}
                        </button>
                      ) : null}
                      {canManageAttendance && activity.activityType === "ATTENDANCE" ? (
                        <button
                          type="button"
                          className={styles.secondaryButton}
                          onClick={() => {
                            void handleAttendanceToggle(activity);
                          }}
                          disabled={attendanceLoadingActivityId === activity.id}
                        >
                          <i className="fas fa-clipboard-list" />
                          {attendanceLoadingActivityId === activity.id
                            ? t("list.attendance.loading")
                            : openAttendanceActivityId === activity.id
                              ? t("list.attendance.hide")
                              : t("list.attendance.manage")}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={styles.secondaryButton}
                        onClick={() => {
                          void handleRosterToggle(activity.id);
                        }}
                        disabled={rosterLoadingActivityId === activity.id}
                      >
                        <i className="fas fa-users" />
                        {rosterLoadingActivityId === activity.id
                          ? t("list.registrationsLoading")
                          : rosterOpen
                            ? t("list.hideRosterAction")
                            : t("list.viewRosterAction")}
                      </button>
                    </div>
                    {rosterOpen ? (
                      <section className={styles.registrationPanel}>
                        <div className={styles.registrationPanelHead}>
                          <strong>{t("list.registrationsTitle")}</strong>
                          <span>{t("list.registrationsCount", { count: registrations.length })}</span>
                        </div>
                        {rosterLoadingActivityId === activity.id ? (
                          <div className={styles.registrationEmpty}>
                            <p>{t("list.registrationsLoading")}</p>
                          </div>
                        ) : registrations.length ? (
                          <div className={styles.tableWrap}>
                            <table className={styles.dataTable}>
                              <thead>
                                <tr>
                                  <th>{t("table.registration.displayName")}</th>
                                  <th>{t("table.registration.grade")}</th>
                                  <th>{t("table.registration.className")}</th>
                                  <th>{t("table.registration.registeredAt")}</th>
                                  {canManageActivities ? (
                                    <th>{t("table.registration.status")}</th>
                                  ) : null}
                                  {canManageActivities ? (
                                    <th>{t("table.registration.actions")}</th>
                                  ) : null}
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
                                    {canManageActivities ? (
                                      <td>
                                        {registration.status === "PENDING" ? (
                                          <span className={`${styles.statusBadge} ${styles.statusPending}`}>
                                            {t("list.registrationStatus.pending")}
                                          </span>
                                        ) : (
                                          <span className={`${styles.statusBadge} ${styles.statusActive}`}>
                                            {t("list.registrationStatus.registered")}
                                          </span>
                                        )}
                                      </td>
                                    ) : null}
                                    {canManageActivities ? (
                                      <td>
                                        {registration.status === "PENDING" ? (
                                          <div className={styles.reviewActions}>
                                            <button
                                              type="button"
                                              className={styles.reviewApproveButton}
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
                                                ? t("list.registrationReview.reviewing")
                                                : t("list.registrationReview.approve")}
                                            </button>
                                            <button
                                              type="button"
                                              className={styles.reviewRejectButton}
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
                                                ? t("list.registrationReview.reviewing")
                                                : t("list.registrationReview.reject")}
                                            </button>
                                          </div>
                                        ) : (
                                          <span className={styles.emptyValue}>{t("common.emptyValue")}</span>
                                        )}
                                      </td>
                                    ) : null}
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
                    {openAttendanceActivityId === activity.id && canManageAttendance ? (
                      <section className={styles.registrationPanel}>
                        <div className={styles.registrationPanelHead}>
                          <strong>{t("list.attendance.title")}</strong>
                          <span>{t("list.attendance.sessionCount", { count: (attendanceSessions[activity.id] || []).length })}</span>
                        </div>
                        {attendanceLoadingActivityId === activity.id ? (
                          <div className={styles.registrationEmpty}>
                            <p>{t("list.attendance.loading")}</p>
                          </div>
                        ) : (attendanceSessions[activity.id] || []).length ? (
                          (attendanceSessions[activity.id] || []).map((session) => (
                            <div key={session.sessionId} className={styles.attendanceSessionCard}>
                              <div className={styles.attendanceSessionHead}>
                                <strong>{session.title || activity.title}</strong>
                                <span
                                  className={`${styles.statusBadge} ${session.status === "OPEN" ? styles.statusActive : styles.statusPending}`}
                                >
                                  {session.status === "OPEN"
                                    ? t("list.attendance.statusOpen")
                                    : t("list.attendance.statusEnded")}
                                </span>
                              </div>
                              <p className={styles.attendanceSessionMeta}>
                                {t("list.attendance.checkedSummary", {
                                  checked: session.checkedInCount,
                                  total: session.totalMembers
                                })}
                                {session.endsAt
                                  ? ` · ${t("list.attendance.endsAt", { time: formatDateTime(session.endsAt, t("common.emptyValue")) })}`
                                  : ""}
                              </p>
                              <div className={styles.reviewActions}>
                                {session.status === "OPEN" && session.shareToken ? (
                                  <button
                                    type="button"
                                    className={styles.reviewApproveButton}
                                    onClick={() => {
                                      void copyAttendanceLink(session.shareToken);
                                    }}
                                  >
                                    <i className="fas fa-link" />
                                    {t("list.attendance.copyLink")}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className={styles.reviewApproveButton}
                                  onClick={() => {
                                    void loadAttendanceDetail(session.sessionId);
                                  }}
                                >
                                  <i className="fas fa-users" />
                                  {t("list.attendance.viewMembers")}
                                </button>
                                {session.status === "OPEN" ? (
                                  <button
                                    type="button"
                                    className={styles.reviewRejectButton}
                                    disabled={attendanceActionSessionId !== null}
                                    onClick={() => {
                                      void handleEndAttendance(activity.id, session.sessionId);
                                    }}
                                  >
                                    {attendanceActionSessionId === session.sessionId
                                      ? t("list.attendance.ending")
                                      : t("list.attendance.end")}
                                  </button>
                                ) : null}
                              </div>
                              {attendanceDetails[session.sessionId] ? (
                                <div className={styles.tableWrap}>
                                  <table className={styles.dataTable}>
                                    <thead>
                                      <tr>
                                        <th>{t("table.registration.displayName")}</th>
                                        <th>{t("table.registration.className")}</th>
                                        <th>{t("table.attendance.checkInAt")}</th>
                                        <th>{t("table.attendance.status")}</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {attendanceDetails[session.sessionId].members.map((member) => (
                                        <tr key={member.studentUserId}>
                                          <td>{member.displayName || t("common.emptyValue")}</td>
                                          <td>
                                            {member.className
                                              ? formatStudentClassName(member.className)
                                              : t("common.emptyValue")}
                                          </td>
                                          <td>
                                            {formatDateTime(member.checkInAt, t("common.emptyValue"))}
                                          </td>
                                          <td>
                                            {member.checkInAt
                                              ? t("list.attendance.memberCheckedIn")
                                              : t("list.attendance.memberNotCheckedIn")}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              ) : null}
                            </div>
                          ))
                        ) : (
                          <div className={styles.registrationEmpty}>
                            <p>{t("list.attendance.empty")}</p>
                          </div>
                        )}
                        {!(attendanceSessions[activity.id] || []).some((session) => session.status === "OPEN") ? (
                          <div className={styles.reviewActions}>
                            <button
                              type="button"
                              className={styles.primaryButton}
                              disabled={attendanceActionSessionId !== null || !activity.attendanceScoreRuleId}
                              onClick={() => {
                                void handleOpenAttendanceSession(activity);
                              }}
                            >
                              <i className="fas fa-play" />
                              {attendanceActionSessionId === -1
                                ? t("list.attendance.opening")
                                : t("list.attendance.openToday")}
                            </button>
                            {!activity.attendanceScoreRuleId ? (
                              <span className={styles.emptyValue}>{t("list.attendance.noScoreRule")}</span>
                            ) : null}
                          </div>
                        ) : null}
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
              <p>{discoverState.joinedClub ? t("list.empty") : t("list.emptyNoClub")}</p>
            </div>
          )}
        </article>
      </section>
    </PortalShell>
  );

  async function loadData() {
    setLoading(true);
    try {
      const [activitiesResponse, registrationsResponse, discoverResponse] = await Promise.all([
        fetchStudentActivitiesRequest(),
        fetchMyRegistrationIdsRequest(),
        fetchStudentDiscoverClubsRequest()
      ]);

      if (!activitiesResponse || !registrationsResponse || !discoverResponse) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }

      if (!(await portal.handleAuthStatus(activitiesResponse.status))) {
        return;
      }
      if (!(await portal.handleAuthStatus(registrationsResponse.status))) {
        return;
      }
      if (!(await portal.handleAuthStatus(discoverResponse.status))) {
        return;
      }

      const activitiesResult = (await activitiesResponse.json().catch(() => null)) as ActivitiesResponse | null;
      const registrationsResult = (await registrationsResponse.json().catch(() => null)) as RegistrationIdsResponse | null;
      const discoverResult = (await discoverResponse.json().catch(() => null)) as DiscoverResponse | null;

      setActivities(
        activitiesResponse.ok && activitiesResult?.success
          ? sortActivitiesByStartTime(activitiesResult.activities || [])
          : []
      );
      setRegisteredIds(
        registrationsResponse.ok && registrationsResult?.success && Array.isArray(registrationsResult.activityIds)
          ? registrationsResult.activityIds
          : []
      );
      const myRegistrations = registrationsResponse.ok && registrationsResult?.success
        ? registrationsResult.registrations || []
        : [];
      setPendingRegistrationIds(
        myRegistrations
          .filter((item) => item.status === "PENDING" && Number(item.activityId) > 0)
          .map((item) => Number(item.activityId))
      );
      setDiscoverState(
        discoverResponse.ok && discoverResult?.success && discoverResult.data
          ? discoverResult.data
          : EMPTY_DISCOVER_STATE
      );
      setEditingActivityId(null);
      setEditorOpen(false);
      setActivityForm(EMPTY_ACTIVITY_FORM);
      setOpenRosterActivityId(null);
      setActivityRegistrations({});
    } finally {
      setLoading(false);
    }
  }

  async function handleActivityAction(activityId: number, registered: boolean) {
    if (pendingActivityId) {
      return;
    }

    setPendingActivityId(activityId);
    const wasPendingApproval = pendingRegistrationIds.includes(activityId);
    try {
      const response = registered
        ? await cancelActivityRegistrationRequest(activityId)
        : await registerActivityRequest(activityId);

      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }

      if (!(await portal.handleAuthStatus(response.status))) {
        return;
      }

      const result = (await response.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
        data?: { status?: string } | null;
      } | null;
      if (!response.ok || result?.success !== true) {
        notify.error(result?.message || t("messages.activityActionFailed"));
        return;
      }

      if (registered) {
        notify.success(wasPendingApproval ? t("messages.activityWithdrawn") : t("messages.activityCanceled"));
      } else {
        notify.success(
          result?.data?.status === "PENDING"
            ? t("messages.activitySubmitted")
            : t("messages.activityRegistered")
        );
      }
      await loadData();
    } finally {
      setPendingActivityId(null);
    }
  }

  function fillActivityEditor(activity: StudentActivityItem) {
    setEditingActivityId(activity.id);
    setEditorOpen(true);
    setActivityForm({
      clubId: String(activity.clubId),
      title: activity.title,
      description: activity.description || "",
      location: activity.location || "",
      startTime: toLocalDateTimeInput(activity.startTime),
      endTime: toLocalDateTimeInput(activity.endTime),
      capacity: String(activity.capacity || 1),
      activityType: activity.activityType === "ATTENDANCE" ? "ATTENDANCE" : "NORMAL",
      attendanceScoreRuleId: activity.attendanceScoreRuleId ? String(activity.attendanceScoreRuleId) : "",
      registrationApprovalRequired: Boolean(activity.registrationApprovalRequired)
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openActivityCreator() {
    setEditingActivityId(null);
    setEditorOpen(true);
    setActivityForm({
      ...EMPTY_ACTIVITY_FORM,
      clubId: String(discoverState.joinedClub?.clubId || "")
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetActivityEditor() {
    setEditingActivityId(null);
    setEditorOpen(false);
    setActivityForm(EMPTY_ACTIVITY_FORM);
  }

  async function handleActivitySave() {
    if ((!editingActivityId && !editorOpen) || savingActivity) {
      return;
    }

    if (activityForm.activityType === "ATTENDANCE" && !activityForm.attendanceScoreRuleId) {
      notify.warning(t("manage.validation.attendanceRuleRequired"));
      return;
    }

    const payload = buildActivityPayload(activityForm);
    if (!payload) {
      notify.warning(t("manage.validation.invalid"));
      return;
    }

    setSavingActivity(true);
    try {
      const response = editingActivityId
        ? await updateStudentActivityRequest(editingActivityId, payload)
        : await createStudentActivityRequest(payload);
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
        notify.error(result?.message || (editingActivityId ? t("messages.activityUpdateFailed") : t("messages.activityCreateFailed")));
        return;
      }

      notify.success(editingActivityId ? t("messages.activityUpdated") : t("messages.activityCreated"));
      resetActivityEditor();
      await loadData();
    } finally {
      setSavingActivity(false);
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
        notify.error(result?.message || t("messages.activityRosterFailed"));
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

  async function handleAttendanceToggle(activity: StudentActivityItem) {
    if (attendanceLoadingActivityId !== null) {
      return;
    }
    if (openAttendanceActivityId === activity.id) {
      setOpenAttendanceActivityId(null);
      return;
    }
    setOpenAttendanceActivityId(activity.id);
    await loadAttendanceSessions(activity);
  }

  async function loadAttendanceSessions(activity: StudentActivityItem) {
    setAttendanceLoadingActivityId(activity.id);
    try {
      const response = await fetchManagerAttendanceSessionsRequest(activity.clubId);
      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }
      if (!(await portal.handleAuthStatus(response.status))) {
        return;
      }
      const result = (await response.json().catch(() => null)) as AttendanceSessionsResponse | null;
      if (!response.ok || result?.success !== true) {
        notify.error(t("list.attendance.loadFailed"));
        return;
      }
      const sessions = (result.data || []).filter(
        (session) => Number(session.activityId || 0) === activity.id
      );
      setAttendanceSessions((prev) => ({ ...prev, [activity.id]: sessions }));
    } finally {
      setAttendanceLoadingActivityId(null);
    }
  }

  async function loadAttendanceDetail(sessionId: number) {
    if (attendanceDetails[sessionId]) {
      setAttendanceDetails((prev) => {
        const next = { ...prev };
        delete next[sessionId];
        return next;
      });
      return;
    }
    const clubId = Object.values(attendanceDetails).find((detail) => detail.session.sessionId === sessionId)
      ?.session.clubId;
    const activityId = Object.keys(attendanceSessions).find((key) =>
      (attendanceSessions[Number(key)] || []).some((session) => session.sessionId === sessionId)
    );
    const activity = activities.find((item) => item.id === Number(activityId));
    const resolvedClubId = clubId || activity?.clubId;
    if (!resolvedClubId) {
      return;
    }
    const response = await fetchManagerAttendanceSessionDetailRequest(resolvedClubId, sessionId);
    if (!response) {
      notify.warning(t("common.loginRequired"));
      router.replace("/login");
      return;
    }
    if (!(await portal.handleAuthStatus(response.status))) {
      return;
    }
    const result = (await response.json().catch(() => null)) as AttendanceDetailResponse | null;
    if (!response.ok || result?.success !== true || !result.data) {
      notify.error(t("list.attendance.loadFailed"));
      return;
    }
    setAttendanceDetails((prev) => ({ ...prev, [sessionId]: result.data as ManagerAttendanceSessionDetail }));
  }

  async function handleOpenAttendanceSession(activity: StudentActivityItem) {
    if (attendanceActionSessionId !== null || !activity.attendanceScoreRuleId) {
      return;
    }
    setAttendanceActionSessionId(-1);
    try {
      const response = await createManagerAttendanceSessionRequest(activity.clubId, {
        title: activity.title || t("list.untitled"),
        scoreRuleId: activity.attendanceScoreRuleId,
        endsAt: toEndOfDayIso(),
        activityId: activity.id
      });
      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }
      if (!(await portal.handleAuthStatus(response.status))) {
        return;
      }
      const result = (await response.json().catch(() => null)) as AttendanceDetailResponse | null;
      if (!response.ok || result?.success !== true) {
        notify.error(result?.message || t("list.attendance.openFailed"));
        return;
      }
      notify.success(t("list.attendance.opened"));
      setOpenAttendanceActivityId(activity.id);
      await loadAttendanceSessions(activity);
    } finally {
      setAttendanceActionSessionId(null);
    }
  }

  async function handleEndAttendance(activityId: number, sessionId: number) {
    if (attendanceActionSessionId !== null) {
      return;
    }
    const session = (attendanceSessions[activityId] || []).find((item) => item.sessionId === sessionId);
    if (!session) {
      return;
    }
    setAttendanceActionSessionId(sessionId);
    try {
      const response = await endManagerAttendanceSessionRequest(session.clubId, sessionId);
      if (!response) {
        notify.warning(t("common.loginRequired"));
        router.replace("/login");
        return;
      }
      if (!(await portal.handleAuthStatus(response.status))) {
        return;
      }
      const result = (await response.json().catch(() => null)) as AttendanceDetailResponse | null;
      if (!response.ok || result?.success !== true) {
        notify.error(result?.message || t("list.attendance.endFailed"));
        return;
      }
      notify.success(t("list.attendance.ended"));
      setOpenAttendanceActivityId(activityId);
      const activity = activities.find((item) => item.id === activityId);
      if (activity) {
        await loadAttendanceSessions(activity);
      }
    } finally {
      setAttendanceActionSessionId(null);
    }
  }

  async function copyAttendanceLink(shareToken: string) {
    const link = `${shareOrigin}/attendance/sign/${shareToken}`;
    try {
      await navigator.clipboard.writeText(link);
      notify.success(t("list.attendance.linkCopied"));
    } catch {
      notify.error(t("list.attendance.linkCopyFailed"));
    }
  }

  function formatRecurringDays(
    recurringType: "NONE" | "WEEKLY" | "MONTHLY" | undefined,
    days?: number[]
  ) {
    if (!days || days.length === 0) {
      return "";
    }
    if (recurringType === "WEEKLY") {
      return days.map((day) => t(`list.weekdays.${day}`)).join("、");
    }
    return days.map((day) => String(day)).join("、");
  }

  function toEndOfDayIso() {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    return end.toISOString();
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

      const result = (await response.json().catch(() => null)) as { success?: boolean; message?: string } | null;
      if (!response.ok || result?.success !== true) {
        notify.error(result?.message || t("list.registrationReview.failed"));
        return;
      }

      notify.success(
        approved ? t("list.registrationReview.approved") : t("list.registrationReview.rejected")
      );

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

      const activitiesResponse = await fetchStudentActivitiesRequest();
      if (activitiesResponse?.ok) {
        const activitiesResult = (await activitiesResponse.json().catch(() => null)) as ActivitiesResponse | null;
        if (activitiesResult?.success === true) {
          setActivities(sortActivitiesByStartTime(activitiesResult.activities || []));
        }
      }
    } finally {
      setReviewingRegistrationId(null);
    }
  }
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

function buildActivityPayload(form: ActivityFormState): StudentActivityMutationPayload | null {
  const clubId = Number(form.clubId);
  const capacity = Number(form.capacity);
  const startTime = toIsoString(form.startTime);
  const endTime = toIsoString(form.endTime);

  if (!clubId || !form.title.trim() || !startTime || !endTime || !Number.isFinite(capacity) || capacity < 1) {
    return null;
  }

  const attendanceScoreRuleId = Number(form.attendanceScoreRuleId);
  return {
    clubId,
    title: form.title.trim(),
    description: form.description.trim(),
    location: form.location.trim(),
    startTime,
    endTime,
    capacity,
    activityType: form.activityType,
    attendanceScoreRuleId:
      form.activityType === "ATTENDANCE" && Number.isFinite(attendanceScoreRuleId) && attendanceScoreRuleId > 0
        ? attendanceScoreRuleId
        : null,
    registrationApprovalRequired: form.activityType === "NORMAL" ? form.registrationApprovalRequired : false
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
