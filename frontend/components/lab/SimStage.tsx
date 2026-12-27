"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "../../lib/i18n/useT";
import type { SimPart } from "../../lib/lab/types";
import styles from "../../styles/lab.module.css";

interface SimStageProps {
  parts: SimPart[];
  pinStates: Record<string, number>;
  analogPins: Record<string, number>;
  rgb: { r: number; g: number; b: number };
  buzzerOn: boolean;
  inputs: Record<string, number>;
  serialLines: string[];
  running: boolean;
  onInputChange: (pin: string, value: number) => void;
}

export function SimStage({
  parts,
  pinStates,
  analogPins,
  rgb,
  buzzerOn,
  inputs,
  serialLines,
  running,
  onInputChange
}: SimStageProps) {
  const t = useT("lab");

  // A 100 ms beep inside a 1 s period is easy to miss, so the label latches
  // "on" for a moment after each tone. Display only — the simulation itself
  // still reports the exact buzzer state.
  const [buzzerShown, setBuzzerShown] = useState(false);
  const buzzerHold = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!buzzerOn) {
      return;
    }
    setBuzzerShown(true);
    if (buzzerHold.current) {
      clearTimeout(buzzerHold.current);
    }
    buzzerHold.current = setTimeout(() => setBuzzerShown(false), 320);
  }, [buzzerOn]);

  useEffect(
    () => () => {
      if (buzzerHold.current) {
        clearTimeout(buzzerHold.current);
      }
    },
    []
  );

  const brightnessOf = (part: SimPart) => {
    if (!part.pin) {
      return 1;
    }
    const analog = analogPins[part.pin];
    if (typeof analog === "number") {
      return Math.max(0.12, analog / 255);
    }
    return (pinStates[part.pin] ?? 0) > 0 ? 1 : 0.12;
  };

  return (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2>
          <i className="fas fa-bolt" /> {t("workbench.simStage")}
        </h2>
        <span className={styles.statusPill} data-running={running ? "true" : "false"}>
          <i className={running ? "fas fa-circle fa-pulse" : "fas fa-circle"} />
          {running ? t("workbench.running") : t("workbench.idle")}
        </span>
      </div>

      <div className={styles.stage}>
        <div className={styles.stageRail}>
          <i className="fas fa-plug" />
          <span>5V / GND</span>
        </div>
        <div className={styles.stageParts}>
          {parts.map((part, index) => {
            const key = `${part.type}-${part.pin ?? "none"}-${index}`;
            if (part.type === "led") {
              return (
                <div key={key} className={styles.stageItem}>
                  <div
                    className={styles.ledLamp}
                    style={{ filter: `brightness(${brightnessOf(part)}) saturate(1.2)` }}
                  />
                  <span>{part.label}</span>
                  <small>{part.pin}</small>
                </div>
              );
            }
            if (part.type === "button") {
              const pin = part.pin ?? "";
              const pressed = (inputs[pin] ?? 0) > 0;
              return (
                <div key={key} className={styles.stageItem}>
                  <button
                    type="button"
                    className={pressed ? styles.stageButtonOn : styles.stageButton}
                    aria-pressed={pressed}
                    onClick={() => onInputChange(pin, pressed ? 0 : 1)}
                  >
                    <i className="fas fa-hand-pointer" />
                  </button>
                  <span>{part.label}</span>
                  <small>{pressed ? t("workbench.pressed") : t("workbench.released")}</small>
                </div>
              );
            }
            if (part.type === "slider") {
              const pin = part.pin ?? "";
              const value = inputs[pin] ?? 512;
              return (
                <div key={key} className={styles.stageItem}>
                  <i className={`fas fa-compress-arrows-alt ${styles.stageKnobIcon}`} />
                  <input
                    type="range"
                    min={0}
                    max={1023}
                    value={value}
                    className={styles.stageSlider}
                    aria-label={part.label}
                    onChange={(event) => onInputChange(pin, Number(event.target.value))}
                  />
                  <span>{part.label}</span>
                  <small>{value}</small>
                </div>
              );
            }
            if (part.type === "buzzer") {
              return (
                <div key={key} className={styles.stageItem}>
                  <i
                    className={`fas fa-volume-up ${buzzerShown ? styles.buzzerOn : styles.buzzerOff}`}
                  />
                  <span>{part.label}</span>
                  <small>{buzzerShown ? t("workbench.buzzerOn") : t("workbench.buzzerOff")}</small>
                </div>
              );
            }
            if (part.type === "rgb") {
              const color = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
              return (
                <div key={key} className={styles.stageItem}>
                  <span className={styles.rgbLamp} style={{ background: color }} />
                  <span>{part.label}</span>
                  <small>{t("workbench.rgbValue", rgb)}</small>
                </div>
              );
            }
            if (part.type === "screen") {
              return (
                <div key={key} className={styles.stageItem}>
                  <div className={styles.stageScreen}>
                    {serialLines.length > 0 ? serialLines[serialLines.length - 1] : "---"}
                  </div>
                  <span>{part.label}</span>
                  <small>{part.pin ?? "UART"}</small>
                </div>
              );
            }
            return (
              <div key={key} className={styles.stageItem}>
                <i className={`fas fa-grip-lines-vertical ${styles.stageResistor}`} />
                <span>{part.label}</span>
                <small>220 Ohm</small>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
