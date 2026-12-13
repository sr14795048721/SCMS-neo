"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../lib/i18n/useT";
import styles from "../../styles/lab.module.css";

interface WiringExerciseProps {
  wiring: string[][];
}

interface Wire {
  key: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

export function WiringExercise({ wiring }: WiringExerciseProps) {
  const t = useT("lab");
  const leftItems = useMemo(
    () => shuffle(wiring.map((row, index) => ({ key: index, label: row[0], note: row[2] ?? "" }))),
    [wiring]
  );
  const rightItems = useMemo(
    () => shuffle(wiring.map((row, index) => ({ key: index, label: row[1] }))),
    [wiring]
  );

  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [connected, setConnected] = useState<number[]>([]);
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const [wires, setWires] = useState<Wire[]>([]);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const leftRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const rightRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const allKeys = useMemo(() => wiring.map((_, index) => index), [wiring]);
  const completed = allKeys.length > 0 && allKeys.every((key) => connected.includes(key));

  useEffect(() => {
    const measure = () => {
      const wrap = wrapRef.current;
      if (!wrap) {
        return;
      }
      const rect = wrap.getBoundingClientRect();
      const next: Wire[] = [];
      for (const key of connected) {
        const left = leftRefs.current[key];
        const right = rightRefs.current[key];
        if (!left || !right) {
          continue;
        }
        const leftRect = left.getBoundingClientRect();
        const rightRect = right.getBoundingClientRect();
        next.push({
          key,
          x1: leftRect.right - rect.left,
          y1: leftRect.top + leftRect.height / 2 - rect.top,
          x2: rightRect.left - rect.left,
          y2: rightRect.top + rightRect.height / 2 - rect.top
        });
      }
      setWires(next);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [connected]);

  const flashWrong = (key: string) => {
    setWrongKey(key);
    window.setTimeout(() => setWrongKey((current) => (current === key ? null : current)), 500);
  };

  const handleLeft = (key: number) => {
    if (connected.includes(key)) {
      return;
    }
    setSelectedLeft(key);
  };

  const handleRight = (key: number) => {
    if (selectedLeft === null) {
      return;
    }
    if (key === selectedLeft) {
      setConnected((previous) => [...previous, key]);
      setSelectedLeft(null);
      return;
    }
    flashWrong(`r${key}`);
    flashWrong(`l${selectedLeft}`);
    window.setTimeout(() => setSelectedLeft(null), 400);
  };

  const chipClass = (key: number, side: "l" | "r") => {
    if (wrongKey === `${side}${key}`) {
      return styles.wireChipWrong;
    }
    if (connected.includes(key)) {
      return styles.wireChipDone;
    }
    if (side === "l" && selectedLeft === key) {
      return styles.wireChipSelected;
    }
    return styles.wireChip;
  };

  return (
    <div className={styles.wireExercise}>
      <p className={styles.wireHint}>{t("workbench.wireHint")}</p>
      <div className={styles.wireBoard} ref={wrapRef}>
        <svg className={styles.wireSvg}>
          {wires.map((wire) => (
            <line
              key={wire.key}
              x1={wire.x1}
              y1={wire.y1}
              x2={wire.x2}
              y2={wire.y2}
              className={styles.wireLine}
            />
          ))}
        </svg>
        <div className={styles.wireColumn}>
          {leftItems.map((item) => (
            <button
              key={item.key}
              type="button"
              ref={(node) => {
                leftRefs.current[item.key] = node;
              }}
              className={chipClass(item.key, "l")}
              onClick={() => handleLeft(item.key)}
              disabled={connected.includes(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className={styles.wireChannel} />
        <div className={styles.wireColumn}>
          {rightItems.map((item) => (
            <button
              key={item.key}
              type="button"
              ref={(node) => {
                rightRefs.current[item.key] = node;
              }}
              className={chipClass(item.key, "r")}
              onClick={() => handleRight(item.key)}
              disabled={connected.includes(item.key) || selectedLeft === null}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {completed ? (
        <p className={styles.wireDone}>
          <i className="fas fa-circle-check" /> {t("workbench.wireDone")}
        </p>
      ) : null}
    </div>
  );
}
