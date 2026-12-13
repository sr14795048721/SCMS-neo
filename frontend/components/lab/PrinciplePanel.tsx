"use client";

import { useState } from "react";
import { useT } from "../../lib/i18n/useT";
import type { CoursePrinciple } from "../../lib/lab/types";
import styles from "../../styles/lab.module.css";

/* Animated "principle" explainer + a datasheet-style fact table.
   Diagram labels come from i18n; per-course numbers come from courses.json. */

const RESISTOR_FILL = "var(--lab-line)";
const WIRE_LOW = "var(--lab-muted)";
const WIRE_HIGH = "var(--lab-accent-2)";

function PullupDiagram() {
  const t = useT("lab");
  const [pressed, setPressed] = useState(false);
  const pinHigh = !pressed;

  return (
    <div className={styles.principleStage}>
      <svg viewBox="0 0 520 150" role="img" aria-label={t("workbench.prPullupAria")}>
        <title>{t("workbench.prPullupAria")}</title>
        {/* 5V rail */}
        <line x1="40" y1="30" x2="480" y2="30" stroke={WIRE_HIGH} strokeWidth="2" />
        <text x="40" y="20" fontSize="12" fill="var(--lab-ink)">5V</text>
        {/* pull-up resistor */}
        <rect x="120" y="22" width="52" height="16" rx="4" fill={RESISTOR_FILL} stroke="var(--lab-line)" strokeWidth="0.5" />
        <text x="146" y="58" fontSize="11" fill="var(--lab-muted)" textAnchor="middle">20–50kΩ</text>
        <text x="146" y="74" fontSize="11" fill="var(--lab-muted)" textAnchor="middle">{t("workbench.prPullupResistor")}</text>
        {/* D2 node */}
        <line x1="172" y1="30" x2="300" y2="30" stroke={pinHigh ? WIRE_HIGH : WIRE_LOW} strokeWidth="2" />
        <circle cx="260" cy="30" r="6" fill="var(--lab-bg)" stroke={pinHigh ? WIRE_HIGH : WIRE_LOW} strokeWidth="2" />
        <text x="260" y="16" fontSize="12" fill="var(--lab-ink)" textAnchor="middle">D2</text>
        <text x="260" y="58" fontSize="13" fill={pinHigh ? WIRE_HIGH : WIRE_LOW} textAnchor="middle" fontWeight="500">
          {pinHigh ? "5V · 1" : "0V · 0"}
        </text>
        {/* button to GND */}
        <line x1="300" y1="30" x2="330" y2="30" stroke="var(--lab-line)" strokeWidth="2" />
        <circle cx="330" cy="30" r="3.5" fill="var(--lab-ink)" />
        <circle cx="390" cy="30" r="3.5" fill="var(--lab-ink)" />
        {pressed ? (
          <line x1="330" y1="30" x2="390" y2="30" stroke="var(--lab-ink)" strokeWidth="2.5" />
        ) : (
          <line x1="330" y1="24" x2="390" y2="36" stroke="var(--lab-ink)" strokeWidth="2.5" />
        )}
        <text x="360" y="58" fontSize="11" fill="var(--lab-muted)" textAnchor="middle">{t("workbench.prPullupButton")}</text>
        <line x1="390" y1="30" x2="420" y2="30" stroke={pressed ? "var(--lab-ink)" : WIRE_LOW} strokeWidth="2" opacity={pressed ? 1 : 0.45} />
        {/* GND symbol */}
        <line x1="420" y1="30" x2="420" y2="44" stroke="var(--lab-ink)" strokeWidth="2" />
        <line x1="406" y1="44" x2="434" y2="44" stroke="var(--lab-ink)" strokeWidth="2" />
        <line x1="411" y1="50" x2="429" y2="50" stroke="var(--lab-ink)" strokeWidth="1.5" />
        <line x1="416" y1="56" x2="424" y2="56" stroke="var(--lab-ink)" strokeWidth="1" />
        <text x="446" y="50" fontSize="11" fill="var(--lab-muted)">GND</text>
        {/* linked LED on D13 */}
        <line x1="260" y1="30" x2="260" y2="96" stroke={WIRE_LOW} strokeWidth="1.5" strokeDasharray="3 3" />
        <circle cx="260" cy="112" r="12" fill={pinHigh ? "var(--lab-line)" : "#eab308"} opacity={pinHigh ? 0.35 : 0.95} stroke="var(--lab-line)" strokeWidth="0.5" />
        <text x="284" y="110" fontSize="12" fill="var(--lab-ink)">D13</text>
        <text x="284" y="126" fontSize="11" fill="var(--lab-muted)">
          {pinHigh ? t("workbench.prPullupLedOff") : t("workbench.prPullupLedOn")}
        </text>
      </svg>
      <p className={styles.principleNote}>
        {pinHigh ? t("workbench.prPullupNoteOpen") : t("workbench.prPullupNotePress")}
      </p>
      <div className={styles.principleControls}>
        <button
          type="button"
          className={pressed ? styles.softButton : styles.runButton}
          onMouseDown={() => setPressed(true)}
          onMouseUp={() => setPressed(false)}
          onMouseLeave={() => setPressed(false)}
          onTouchStart={() => setPressed(true)}
          onTouchEnd={() => setPressed(false)}
        >
          {t("workbench.prPullupHold")}
        </button>
      </div>
    </div>
  );
}

