"use client";

import { useEffect, useState } from "react";
import { useT } from "../../lib/i18n/useT";
import styles from "../../styles/lab.module.css";

/* One-time guided tour for first-time visitors.
   Explains the four workbench quadrants in order, then dismisses itself.
   Visibility flag lives in localStorage ("scms.lab.tour.v1").
   Phones stack the quadrants, so the titles drop the corner names there. */

const TOUR_STEPS = ["tour3d", "tourStage", "tourSteps", "tourCode"] as const;
const NARROW_QUERY = "(max-width: 720px)";

export function TourOverlay({ onClose }: { onClose: () => void }) {
  const t = useT("lab");
  const [step, setStep] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const last = step === TOUR_STEPS.length - 1;

  useEffect(() => {
    const query = window.matchMedia(NARROW_QUERY);
    const sync = () => setNarrow(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  return (
    <div className={styles.tourBackdrop} role="dialog" aria-label={t("workbench.tourAria")}>
      <div className={styles.tourCard}>
        <p className={styles.tourKicker}>
          {t("workbench.tourKicker", { n: step + 1, total: TOUR_STEPS.length })}
        </p>
        <h3>{t(`workbench.${TOUR_STEPS[step]}Title${narrow ? "Narrow" : ""}`)}</h3>
        <p className={styles.tourDesc}>{t(`workbench.${TOUR_STEPS[step]}Desc`)}</p>
        <div className={styles.tourDots}>
          {TOUR_STEPS.map((item, index) => (
            <span
              key={item}
              className={index === step ? styles.tourDotActive : styles.tourDot}
            />
          ))}
        </div>
        <div className={styles.tourActions}>
          {step > 0 ? (
            <button
              type="button"
              className={styles.softButton}
              onClick={() => setStep(step - 1)}
            >
              {t("workbench.tourBack")}
            </button>
          ) : null}
          <button
            type="button"
            className={styles.runButton}
            onClick={() => (last ? onClose() : setStep(step + 1))}
          >
            {last ? t("workbench.tourFinish") : t("workbench.tourNext")}
          </button>
        </div>
        <button
          type="button"
          className={styles.tourSkip}
          onClick={onClose}
        >
          {t("workbench.tourSkip")}
        </button>
      </div>
    </div>
  );
}
