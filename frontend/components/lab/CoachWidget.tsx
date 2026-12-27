"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "../../lib/i18n/useT";
import { inferFocus, type CoachFocus } from "../../lib/lab/coach";
import type { SimError } from "../../lib/lab/sim";
import type { CourseSchema } from "../../lib/lab/types";
import styles from "../../styles/lab.module.css";

/* Floating teaching assistant.
   Keeps the learner moving: announces the current step, highlights where
   to look, surfaces hints when someone stalls, celebrates progress and
   hands over to the quiz once every step is done. */

interface CoachWidgetProps {
  course: CourseSchema;
  currentStep: number;
  stepDone: boolean;
  completed: boolean;
  /** The quiz has been submitted — the lesson is fully finished. */
  quizDone?: boolean;
  /** Quiz result, so the closing line can be honest about wrong answers. */
  quizCorrect?: number;
  quizTotal?: number;
  /** Next lesson in the path, when there is one. */
  nextHref?: string;
  nextTitle?: string;
  error?: SimError;
  running: boolean;
  onNext: () => void;
  onFocus: () => void;
}

const FOCUS_KEY: Record<CoachFocus, string> = {
  board: "coachFocusBoard",
  stage: "coachFocusStage",
  code: "coachFocusCode",
  wiring: "coachFocusWiring",
  principle: "coachFocusPrinciple",
  quiz: "coachFocusQuiz"
};

export function CoachWidget({
  course,
  currentStep,
  stepDone,
  completed,
  quizDone,
  quizCorrect,
  quizTotal,
  nextHref,
  nextTitle,
  error,
  running,
  onNext,
  onFocus
}: CoachWidgetProps) {
  const t = useT("lab");
  const [minimized, setMinimized] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("scms.lab.coach.v1") === "min") {
        setMinimized(true);
      }
    } catch {
      // Storage unavailable: keep the assistant visible.
    }
  }, []);

  const step = course.steps[currentStep];
  const hasHint = Boolean(step?.hint);
  const isLast = currentStep >= course.steps.length - 1;
  const focus = inferFocus(step);

  // Stuck detector: after 30s on an unfinished step, offer the hint.
  useEffect(() => {
    setStuck(false);
    setHintOpen(false);
    if (stepDone || !hasHint) {
      return;
    }
    const timer = window.setTimeout(() => setStuck(true), 30000);
    return () => window.clearTimeout(timer);
  }, [course.id, currentStep, stepDone, hasHint]);

  const toggleMinimized = () => {
    setMinimized((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem("scms.lab.coach.v1", next ? "min" : "open");
      } catch {
        // Ignore storage failures.
      }
      return next;
    });
  };

  if (minimized) {
    return (
      <div className={styles.coachDock}>
        <button
          type="button"
          className={styles.coachFab}
          onClick={toggleMinimized}
          title={t("workbench.coachTitle")}
        >
          <i className="fas fa-robot" />
        </button>
      </div>
    );
  }

  const showHint = stuck || hintOpen;
  const quizPerfect = quizTotal !== undefined && quizTotal > 0 && quizCorrect === quizTotal;

  return (
    <>
      <div className={styles.coachDock}>
        <aside className={styles.coachCard} aria-live="polite">
          <div className={styles.coachHead}>
            <span className={styles.coachAvatar}>
              <i className="fas fa-robot" />
            </span>
            <div className={styles.coachHeadText}>
              <strong>{t("workbench.coachTitle")}</strong>
              <small>
                {completed
                  ? t("workbench.coachStepDone")
                  : t("workbench.coachStep", { n: currentStep + 1, total: course.steps.length })}
              </small>
            </div>
            <button
              type="button"
              className={styles.iconButton}
              onClick={toggleMinimized}
              aria-label={t("workbench.coachMinimize")}
            >
              <i className="fas fa-chevron-down" />
            </button>
          </div>

          <div className={styles.coachBody}>
            {error ? (
              <>
                <p className={styles.coachSay}>
                  {t("workbench.coachError", { line: error.line, msg: t(`sim.${error.code}`) })}
                </p>
                <p className={styles.coachHint}>{t("workbench.coachErrorFix")}</p>
                <button type="button" className={styles.coachChip} onClick={onFocus}>
                  <i className="fas fa-code" /> {t(`workbench.${FOCUS_KEY.code}`)}
                </button>
              </>
            ) : completed ? (
              quizDone || course.quiz.length === 0 ? (
                <>
                  <p className={styles.coachSay}>
                    <i className="fas fa-circle-check" />{" "}
                    {t(quizPerfect ? "workbench.coachLessonPerfect" : "workbench.coachLessonDone")}
                  </p>
                  {nextHref ? (
                    <Link href={nextHref} className={styles.coachNext}>
                      {t("workbench.coachNextLesson", { title: nextTitle ?? "" })}{" "}
                      <i className="fas fa-arrow-right" />
                    </Link>
                  ) : null}
                </>
              ) : (
                <>
                  <p className={styles.coachSay}>{t("workbench.coachAllDone")}</p>
                  <button type="button" className={styles.coachChip} onClick={onFocus}>
                    <i className="fas fa-circle-question" /> {t(`workbench.${FOCUS_KEY.quiz}`)}
                  </button>
                </>
              )
            ) : stepDone ? (
              <>
                <p className={styles.coachSay}>
                  <i className="fas fa-circle-check" /> {t("workbench.coachDone")}
                </p>
                {!isLast ? (
                  <button type="button" className={styles.coachNext} onClick={onNext}>
                    {t("workbench.coachNext")} <i className="fas fa-arrow-right" />
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <p className={styles.coachSay}>{step?.say}</p>
                {running ? (
                  <p className={styles.coachHint}>
                    <i className="fas fa-play" /> {t("workbench.coachRunning")}
                  </p>
                ) : null}
                {showHint && hasHint ? (
                  <p className={styles.coachHint}>
                    <i className="fas fa-lightbulb" /> {t("workbench.coachStuck")} {step.hint}
                  </p>
                ) : null}
                <div className={styles.coachActions}>
                  <button type="button" className={styles.coachChip} onClick={onFocus}>
                    <i className="fas fa-crosshairs" /> {t(`workbench.${FOCUS_KEY[focus]}`)}
                  </button>
                  {hasHint && !showHint ? (
                    <button
                      type="button"
                      className={styles.coachChipGhost}
                      onClick={() => setHintOpen(true)}
                    >
                      <i className="fas fa-lightbulb" /> {t("workbench.coachHintBtn")}
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
      {/* Reserves page space so the last row scrolls clear of the open dock. */}
      <div className={styles.coachSpacer} aria-hidden="true" />
    </>
  );
}