function AdcPwmDiagram() {
  const t = useT("lab");
  const [knob, setKnob] = useState(50);
  const count = Math.round((knob / 100) * 1023);
  const volts = ((knob / 100) * 5).toFixed(1);
  const duty = Math.round(count / 4);

  const period = 120;
  const cycles = 4;
  const waveWidth = period * cycles;
  const highWidth = Math.max(4, (duty / 255) * period);

  return (
    <div className={styles.principleStage}>
      <div className={styles.principleKnobRow}>
        <label className={styles.principleKnobLabel}>{t("workbench.prAdcKnob")}</label>
        <input
          type="range"
          min={0}
          max={100}
          value={knob}
          onChange={(event) => setKnob(Number(event.target.value))}
          aria-label={t("workbench.prAdcKnob")}
        />
        <span className={styles.principleMetric}>{knob}%</span>
      </div>
      <svg viewBox="0 0 520 190" role="img" aria-label={t("workbench.prAdcPwmAria")}>
        <title>{t("workbench.prAdcPwmAria")}</title>
        {/* ADC gauge */}
        <text x="40" y="30" fontSize="12" fill="var(--lab-ink)">{t("workbench.prAdcTitle")}</text>
        <line x1="40" y1="52" x2="220" y2="52" stroke="var(--lab-line)" strokeWidth="8" strokeLinecap="round" />
        <line x1="40" y1="52" x2={40 + 180 * (count / 1023)} y2="52" stroke="var(--lab-accent)" strokeWidth="8" strokeLinecap="round" />
        <text x="40" y="76" fontSize="11" fill="var(--lab-muted)">0V</text>
        <text x="220" y="76" fontSize="11" fill="var(--lab-muted)" textAnchor="end">5V</text>
        <text x="130" y="76" fontSize="13" fill="var(--lab-ink)" textAnchor="middle" fontWeight="500">
          {volts}V → {count}
        </text>
        {/* duty gauge */}
        <text x="300" y="30" fontSize="12" fill="var(--lab-ink)">{t("workbench.prPwmTitle")}</text>
        <line x1="300" y1="52" x2="480" y2="52" stroke="var(--lab-line)" strokeWidth="8" strokeLinecap="round" />
        <line x1="300" y1="52" x2={300 + 180 * (duty / 255)} y2="52" stroke="var(--lab-green)" strokeWidth="8" strokeLinecap="round" />
        <text x="300" y="76" fontSize="11" fill="var(--lab-muted)">0</text>
        <text x="480" y="76" fontSize="11" fill="var(--lab-muted)" textAnchor="end">255</text>
        <text x="390" y="76" fontSize="13" fill="var(--lab-ink)" textAnchor="middle" fontWeight="500">
          {duty} / 255
        </text>
        {/* PWM waveform */}
        <text x="40" y="112" fontSize="12" fill="var(--lab-ink)">{t("workbench.prPwmWave")}</text>
        <clipPath id="pwmClip">
          <rect x="40" y="120" width="440" height="52" rx="6" />
        </clipPath>
        <g clipPath="url(#pwmClip)">
          <rect x="40" y="120" width="440" height="52" fill="var(--lab-bg)" />
          <g className={styles.principleWaveShift}>
            {Array.from({ length: cycles + 1 }).map((_, i) => {
              const x0 = 40 + i * period;
              return (
                <g key={i}>
                  <rect x={x0} y={122} width={highWidth} height={48} fill="#eab308" opacity="0.85" />
                  <rect x={x0 + highWidth} y={122} width={Math.max(2, period - highWidth)} height={48} fill="var(--lab-bg)" />
                </g>
              );
            })}
          </g>
        </g>
        <rect x="40" y="120" width="440" height="52" fill="none" stroke="var(--lab-line)" strokeWidth="0.5" rx="6" />
        {/* brightness lamp */}
        <circle cx="470" cy="146" r="16" fill="#eab308" opacity={0.15 + 0.8 * (duty / 255)} stroke="var(--lab-line)" strokeWidth="0.5" />
        <text x="470" y="186" fontSize="11" fill="var(--lab-muted)" textAnchor="middle">D9</text>
      </svg>
      <p className={styles.principleNote}>{t("workbench.prAdcNote")}</p>
    </div>
  );
}

