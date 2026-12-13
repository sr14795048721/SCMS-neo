"use client";

import { useRef, useState, type PointerEvent } from "react";
import { useT } from "../../lib/i18n/useT";
import type { Board } from "../../lib/lab/types";
import styles from "../../styles/lab.module.css";

const PART_POSITIONS: Record<string, { x: number; y: number }> = {
  led13: { x: 350, y: 92 },
  led8: { x: 350, y: 200 },
  btn: { x: 88, y: 208 },
  pot: { x: 88, y: 92 },
  buzzer: { x: 350, y: 148 },
  usb: { x: 42, y: 148 },
  chip: { x: 220, y: 150 },
  rgb: { x: 350, y: 92 },
  btnA: { x: 88, y: 208 },
  screen: { x: 220, y: 150 }
};

interface BoardViewProps {
  board: Board;
  activePins: Record<string, number>;
  analogPins: Record<string, number>;
  rgb: { r: number; g: number; b: number };
  selectedPart: string | null;
  onSelectPart: (id: string | null) => void;
  lessonPins?: string[];
  avoidPins?: string[];
}

export function BoardView({
  board,
  activePins,
  analogPins,
  rgb,
  selectedPart,
  onSelectPart,
  lessonPins = [],
  avoidPins = []
}: BoardViewProps) {
  const t = useT("lab");
  const [rotation, setRotation] = useState({ x: -12, y: -18, scale: 0.98 });
  const dragRef = useRef<{ x: number; y: number; rx: number; ry: number } | null>(null);

  const pinValue = (pin: string) => analogPins[pin] ?? activePins[pin] ?? 0;

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-lab-part]")) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      rx: rotation.x,
      ry: rotation.y
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) {
      return;
    }
    setRotation((previous) => ({
      ...previous,
      x: Math.max(-70, Math.min(70, drag.rx - (event.clientY - drag.y) * 0.5)),
      y: drag.ry + (event.clientX - drag.x) * 0.5
    }));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const pinX = (index: number) => 46 + index * 44;
  const pinY = 44;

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
      <div
        className={styles.boardStage}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={(event) => {
          setRotation((previous) => ({
            ...previous,
            scale: Math.max(0.65, Math.min(1.45, previous.scale - event.deltaY * 0.0008))
          }));
        }}
      >
        <div
          className={styles.boardObject}
          style={{
            transform: `rotateX(${rotation.x}deg) rotateY(${rotation.y}deg) scale(${rotation.scale})`
          }}
        >
          <svg
            viewBox="0 0 440 280"
            className={styles.boardSvg}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                onSelectPart(null);
              }
            }}
          >
            <rect x="8" y="8" width="424" height="264" rx="20" className={styles.boardBase} />
            <rect x="150" y="108" width="140" height="76" rx="8" className={styles.chipShape} />
            <text x="220" y="151" textAnchor="middle" className={styles.chipText}>
              {board.parts.find((part) => part.id === "chip")?.label ?? board.name}
            </text>

            {board.pins.map((pin, index) => {
              const on = pinValue(pin.id) > 0;
              const isLessonPin = lessonPins.includes(pin.id);
              const isAvoidPin = avoidPins.includes(pin.id);
              const holeClass = on
                ? styles.pinHoleOn
                : isLessonPin
                  ? styles.pinHoleLesson
                  : styles.pinHole;
              return (
                <g key={pin.id}>
                  {isLessonPin && !on ? (
                    <circle
                      cx={pinX(index)}
                      cy={pinY}
                      r="12"
                      className={styles.pinRingLesson}
                    />
                  ) : null}
                  <circle
                    cx={pinX(index)}
                    cy={pinY}
                    r="7"
                    className={holeClass}
                  />
                  <text
                    x={pinX(index)}
                    y="26"
                    textAnchor="middle"
                    className={
                      isAvoidPin
                        ? styles.pinLabelAvoid
                        : isLessonPin
                          ? styles.pinLabelLesson
                          : styles.pinLabel
                    }
                  >
                    {pin.label}
                  </text>
                  {isAvoidPin ? (
                    <text
                      x={pinX(index)}
                      y={pinY + 22}
                      textAnchor="middle"
                      className={styles.pinAvoidMark}
                    >
                      ×
                    </text>
                  ) : null}
                </g>
              );
            })}

            {board.parts
              .filter((part) => part.pins.some((pin) => pinValue(pin) > 0))
              .map((part) => {
                const position = PART_POSITIONS[part.id] ?? { x: 200, y: 220 };
                const pin = part.pins.find((item) => pinValue(item) > 0) ?? "";
                const index = board.pins.findIndex((item) => item.id === pin);
                if (index < 0) {
                  return null;
                }
                return (
                  <line
                    key={`path-${part.id}`}
                    x1={pinX(index)}
                    y1={pinY}
                    x2={position.x}
                    y2={position.y}
                    className={styles.pathLine}
                  />
                );
              })}

            {board.parts.map((part, index) => {
              const position = PART_POSITIONS[part.id] ?? {
                x: 120 + (index % 3) * 100,
                y: 210
              };
              const on = part.pins.some((pin) => pinValue(pin) > 0);
              const isSelected = selectedPart === part.id;
              const isRgb = part.id === "rgb";
              return (
                <g
                  key={part.id}
                  data-lab-part={part.id}
                  className={styles.partGroup}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectPart(isSelected ? null : part.id);
                  }}
                >
                  {isRgb ? (
                    <circle
                      cx={position.x}
                      cy={position.y}
                      r="19"
                      className={on || rgb.r + rgb.g + rgb.b > 0 ? styles.partRgb : styles.partShape}
                      style={
                        rgb.r + rgb.g + rgb.b > 0
                          ? { fill: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` }
                          : undefined
                      }
                    />
                  ) : (
                    <rect
                      x={position.x - 22}
                      y={position.y - 15}
                      width="44"
                      height="30"
                      rx="9"
                      className={on ? styles.partShapeOn : styles.partShape}
                    />
                  )}
                  <text
                    x={position.x}
                    y={position.y + 32}
                    textAnchor="middle"
                    className={styles.partLabel}
                  >
                    {part.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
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
          </>
        ) : (
          <span className={styles.partInfoEmpty}>{t("workbench.partEmpty")}</span>
        )}
      </div>
    </section>
  );
}
