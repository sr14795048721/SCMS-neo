"use client";

import { useT } from "../../lib/i18n/useT";
import type { LessonStep } from "../../lib/lab/types";
import styles from "../../styles/lab.module.css";

interface StepPanelProps {
  steps: LessonStep[];
  doneSteps: number[];
  currentStep: number;
  completed: boolean;
  onSelect: (index: number) => void;
  onToggle: (index: number) => void;
}

export function StepPanel({
  steps,
  doneSteps,
  currentStep,
  completed,
  onSelect,
  onToggle
}: StepPanelProps) {
  const t = useT("lab");

  return (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2>
          <i className="fas fa-list-check" /> {t("workbench.steps")}
        </h2>
        <span className={styles.cardHint}>
          {doneSteps.length} / {steps.length}
        </span>
      </div>

      <div className={styles.stepsList}>
        {steps.map((step, index) => {
          const done = doneSteps.includes(index);
          const active = index === currentStep;
          return (
            <button
              type="button"
              key={index}
              className={`${styles.stepItem} ${active ? styles.stepItemActive : ""} ${
                done ? styles.stepItemDone : ""
              }`}
              onClick={() => onSelect(index)}
            >
              <span className={styles.stepNumber}>
                {done ? <i className="fas fa-check" /> : index + 1}
              </span>
              <span className={styles.stepContent}>
                <span>{step.say}</span>
                {active && step.hint ? (
                  <small>{t("workbench.stepHint", { text: step.hint })}</small>
                ) : null}
              </span>
              {active ? <span className={styles.stepCurrent}>{t("workbench.stepCurrent")}</span> : null}
            </button>
          );
        })}
      </div>

      <div className={styles.stepActions}>
        <button type="button" className={styles.softButton} onClick={() => onToggle(currentStep)}>
          <i className={doneSteps.includes(currentStep) ? "fas fa-rotate-left" : "fas fa-check"} />
          {doneSteps.includes(currentStep)
            ? t("workbench.stepUnmark")
            : t("workbench.stepMark")}
        </button>
        <div className={styles.stepNav}>
          <button
            type="button"
            className={styles.iconButton}
            disabled={currentStep <= 0}
            onClick={() => onSelect(currentStep - 1)}
            aria-label={t("workbench.stepPrev")}
          >
            <i className="fas fa-chevron-left" />
          </button>
          <button
            type="button"
            className={styles.iconButton}
            disabled={currentStep >= steps.length - 1}
            onClick={() => onSelect(currentStep + 1)}
            aria-label={t("workbench.stepNext")}
          >
            <i className="fas fa-chevron-right" />
          </button>
        </div>
      </div>

      {completed ? (
        <div className={styles.completeBanner}>
          <i className="fas fa-circle-check" /> {t("workbench.lessonComplete")}
        </div>
      ) : null}
    </section>
  );
}