function ResistorDiagram() {
  const t = useT("lab");
  const presets = [100, 220, 1000];
  const [ohms, setOhms] = useState(220);
  const V_F = 2;
  const ma = ((5 - V_F) / ohms) * 1000;
  const over = ma > 20;
  const dim = ma < 5;
  const glow = Math.max(0.18, Math.min(1, ma / 16));

  return (
    <div className={styles.principleStage}>
      <div className={styles.principleKnobRow}>
        <label className={styles.principleKnobLabel}>{t("workbench.prResPick")}</label>
        {presets.map((value) => (
          <button
            key={value}
            type="button"
            className={ohms === value ? styles.runButton : styles.softButton}
            onClick={() => setOhms(value)}
          >
            {value >= 1000 ? `${value / 1000}kΩ` : `${value}Ω`}
          </button>
        ))}
        <span className={styles.principleMetric}>
          {t("workbench.prResCurrent", { ma: ma.toFixed(1) })}
        </span>
      </div>
      <svg viewBox="0 0 520 150" role="img" aria-label={t("workbench.prResAria")}>
        <title>{t("workbench.prResAria")}</title>
        {/* 5V rail to resistor */}
        <line x1="40" y1="40" x2="110" y2="40" stroke={WIRE_HIGH} strokeWidth="2" />
        <text x="40" y="26" fontSize="12" fill="var(--lab-ink)">5V</text>
        {/* resistor */}
        <rect x="110" y="32" width="64" height="16" rx="4" fill={RESISTOR_FILL} stroke="var(--lab-line)" strokeWidth="0.5" />
        <text x="142" y="24" fontSize="12" fill="var(--lab-ink)" textAnchor="middle">
          {ohms >= 1000 ? `${ohms / 1000}kΩ` : `${ohms}Ω`}
        </text>
        <text x="142" y="70" fontSize="11" fill="var(--lab-muted)" textAnchor="middle">
          {t("workbench.prResLimit")}
        </text>
        {/* resistor to LED */}
        <line x1="174" y1="40" x2="260" y2="40" stroke={over ? "var(--lab-accent-2)" : WIRE_HIGH} strokeWidth="2" />
        {/* LED: triangle + bar */}
        <polygon points="260,24 260,56 292,40" fill={over ? "#eab308" : "#f5a623"} opacity={glow} stroke="var(--lab-line)" strokeWidth="0.5" />
        <line x1="292" y1="24" x2="292" y2="56" stroke="var(--lab-ink)" strokeWidth="2.5" />
        {/* glow halo */}
        <circle cx="276" cy="40" r="22" fill="#f5a623" opacity={glow * 0.22} />
        <text x="276" y="80" fontSize="12" fill="var(--lab-ink)" textAnchor="middle">
          {t("workbench.prResLed")}
        </text>
        <text x="276" y="96" fontSize="11" fill="var(--lab-muted)" textAnchor="middle">
          {t("workbench.prResForward", { v: V_F })}
        </text>
        {/* LED to GND */}
        <line x1="292" y1="40" x2="400" y2="40" stroke={WIRE_LOW} strokeWidth="2" />
        <line x1="400" y1="40" x2="400" y2="54" stroke="var(--lab-ink)" strokeWidth="2" />
        <line x1="386" y1="54" x2="414" y2="54" stroke="var(--lab-ink)" strokeWidth="2" />
        <line x1="391" y1="60" x2="409" y2="60" stroke="var(--lab-ink)" strokeWidth="1.5" />
        <line x1="396" y1="66" x2="404" y2="66" stroke="var(--lab-ink)" strokeWidth="1" />
        <text x="426" y="60" fontSize="11" fill="var(--lab-muted)">GND</text>
        {/* ohm's law formula */}
        <text x="40" y="126" fontSize="13" fill="var(--lab-ink)" fontWeight="500">
          {t("workbench.prResFormula")}
        </text>
        <text x="40" y="146" fontSize="13" fill={over ? "var(--lab-accent-2)" : "var(--lab-ink)"}>
          I = (5V − {V_F}V) ÷ {ohms}Ω = {ma.toFixed(1)} mA
        </text>
        <text x="300" y="146" fontSize="12" fill={over ? "var(--lab-accent-2)" : dim ? "var(--lab-muted)" : "var(--lab-green)"}>
          {over ? t("workbench.prResOver") : dim ? t("workbench.prResDim") : t("workbench.prResGood")}
        </text>
      </svg>
      <p className={styles.principleNote}>
        {over ? t("workbench.prResNoteOver") : dim ? t("workbench.prResNoteDim") : t("workbench.prResNoteGood")}
      </p>
    </div>
  );
}

