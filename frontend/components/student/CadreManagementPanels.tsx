"use client";

import { useEffect, useMemo, useState } from "react";
import { useNotify } from "../../lib/notify/useNotify";
import { useConfirm } from "../../lib/notify/useConfirm";
import { useT } from "../../lib/i18n/useT";
import {
  applyCadreScoreBatchRequest,
  createCadreScoreRecordRequest,
  createCadreScoreRuleRequest,
  deleteCadreScoreRecordRequest,
  deleteCadreScoreRuleRequest,
  fetchCadreJoinRequestsRequest,
  fetchCadreScoreRankingsRequest,
  fetchCadreScoreRecordsRequest,
  fetchCadreScoreRulesRequest,
  fetchCadreSelectableScoreRulesRequest,
  ocrCadreScoreBatchRequest,
  reviewCadreJoinRequest,
  updateCadreScoreRuleRequest
} from "../../lib/student/cadreManagementClient";
import {
  CadreJoinRequest,
  CadreScoreBatchOcrResult,
  CadreScoreRanking,
  CadreScoreRecord,
  CadreScoreRule
} from "../../lib/student/cadreManagementClient";
import styles from "../../styles/teacherClubs.module.css";

export type CadreMemberOption = {
  studentUserId: number;
  displayName: string;
  grade: string;
  className: string;
};

type PanelProps = {
  clubId: number;
  members?: CadreMemberOption[];
};

function formatDateTime(value?: string | null) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function memberLabel(member: CadreMemberOption) {
  return [member.displayName, member.className].filter(Boolean).join(" · ") || `#${member.studentUserId}`;
}

