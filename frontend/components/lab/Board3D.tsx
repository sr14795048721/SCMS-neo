"use client";

import { useEffect, useRef } from "react";
import { useT } from "../../lib/i18n/useT";
import styles from "../../styles/lab.module.css";
import { Board, SimPart } from "../../lib/lab/types";
import { courses } from "../../lib/lab/catalog";
import { Board3DHandle, mountBoard3D } from "../../lib/lab/board3d";

interface Board3DProps {
  board: Board;
  activePins: Record<string, number>;
  analogPins: Record<string, number>;
  rgb: { r: number; g: number; b: number };
  lessonPins: string[];
  avoidPins: string[];
  serialLines: string[];
  externalParts: SimPart[];
  pressedPins: Record<string, number>;
  selectedPart: string | null;
  onSelectPart: (id: string | null) => void;
}

/**
 * WebGL board view backed by the imperative three.js scene in lib/lab/board3d.
 * Loaded via next/dynamic (ssr: false) so three.js stays out of the server bundle.
 */
export function Board3D({
  board,
  activePins,
  analogPins,
  rgb,
  lessonPins,
  avoidPins,
  serialLines,
  externalParts,
  pressedPins,
  selectedPart,
  onSelectPart
}: Board3DProps) {
  const t = useT("lab");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<Board3DHandle | null>(null);
  const selectRef = useRef(onSelectPart);
  selectRef.current = onSelectPart;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const handle = mountBoard3D(
      container,
      board,
      { activePins, analogPins, rgb, lessonPins, avoidPins, serialLines, externalParts, pressedPins },
      (id) => selectRef.current(id)
    );
    handleRef.current = handle;
    return () => {
      handle.dispose();
      handleRef.current = null;
    };
    // Mount once per board type; state updates flow through handle.update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.id]);

  useEffect(() => {
    handleRef.current?.update({ activePins, analogPins, rgb, lessonPins, avoidPins, serialLines, externalParts, pressedPins });
  });

  const selected = board.parts.find((part) => part.id === selectedPart);

  return (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2>
          <i className="fas fa-cube" /> {t("workbench.boardView")}
        </h2>
        <span className={styles.cardHint}>{t("workbench.rotationHint")}</span>
      </div>
      {lessonPins.length > 0 || avoidPins.length > 0 ? (
        <div className={styles.pinLegend}>
          {lessonPins.length > 0 ? (
            <span className={styles.pinLegendItem}>
              <i className={styles.pinLegendLesson} /> {t("workbench.pinLesson")}
            </span>
          ) : null}
          {avoidPins.length > 0 ? (
            <span className={styles.pinLegendItem}>
              <i className={styles.pinLegendAvoid} /> {t("workbench.pinAvoid")}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className={styles.board3dStage} ref={containerRef} />
      <div className={styles.partInfo}>
        {selected ? (
          <>
            <div className={styles.partInfoHead}>
              <strong>{selected.label}</strong>
              <button
                type="button"
                className={styles.iconButton}
                onClick={() => onSelectPart(null)}
                aria-label={t("workbench.partClose")}
              >
                <i className="fas fa-times" />
              </button>
            </div>
            <p>{selected.desc}</p>
            {selected.pins.length > 0 ? (
              <small>{t("workbench.partPins", { pins: selected.pins.join(", ") })}</small>
            ) : null}
            {selected.lessons.length > 0 ? (
              <small className={styles.partLessons}>
                {t("workbench.partLessons", {
                  lessons: selected.lessons
                    .map((id) => courses.find((course) => course.id === id)?.title ?? id)
                    .join("、")
                })}
              </small>
            ) : null}
          </>
        ) : (
          <span className={styles.partInfoEmpty}>{t("workbench.partEmpty")}</span>
        )}
      </div>
    </section>
  );
}