const BUZZ_FREQS = [500, 1000, 2000];

function BuzzerDiagram() {
  const t = useT("lab");
  const [powered, setPowered] = useState(true);
  const [passive, setPassive] = useState(false);
  const [freq, setFreq] = useState(1000);
  const beeping = powered && (passive ? freq > 0 : true);

  const waveWidth = 400;
  const cycles = passive ? (freq === 500 ? 6 : freq === 1000 ? 12 : 24) : 10;
  const step = waveWidth / cycles;

  const path = (() => {
    let d = `M 60 168`;
    if (beeping) {
      for (let i = 0; i < cycles; i++) {
        const x = 60 + i * step;
        d += ` L ${x + step / 4} 138 L ${x + step / 2} 168 L ${x + (step * 3) / 4} 198 L ${x + step} 168`;
      }
    } else {
      d += ` L 460 168`;
    }
    return d;
  })();

  return (
    <div className={styles.principleStage}>
      <div className={styles.principleKnobRow}>
        <button
          type="button"
          className={powered ? styles.runButton : styles.softButton}
          onClick={() => setPowered(!powered)}
        >
          {t("workbench.prBuzPower")}
        </button>
        <button
          type="button"
          className={passive ? styles.softButton : styles.runButton}
          onClick={() => setPassive(false)}
        >
          {t("workbench.prBuzActive")}
        </button>
        <button
          type="button"
          className={passive ? styles.runButton : styles.softButton}
          onClick={() => setPassive(true)}
        >
          {t("workbench.prBuzPassive")}
        </button>
        {passive
          ? BUZZ_FREQS.map((value) => (
              <button
                key={value}
                type="button"
                className={passive && freq === value ? styles.runButton : styles.softButton}
                onClick={() => setFreq(value)}
              >
                {value >= 1000 ? `${value / 1000}kHz` : `${value}Hz`}
              </button>
            ))
          : null}
      </div>
      <svg viewBox="0 0 520 230" role="img" aria-label={t("workbench.prBuzAria")}>
        <title>{t("workbench.prBuzAria")}</title>
        {/* D9 pin and wires */}
        <circle cx="60" cy="40" r="6" fill="var(--lab-bg)" stroke={powered ? WIRE_HIGH : WIRE_LOW} strokeWidth="2" />
        <text x="60" y="24" fontSize="12" fill="var(--lab-ink)" textAnchor="middle">D9</text>
        <line x1="66" y1="40" x2="150" y2="40" stroke={powered ? WIRE_HIGH : WIRE_LOW} strokeWidth="2" />
        {/* buzzer body */}
        <circle cx="180" cy="40" r="26" fill="var(--lab-bg)" stroke="var(--lab-ink)" strokeWidth="2" />
        <circle cx="180" cy="40" r="10" fill="var(--lab-ink)" opacity="0.55" />
        <text x="152" y="14" fontSize="12" fill={powered ? WIRE_HIGH : "var(--lab-muted)"}>+</text>
        <text x="214" y="14" fontSize="12" fill="var(--lab-muted)">−</text>
        <text x="180" y="92" fontSize="12" fill="var(--lab-ink)" textAnchor="middle">
          {passive ? t("workbench.prBuzPassiveName") : t("workbench.prBuzActiveName")}
        </text>
        {/* GND wire */}
        <line x1="206" y1="40" x2="290" y2="40" stroke={WIRE_LOW} strokeWidth="2" />
        <line x1="290" y1="40" x2="290" y2="54" stroke="var(--lab-ink)" strokeWidth="2" />
        <line x1="276" y1="54" x2="304" y2="54" stroke="var(--lab-ink)" strokeWidth="2" />
        <line x1="281" y1="60" x2="299" y2="60" stroke="var(--lab-ink)" strokeWidth="1.5" />
        <line x1="286" y1="66" x2="294" y2="66" stroke="var(--lab-ink)" strokeWidth="1" />
        <text x="316" y="60" fontSize="11" fill="var(--lab-muted)">GND</text>
        {/* sound waves */}
        {beeping
          ? [0, 1, 2].map((i) => (
              <path
                key={i}
                d={`M ${230 + i * 16} ${28 - i * 6} q 10 12 0 24`}
                fill="none"
                stroke="var(--lab-accent)"
                strokeWidth="2"
                opacity={0.9 - i * 0.25}
              />
            ))
          : null}
        <text x="300" y="46" fontSize="13" fill={beeping ? "var(--lab-accent)" : "var(--lab-muted)"} fontWeight="500">
          {beeping ? (passive ? t("workbench.prBuzTone", { freq: freq >= 1000 ? `${freq / 1000}k` : freq }) : t("workbench.prBuzBeep")) : t("workbench.prBuzSilent")}
        </text>
        {/* waveform strip */}
        <text x="40" y="128" fontSize="12" fill="var(--lab-ink)">{t("workbench.prBuzWave")}</text>
        <rect x="60" y="140" width="400" height="56" rx="6" fill="var(--lab-bg)" stroke="var(--lab-line)" strokeWidth="0.5" />
        <line x1="60" y1="168" x2="460" y2="168" stroke="var(--lab-line)" strokeWidth="0.5" opacity="0.5" />
        <path d={path} fill="none" stroke={beeping ? "var(--lab-accent)" : WIRE_LOW} strokeWidth="1.8" opacity={beeping ? 1 : 0.5} />
        <text x="470" y="172" fontSize="11" fill="var(--lab-muted)">
          {beeping && passive ? t("workbench.prBuzFreqLabel") : ""}
        </text>
      </svg>
      <p className={styles.principleNote}>
        {passive ? t("workbench.prBuzNotePassive") : t("workbench.prBuzNoteActive")}
      </p>
    </div>
  );
}

export function PrinciplePanel({ principle }: { principle: CoursePrinciple }) {
  const t = useT("lab");

  return (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2>
          <i className="fas fa-wave-square" /> {t("workbench.principleTitle")}
        </h2>
      </div>
      {principle.kind === "pullup" ? <PullupDiagram /> : null}
      {principle.kind === "adcpwm" ? <AdcPwmDiagram /> : null}
      {principle.kind === "resistor" ? <ResistorDiagram /> : null}
      {principle.kind === "buzzer" ? <BuzzerDiagram /> : null}
      <table className={styles.wiringTable}>
        <thead>
          <tr>
            <th>{t("workbench.prFactItem")}</th>
            <th>{t("workbench.prFactValue")}</th>
            <th>{t("workbench.prFactNote")}</th>
          </tr>
        </thead>
        <tbody>
          {principle.facts.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