export function CadreJoinApprovalPanel({ clubId }: PanelProps) {
  const t = useT("studentClubCadre");
  const notify = useNotify();
  const confirm = useConfirm();
  const [requests, setRequests] = useState<CadreJoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    void load();
  }, [clubId]);

  const pendingRequests = useMemo(() => requests.filter((item) => item.status === "PENDING"), [requests]);
  const reviewedRequests = useMemo(() => requests.filter((item) => item.status !== "PENDING"), [requests]);

  return (
    <section className={styles.panel} id="cadre-join-section">
      <div className={styles.panelHead}>
        <div className={styles.panelCopy}>
          <h3 className={styles.panelTitle}>{t("management.join.title")}</h3>
          <p className={styles.panelHint}>{t("management.join.description")}</p>
        </div>
        <button type="button" className={styles.secondaryButton} onClick={() => void load()}>
          <i className="fas fa-rotate-right" /> {t("management.actions.refresh")}
        </button>
      </div>

      {loading ? (
        <p className={styles.emptyPanel}>{t("management.loading")}</p>
      ) : requests.length === 0 ? (
        <p className={styles.emptyPanel}>{t("management.join.empty")}</p>
      ) : (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t("management.join.columns.student")}</th>
                  <th>{t("management.join.columns.className")}</th>
                  <th>{t("management.join.columns.reason")}</th>
                  <th>{t("management.join.columns.createdAt")}</th>
                  <th>{t("management.join.columns.status")}</th>
                  <th>{t("management.join.columns.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {pendingRequests.map((item) => (
                  <tr key={item.requestId}>
                    <td>{item.displayName || item.username}</td>
                    <td>{[item.grade, item.className].filter(Boolean).join("") || "-"}</td>
                    <td>{item.reason || "-"}</td>
                    <td>{formatDateTime(item.createdAt)}</td>
                    <td>
                      <span className={styles.statusPending}>{t("management.join.status.PENDING")}</span>
                    </td>
                    <td>
                      <div className={styles.joinRequestActionGroup}>
                        <button
                          type="button"
                          className={styles.primaryButton}
                          disabled={busyId === item.requestId}
                          onClick={() => void handleReview(item, "approve")}
                        >
                          {t("management.join.approve")}
                        </button>
                        <button
                          type="button"
                          className={styles.dangerButton}
                          disabled={busyId === item.requestId}
                          onClick={() => void handleReview(item, "reject")}
                        >
                          {t("management.join.reject")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {reviewedRequests.map((item) => (
                  <tr key={item.requestId}>
                    <td>{item.displayName || item.username}</td>
                    <td>{[item.grade, item.className].filter(Boolean).join("") || "-"}</td>
                    <td>{item.reason || "-"}</td>
                    <td>{formatDateTime(item.createdAt)}</td>
                    <td>
                      <span className={item.status === "APPROVED" ? styles.statusApproved : styles.statusRejected}>
                        {t(`management.join.status.${item.status}`)}
                      </span>
                    </td>
                    <td>{item.reviewedByName || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );

  async function load() {
    setLoading(true);
    try {
      const result = await fetchCadreJoinRequestsRequest(clubId);
      if (!result.ok || !result.data) {
        notify.error(result.message || t("management.messages.loadFailed"));
        return;
      }
      setRequests(result.data);
    } finally {
      setLoading(false);
    }
  }

  async function handleReview(item: CadreJoinRequest, action: "approve" | "reject") {
    const accepted = await confirm.confirm({
      title: action === "approve" ? t("management.join.confirmApproveTitle") : t("management.join.confirmRejectTitle"),
      message:
        action === "approve"
          ? t("management.join.confirmApproveMessage", { name: item.displayName || item.username })
          : t("management.join.confirmRejectMessage", { name: item.displayName || item.username }),
      confirmText: action === "approve" ? t("management.join.approve") : t("management.join.reject"),
      cancelText: t("management.actions.cancel"),
      tone: action === "approve" ? "primary" : "danger"
    });
    if (!accepted) {
      return;
    }

    setBusyId(item.requestId);
    try {
      const result = await reviewCadreJoinRequest(clubId, item.requestId, action);
      if (!result.ok) {
        notify.error(result.message || t("management.messages.failed"));
        return;
      }
      notify.success(action === "approve" ? t("management.join.approved") : t("management.join.rejected"));
      await load();
    } finally {
      setBusyId(null);
    }
  }
}

export function CadreScorePanel({ clubId, members = [] }: PanelProps) {
  const t = useT("studentClubCadre");
  const notify = useNotify();
  const confirm = useConfirm();
  const [rules, setRules] = useState<CadreScoreRule[]>([]);
  const [records, setRecords] = useState<CadreScoreRecord[]>([]);
  const [rankings, setRankings] = useState<CadreScoreRanking[]>([]);
  const [range, setRange] = useState("all");
  const [loading, setLoading] = useState(true);
  const [ruleForm, setRuleForm] = useState({ name: "", scoreDelta: "5" });
  const [recordForm, setRecordForm] = useState({ userId: "", ruleId: "", scoreDelta: "5", reason: "" });
  const [batchFile, setBatchFile] = useState<File | null>(null);
  const [batchResult, setBatchResult] = useState<CadreScoreBatchOcrResult | null>(null);
  const [batchSelections, setBatchSelections] = useState<Record<number, number | "">>({});
  const [batchForm, setBatchForm] = useState({ ruleId: "", scoreDelta: "5", reason: "" });
  const [batchUploading, setBatchUploading] = useState(false);
  const [batchApplying, setBatchApplying] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void load();
  }, [clubId]);

  useEffect(() => {
    void loadRankings(range);
  }, [clubId, range]);

  const activeRules = useMemo(() => rules.filter((rule) => rule.status === "ACTIVE"), [rules]);

  return (
    <section className={styles.panel} id="cadre-score-section">
      <div className={styles.panelHead}>
        <div className={styles.panelCopy}>
          <h3 className={styles.panelTitle}>{t("management.score.title")}</h3>
          <p className={styles.panelHint}>{t("management.score.description")}</p>
        </div>
        <button type="button" className={styles.secondaryButton} onClick={() => void load()}>
          <i className="fas fa-rotate-right" /> {t("management.actions.refresh")}
        </button>
      </div>

      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label>{t("management.score.ruleForm.name")}</label>
          <input
            value={ruleForm.name}
            placeholder={t("management.score.ruleForm.namePlaceholder")}
            onChange={(event) => setRuleForm((prev) => ({ ...prev, name: event.target.value }))}
          />
        </div>
        <div className={styles.field}>
          <label>{t("management.score.ruleForm.scoreDelta")}</label>
          <input
            type="number"
            value={ruleForm.scoreDelta}
            onChange={(event) => setRuleForm((prev) => ({ ...prev, scoreDelta: event.target.value }))}
          />
        </div>
        <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void handleCreateRule()}>
          <i className="fas fa-plus" /> {t("management.score.ruleForm.submit")}
        </button>
      </div>

      {loading ? (
        <p className={styles.emptyPanel}>{t("management.loading")}</p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{t("management.score.ruleColumns.name")}</th>
                <th>{t("management.score.ruleColumns.scoreDelta")}</th>
                <th>{t("management.score.ruleColumns.status")}</th>
                <th>{t("management.score.ruleColumns.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id}>
                  <td>{rule.name}</td>
                  <td>{rule.scoreDelta > 0 ? `+${rule.scoreDelta}` : rule.scoreDelta}</td>
                  <td>
                    <span className={rule.status === "ACTIVE" ? styles.statusApproved : styles.statusNeutral}>
                      {rule.status === "ACTIVE"
                        ? t("management.score.status.ACTIVE")
                        : t("management.score.status.INACTIVE")}
                    </span>
                  </td>
                  <td>
                    <div className={styles.inlineActions}>
                      <button
                        type="button"
                        className={styles.compactActionButton}
                        disabled={busy}
                        onClick={() => void handleToggleRule(rule)}
                      >
                        {rule.status === "ACTIVE"
                          ? t("management.score.disable")
                          : t("management.score.enable")}
                      </button>
                      <button
                        type="button"
                        className={styles.compactActionButton}
                        disabled={busy}
                        onClick={() => void handleDeleteRule(rule)}
                      >
                        {t("management.actions.delete")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {rules.length === 0 ? (
                <tr>
                  <td colSpan={4}>{t("management.score.ruleEmpty")}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      <div className={styles.panelHead}>
        <div className={styles.panelCopy}>
          <h3 className={styles.panelTitle}>{t("management.score.recordTitle")}</h3>
          <p className={styles.panelHint}>{t("management.score.recordDescription")}</p>
        </div>
      </div>

      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label>{t("management.score.recordForm.member")}</label>
          <select
            value={recordForm.userId}
            onChange={(event) => setRecordForm((prev) => ({ ...prev, userId: event.target.value }))}
          >
            <option value="">{t("management.score.recordForm.memberPlaceholder")}</option>
            {members.map((member) => (
              <option key={member.studentUserId} value={String(member.studentUserId)}>
                {memberLabel(member)}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label>{t("management.score.recordForm.rule")}</label>
          <select
            value={recordForm.ruleId}
            onChange={(event) => {
              const ruleId = event.target.value;
              const matched = activeRules.find((rule) => String(rule.id) === ruleId);
              setRecordForm((prev) => ({
                ...prev,
                ruleId,
                scoreDelta: matched ? String(matched.scoreDelta) : prev.scoreDelta
              }));
            }}
          >
            <option value="">{t("management.score.recordForm.rulePlaceholder")}</option>
            {activeRules.map((rule) => (
              <option key={rule.id} value={String(rule.id)}>
                {`${rule.name} (${rule.scoreDelta > 0 ? `+${rule.scoreDelta}` : rule.scoreDelta})`}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label>{t("management.score.recordForm.scoreDelta")}</label>
          <input
            type="number"
            value={recordForm.scoreDelta}
            onChange={(event) => setRecordForm((prev) => ({ ...prev, scoreDelta: event.target.value }))}
          />
        </div>
        <div className={styles.field}>
          <label>{t("management.score.recordForm.reason")}</label>
          <input
            value={recordForm.reason}
            placeholder={t("management.score.recordForm.reasonPlaceholder")}
            onChange={(event) => setRecordForm((prev) => ({ ...prev, reason: event.target.value }))}
          />
        </div>
        <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void handleCreateRecord()}>
          <i className="fas fa-plus" /> {t("management.score.recordForm.submit")}
        </button>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t("management.score.recordColumns.student")}</th>
              <th>{t("management.score.recordColumns.scoreDelta")}</th>
              <th>{t("management.score.recordColumns.rule")}</th>
              <th>{t("management.score.recordColumns.reason")}</th>
              <th>{t("management.score.recordColumns.createdAt")}</th>
              <th>{t("management.score.recordColumns.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td>{record.displayName || record.username}</td>
                <td>{record.scoreDelta > 0 ? `+${record.scoreDelta}` : record.scoreDelta}</td>
                <td>{record.ruleName || "-"}</td>
                <td>{record.reason || "-"}</td>
                <td>{formatDateTime(record.createdAt)}</td>
                <td>
                  <button
                    type="button"
                    className={styles.compactActionButton}
                    disabled={busy}
                    onClick={() => void handleDeleteRecord(record)}
                  >
                    {t("management.actions.delete")}
                  </button>
                </td>
              </tr>
            ))}
            {records.length === 0 ? (
              <tr>
                <td colSpan={6}>{t("management.score.recordEmpty")}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className={styles.panelHead}>
        <div className={styles.panelCopy}>
          <h3 className={styles.panelTitle}>{t("management.batch.title")}</h3>
          <p className={styles.panelHint}>{t("management.batch.description")}</p>
        </div>
      </div>

      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label>{t("management.batch.fileLabel")}</label>
          <input
            type="file"
            accept="image/*"
            disabled={batchUploading || batchApplying}
            onChange={(event) => {
              setBatchFile(event.target.files?.[0] ?? null);
              setBatchResult(null);
              setBatchSelections({});
            }}
          />
        </div>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={batchUploading || batchApplying}
          onClick={() => void handleBatchRecognize()}
        >
          <i className="fas fa-image" /> {batchUploading ? t("management.batch.recognizing") : t("management.batch.recognize")}
        </button>
      </div>

      {batchResult ? (
        <>
          <p className={styles.panelHint}>
            {t("management.batch.summary", {
              matched: batchResult.matchedCount,
              ambiguous: batchResult.ambiguousCount,
              unmatched: batchResult.unmatchedCount,
              duplicate: batchResult.duplicateCount
            })}
          </p>

          <div className={styles.formGrid}>
            <div className={styles.field}>
              <label>{t("management.batch.ruleLabel")}</label>
              <select
                value={batchForm.ruleId}
                onChange={(event) => {
                  const ruleId = event.target.value;
                  const matched = activeRules.find((rule) => String(rule.id) === ruleId);
                  setBatchForm((prev) => ({
                    ...prev,
                    ruleId,
                    scoreDelta: matched ? String(matched.scoreDelta) : prev.scoreDelta
                  }));
                }}
              >
                <option value="">{t("management.batch.rulePlaceholder")}</option>
                {activeRules.map((rule) => (
                  <option key={rule.id} value={String(rule.id)}>
                    {`${rule.name} (${rule.scoreDelta > 0 ? `+${rule.scoreDelta}` : rule.scoreDelta})`}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label>{t("management.batch.scoreDelta")}</label>
              <input
                type="number"
                value={batchForm.scoreDelta}
                onChange={(event) => setBatchForm((prev) => ({ ...prev, scoreDelta: event.target.value }))}
              />
            </div>
            <div className={styles.field}>
              <label>{t("management.batch.reason")}</label>
              <input
                value={batchForm.reason}
                placeholder={t("management.batch.reasonPlaceholder")}
                onChange={(event) => setBatchForm((prev) => ({ ...prev, reason: event.target.value }))}
              />
            </div>
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t("management.batch.columns.selected")}</th>
                  <th>{t("management.batch.columns.line")}</th>
                  <th>{t("management.batch.columns.status")}</th>
                  <th>{t("management.batch.columns.match")}</th>
                </tr>
              </thead>
              <tbody>
                {batchResult.lines.map((line, index) => {
                  const selected = batchSelections[index] ?? "";
                  const statusClass =
                    line.status === "MATCHED"
                      ? styles.statusApproved
                      : line.status === "AMBIGUOUS"
                        ? styles.statusPending
                        : styles.statusNeutral;
                  return (
                    <tr key={`${line.rawText}-${index}`}>
                      <td>
                        {line.status === "MATCHED" && line.candidates.length === 1 ? (
                          <input
                            type="checkbox"
                            checked={selected === line.candidates[0].userId}
                            onChange={(event) =>
                              handleBatchSelect(index, event.target.checked ? line.candidates[0].userId : "")
                            }
                          />
                        ) : null}
                      </td>
                      <td>{line.rawText}</td>
                      <td>
                        <span className={statusClass}>{t(`management.batch.status.${line.status}`)}</span>
                      </td>
                      <td>
                        {line.status === "AMBIGUOUS" ? (
                          <select
                            value={selected === "" ? "" : String(selected)}
                            onChange={(event) => handleBatchSelect(index, event.target.value)}
                          >
                            <option value="">{t("management.batch.chooseMember")}</option>
                            {line.candidates.map((candidate) => (
                              <option key={candidate.userId} value={String(candidate.userId)}>
                                {[candidate.displayName, candidate.studentNo, candidate.className]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </option>
                            ))}
                          </select>
                        ) : line.status === "UNMATCHED" ? (
                          <select
                            className={styles.batchManualSelect}
                            value={selected === "" ? "" : String(selected)}
                            onChange={(event) => handleBatchSelect(index, event.target.value)}
                          >
                            <option value="">{t("management.batch.unmatchedManual")}</option>
                            {(batchResult.roster ?? []).map((candidate) => (
                              <option key={candidate.userId} value={String(candidate.userId)}>
                                {[candidate.displayName, candidate.studentNo, candidate.className]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </option>
                            ))}
                          </select>
                        ) : line.status === "DUPLICATE" ? (
                          t("management.batch.duplicateHint")
                        ) : (
                          [line.candidates[0]?.displayName, line.candidates[0]?.studentNo, line.candidates[0]?.className]
                            .filter(Boolean)
                            .join(" · ")
                        )}
                      </td>
                    </tr>
                  );
                })}
                {batchResult.lines.length === 0 ? (
                  <tr>
                    <td colSpan={4}>{t("management.batch.empty")}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className={styles.inlineActions}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={batchApplying || batchUploading}
              onClick={() => void handleBatchApply()}
            >
              <i className="fas fa-check" /> {t("management.batch.apply")}
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={batchApplying || batchUploading}
              onClick={() => {
                setBatchResult(null);
                setBatchSelections({});
              }}
            >
              {t("management.batch.clear")}
            </button>
          </div>
        </>
      ) : null}

      <div className={styles.panelHead}>
        <div className={styles.panelCopy}>
          <h3 className={styles.panelTitle}>{t("management.score.rankingTitle")}</h3>
          <p className={styles.panelHint}>{t("management.score.rankingDescription")}</p>
        </div>
        <div className={styles.field}>
          <select value={range} onChange={(event) => setRange(event.target.value)}>
            <option value="all">{t("management.score.ranges.all")}</option>
            <option value="week">{t("management.score.ranges.week")}</option>
            <option value="month">{t("management.score.ranges.month")}</option>
            <option value="term">{t("management.score.ranges.term")}</option>
          </select>
        </div>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t("management.score.rankingColumns.rank")}</th>
              <th>{t("management.score.rankingColumns.student")}</th>
              <th>{t("management.score.rankingColumns.score")}</th>
            </tr>
          </thead>
          <tbody>
            {rankings.map((row) => (
              <tr key={row.userId}>
                <td>{row.rank}</td>
                <td>{row.displayName || row.username}</td>
                <td>{row.score}</td>
              </tr>
            ))}
            {rankings.length === 0 ? (
              <tr>
                <td colSpan={3}>{t("management.score.rankingEmpty")}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );

  async function load() {
    setLoading(true);
    try {
      const [rulesResult, recordsResult] = await Promise.all([
        fetchCadreScoreRulesRequest(clubId),
        fetchCadreScoreRecordsRequest(clubId)
      ]);
      if (rulesResult.ok && rulesResult.data) {
        setRules(rulesResult.data);
      } else {
        notify.error(rulesResult.message || t("management.messages.loadFailed"));
      }
      if (recordsResult.ok && recordsResult.data) {
        setRecords(recordsResult.data);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadRankings(nextRange: string) {
    const result = await fetchCadreScoreRankingsRequest(clubId, nextRange);
    if (result.ok && result.data) {
      setRankings(result.data);
    }
  }

  async function handleCreateRule() {
    const name = ruleForm.name.trim();
    const delta = Number(ruleForm.scoreDelta);
    if (!name) {
      notify.warning(t("management.score.ruleForm.nameRequired"));
      return;
    }
    if (!Number.isFinite(delta) || delta === 0) {
      notify.warning(t("management.score.ruleForm.deltaRequired"));
      return;
    }

    setBusy(true);
    try {
      const result = await createCadreScoreRuleRequest(clubId, { name, scoreDelta: delta, status: "ACTIVE" });
      if (!result.ok) {
        notify.error(result.message || t("management.messages.failed"));
        return;
      }
      notify.success(t("management.score.ruleCreated"));
      setRuleForm({ name: "", scoreDelta: "5" });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleRule(rule: CadreScoreRule) {
    setBusy(true);
    try {
      const result = await updateCadreScoreRuleRequest(clubId, rule.id, {
        name: rule.name,
        scoreDelta: rule.scoreDelta,
        status: rule.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"
      });
      if (!result.ok) {
        notify.error(result.message || t("management.messages.failed"));
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRule(rule: CadreScoreRule) {
    const accepted = await confirm.confirm({
      title: t("management.score.deleteRuleTitle"),
      message: t("management.score.deleteRuleMessage", { name: rule.name }),
      confirmText: t("management.actions.delete"),
      cancelText: t("management.actions.cancel"),
      tone: "danger"
    });
    if (!accepted) {
      return;
    }

    setBusy(true);
    try {
      const result = await deleteCadreScoreRuleRequest(clubId, rule.id);
      if (!result.ok) {
        notify.error(result.message || t("management.messages.failed"));
        return;
      }
      await load();
      notify.success(t("management.score.ruleDeleted"));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateRecord() {
    const userId = Number(recordForm.userId);
    if (!userId) {
      notify.warning(t("management.score.recordForm.memberRequired"));
      return;
    }
    const delta = Number(recordForm.scoreDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      notify.warning(t("management.score.recordForm.deltaRequired"));
      return;
    }

    setBusy(true);
    try {
      const result = await createCadreScoreRecordRequest(clubId, {
        userId,
        ruleId: recordForm.ruleId ? Number(recordForm.ruleId) : null,
        scoreDelta: delta,
        reason: recordForm.reason.trim()
      });
      if (!result.ok) {
        notify.error(result.message || t("management.messages.failed"));
        return;
      }
      notify.success(t("management.score.recordCreated"));
      setRecordForm({ userId: "", ruleId: "", scoreDelta: "5", reason: "" });
      await load();
      await loadRankings(range);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRecord(record: CadreScoreRecord) {
    const accepted = await confirm.confirm({
      title: t("management.score.deleteRecordTitle"),
      message: t("management.score.deleteRecordMessage", { name: record.displayName || record.username }),
      confirmText: t("management.actions.delete"),
      cancelText: t("management.actions.cancel"),
      tone: "danger"
    });
    if (!accepted) {
      return;
    }

    setBusy(true);
    try {
      const result = await deleteCadreScoreRecordRequest(clubId, record.id);
      if (!result.ok) {
        notify.error(result.message || t("management.messages.failed"));
        return;
      }
      await load();
      await loadRankings(range);
    } finally {
      setBusy(false);
    }
  }

  function handleBatchSelect(index: number, userId: number | string) {
    setBatchSelections((prev) => ({
      ...prev,
      [index]: userId === "" ? "" : Number(userId)
    }));
  }

  async function handleBatchRecognize() {
    if (!batchFile) {
      notify.warning(t("management.batch.fileRequired"));
      return;
    }

    setBatchUploading(true);
    try {
      const result = await ocrCadreScoreBatchRequest(clubId, batchFile);
      if (!result.ok || !result.data) {
        notify.error(result.message || t("management.batch.recognizeFailed"));
        return;
      }
      const selections: Record<number, number | ""> = {};
      result.data.lines.forEach((line, index) => {
        selections[index] =
          line.status === "MATCHED" && line.candidates.length === 1 ? line.candidates[0].userId : "";
      });
      setBatchResult(result.data);
      setBatchSelections(selections);
    } finally {
      setBatchUploading(false);
    }
  }

  async function handleBatchApply() {
    if (!batchResult) {
      return;
    }
    const allSelected = Object.values(batchSelections).filter(
      (value): value is number => typeof value === "number" && value > 0
    );
    const userIds = Array.from(new Set(allSelected));
    if (userIds.length === 0) {
      notify.warning(t("management.batch.selectionRequired"));
      return;
    }
    if (userIds.length < allSelected.length) {
      notify.warning(t("management.batch.duplicateSelectionWarning"));
    }
    const delta = Number(batchForm.scoreDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      notify.warning(t("management.batch.deltaRequired"));
      return;
    }

    const accepted = await confirm.confirm({
      title: t("management.batch.confirmTitle"),
      message: t("management.batch.confirmMessage", { count: userIds.length }),
      confirmText: t("management.batch.apply"),
      cancelText: t("management.actions.cancel"),
      tone: "primary"
    });
    if (!accepted) {
      return;
    }

    setBatchApplying(true);
    try {
      const result = await applyCadreScoreBatchRequest(clubId, {
        userIds,
        ruleId: batchForm.ruleId ? Number(batchForm.ruleId) : null,
        scoreDelta: delta,
        reason: batchForm.reason.trim()
      });
      if (!result.ok || !result.data) {
        notify.error(result.message || t("management.messages.failed"));
        return;
      }
      const applied = result.data;
      if (applied.failureCount > 0 && applied.successCount === 0) {
        notify.error(t("management.batch.applyFailedAll", { failure: applied.failureCount }));
      } else if (applied.failureCount > 0) {
        notify.warning(
          t("management.batch.applyPartial", { success: applied.successCount, failure: applied.failureCount })
        );
      } else {
        notify.success(t("management.batch.applied", { success: applied.successCount }));
      }
      setBatchResult(null);
      setBatchFile(null);
      setBatchSelections({});
      setBatchForm((prev) => ({ ...prev, reason: "" }));
      await load();
      await loadRankings(range);
    } finally {
      setBatchApplying(false);
    }
  }
}
