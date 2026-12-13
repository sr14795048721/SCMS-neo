"use client";

import { useEffect, useMemo, useState } from "react";
import { useT } from "../../lib/i18n/useT";
import styles from "../../styles/lab.module.css";
import { courses } from "../../lib/lab/catalog";
import type { CourseSchema } from "../../lib/lab/types";
import {
  buildClassRows,
  classrooms,
  computeClassOverview,
  computeLessonStats,
  computeQuizStats,
  computeStepStats,
  isLocalRow,
  type StepStat,
  StudentRow
} from "../../lib/lab/teaching";

export function TeacherDashboard() {
  const t = useT("lab");
  const [classId, setClassId] = useState(classrooms[0]?.id ?? "");
  const [quizLessonId, setQuizLessonId] = useState(courses[0]?.id ?? "");
  const [reportLessonId, setReportLessonId] = useState(courses[0]?.id ?? "");
  const [dataVersion, setDataVersion] = useState(0);

  useEffect(() => {
    const refresh = () => setDataVersion((version) => version + 1);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith("scms.lab.")) {
        refresh();
      }
    };
    window.addEventListener("storage", onStorage);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel("scms.lab");
        channel.onmessage = refresh;
      } catch {
        channel = null;
      }
    }
    return () => {
      window.removeEventListener("storage", onStorage);
      channel?.close();
    };
  }, []);

  const classroom = useMemo(() => getClassroomSafe(classId), [classId]);
  const rows = useMemo(
    () => buildClassRows(classroom, courses),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [classroom, dataVersion]
  );
  const lessonStats = useMemo(() => computeLessonStats(rows, courses), [rows]);
  const overview = useMemo(() => computeClassOverview(rows), [rows]);

  const quizLesson = courses.find((lesson) => lesson.id === quizLessonId) ?? courses[0];
  const quizStats = useMemo(
    () => (quizLesson ? computeQuizStats(rows, quizLesson) : []),
    [rows, quizLesson]
  );

  const reportLesson =
    courses.find((lesson) => lesson.id === reportLessonId) ?? courses[0];
  const reportStats = useMemo(
    () => (reportLesson ? computeStepStats(reportLesson, courses.indexOf(reportLesson), rows) : []),
    [rows, reportLesson]
  );

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => b.percent - a.percent),
    [rows]
  );

  return (
    <section className={styles.teacherWrap}>
      <div className={styles.teacherHead}>
        <h1>
          <i className="fas fa-chalkboard-user" />
          {t("teacher.title")}
        </h1>
        <p>{t("teacher.subtitle")}</p>
        <p className={styles.teacherRealtime}>
          <i className="fas fa-tower-broadcast" />
          {t("teacher.realtimeHint")}
        </p>
      </div>

      <div className={styles.chipGroup}>
        {classrooms.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === classId ? styles.chipActive : styles.chip}
            onClick={() => setClassId(item.id)}
          >
            <i className="fas fa-users" />
            {item.name}
          </button>
        ))}
      </div>

      <div className={styles.teacherCards}>
        <OverviewCard
          icon="fa-user-group"
          label={t("teacher.students")}
          value={String(overview.students)}
        />
        <OverviewCard
          icon="fa-chart-line"
          label={t("teacher.avgPercent")}
          value={`${overview.avgPercent}%`}
        />
        <OverviewCard
          icon="fa-circle-check"
          label={t("teacher.allCompleted")}
          value={String(overview.allCompleted)}
        />
        <OverviewCard
          icon="fa-clipboard-question"
          label={t("teacher.quizAvg")}
          value={`${overview.quizAvg}%`}
        />
      </div>

      <div className={styles.card}>
        <div className={styles.cardHead}>
          <h2>
            <i className="fas fa-list-check" />
            {t("teacher.lessonStats")}
          </h2>
        </div>
        <div className={styles.teacherLessonList}>
          {lessonStats.map((stat) => (
            <div key={stat.lesson.id} className={styles.teacherLessonRow}>
              <span className={styles.teacherLessonName}>
                {stat.lesson.title}
                <em>{t(`level.${stat.lesson.level}`)}</em>
              </span>
              <div className={styles.teacherBarTrack}>
                <div
                  className={styles.teacherBarFill}
                  style={{ width: `${stat.avgPercent}%` }}
                />
              </div>
              <span className={styles.teacherLessonMeta}>
                {t("teacher.avgOf", { percent: stat.avgPercent })}
                {t("teacher.started", { count: stat.started })}
                {t("teacher.completed", { count: stat.completed })}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHead}>
          <h2>
            <i className="fas fa-table-list" />
            {t("teacher.studentTable")}
          </h2>
          <span className={styles.cardHint}>{t("teacher.sortHint")}</span>
        </div>
        <div className={styles.teacherStudentGrid}>
          <span>{t("teacher.colStudent")}</span>
          <span>{t("teacher.colProgress")}</span>
          <span>{t("teacher.colPercent")}</span>
          <span>{t("teacher.colQuiz")}</span>
        </div>
        {sortedRows.map((row) => (
          <StudentLine key={row.student.id} row={row} />
        ))}
      </div>

      <div className={styles.card}>
        <div className={styles.cardHead}>
          <h2>
            <i className="fas fa-clipboard-question" />
            {t("teacher.quizStats")}
          </h2>
          <label className={styles.teacherSelectWrap}>
            <span>{t("teacher.quizLesson")}</span>
            <select
              className={styles.teacherSelect}
              value={quizLesson?.id ?? ""}
              onChange={(event) => setQuizLessonId(event.target.value)}
            >
              {courses.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  {lesson.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        {quizLesson && quizLesson.quiz.length > 0 ? (
          <div className={styles.teacherQuizList}>
            {quizStats.map((stat) => {
              const question = quizLesson.quiz[stat.index];
              return (
                <div key={stat.index} className={styles.teacherQuizRow}>
                  <span className={styles.teacherQuizText}>
                    {stat.index + 1}. {question.q}
                  </span>
                  <div className={styles.teacherBarTrack}>
                    <div
                      className={[
                        styles.teacherBarFill,
                        stat.rate < 50 ? styles.teacherBarLow : ""
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      style={{ width: `${stat.rate}%` }}
                    />
                  </div>
                  <span className={styles.teacherQuizMeta}>
                    {t("teacher.quizRate", { rate: stat.rate })}
                    {t("teacher.quizAnswered", { count: stat.answered })}
                  </span>
                  {stat.rate < 50 && stat.answered > 0 ? (
                    <span className={styles.teacherQuizWarn}>
                      {t("teacher.quizLowHint")}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className={styles.teacherEmpty}>{t("teacher.noQuiz")}</p>
        )}
      </div>

      <div className={styles.card}>
        <div className={styles.cardHead}>
          <h2>
            <i className="fas fa-chart-pie" />
            {t("teacher.reportTitle")}
          </h2>
          <div className={styles.teacherHeadActions}>
            <label className={styles.teacherSelectWrap}>
              <span>{t("teacher.reportLesson")}</span>
              <select
                className={styles.teacherSelect}
                value={reportLesson?.id ?? ""}
                onChange={(event) => setReportLessonId(event.target.value)}
              >
                {courses.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>
                    {lesson.title}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={styles.teacherExport}
              onClick={() => exportStepCsv(reportLesson, reportStats)}
              disabled={!reportLesson || reportStats.length === 0}
            >
              <i className="fas fa-file-csv" />
              {t("teacher.exportCsv")}
            </button>
          </div>
        </div>
        {reportLesson && reportStats.length > 0 ? (
          <div className={styles.teacherReport}>
            <div className={styles.teacherReportGrid}>
              <span>{t("teacher.colStep")}</span>
              <span>{t("teacher.colAvgTime")}</span>
              <span>{t("teacher.colLearners")}</span>
              <span>{t("teacher.colErrors")}</span>
            </div>
            {reportStats.map((stat) => {
              const step = reportLesson.steps[stat.index];
              const hot = stat.learners > 0 && stat.errors / stat.learners >= 0.4;
              return (
                <div
                  key={stat.index}
                  className={[
                    styles.teacherReportRow,
                    hot ? styles.teacherReportHot : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className={styles.teacherReportStep}>
                    {stat.index + 1}. {step.say}
                  </span>
                  <span>
                    {stat.learners > 0 ? formatDuration(stat.avgMs) : "-"}
                  </span>
                  <span>{t("teacher.learnersOf", { count: stat.learners })}</span>
                  <span className={hot ? styles.teacherReportHotText : undefined}>
                    {stat.errors}
                    {hot ? ` · ${t("teacher.errorHot")}` : ""}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className={styles.teacherEmpty}>{t("teacher.reportEmpty")}</p>
        )}
      </div>
    </section>
  );

  function formatDuration(ms: number): string {
    const totalSeconds = Math.round(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (minutes <= 0) {
      return t("teacher.durationSec", { sec: seconds });
    }
    return t("teacher.duration", { min: minutes, sec: seconds });
  }

  function exportStepCsv(lesson: CourseSchema | undefined, stats: StepStat[]) {
    if (!lesson) {
      return;
    }
    const header = [
      t("teacher.csvStep"),
      t("teacher.csvSay"),
      t("teacher.csvAvgSec"),
      t("teacher.csvLearners"),
      t("teacher.csvErrors")
    ];
    const lines = stats.map((stat) => {
      const avgSeconds =
        stat.learners > 0 ? Math.round(stat.avgMs / 1000) : "";
      return [
        String(stat.index + 1),
        lesson.steps[stat.index].say,
        String(avgSeconds),
        String(stat.learners),
        String(stat.errors)
      ];
    });
    const csv = [
      [t("teacher.csvLesson"), lesson.title].join(","),
      [t("teacher.csvClass"), classroom.name].join(","),
      header.join(","),
      ...lines.map((cells) =>
        cells.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(",")
      )
    ].join("\r\n");
    const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${classroom.name}-${lesson.title}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function OverviewCard({
    icon,
    label,
    value
  }: {
    icon: string;
    label: string;
    value: string;
  }) {
    return (
      <div className={styles.teacherCard}>
        <i className={`fas ${icon}`} />
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    );
  }

  function StudentLine({ row }: { row: StudentRow }) {
    const local = isLocalRow(row);
    const name = local
      ? t("teacher.localStudent")
      : row.student.name;
    return (
      <div
        className={[
          styles.teacherStudentRow,
          local ? styles.teacherStudentLocal : ""
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className={styles.teacherStudentName}>{name}</span>
        <span className={styles.teacherMiniTrack}>
          {row.perLesson.map((progress, index) => {
            const filled =
              progress.percent >= 100
                ? "var(--lab-green)"
                : "var(--lab-accent-2)";
            return (
              <i
                key={courses[index]?.id ?? index}
                className={styles.teacherMini}
                style={{
                  background: `linear-gradient(90deg, ${filled} 0 ${progress.percent}%, var(--lab-line) ${progress.percent}% 100%)`
                }}
              />
            );
          })}
        </span>
        <span className={styles.teacherStudentPercent}>{row.percent}%</span>
        <span className={styles.teacherStudentQuiz}>
          {row.quizTotal > 0
            ? t("teacher.quizScore", {
                correct: row.quizCorrect,
                total: row.quizTotal
              })
            : t("teacher.quizNoData")}
        </span>
      </div>
    );
  }
}

function getClassroomSafe(id: string) {
  const found = classrooms.find((item) => item.id === id);
  return found ?? classrooms[0];
}
