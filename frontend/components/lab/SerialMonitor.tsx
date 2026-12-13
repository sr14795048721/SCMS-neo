"use client";

import { useT } from "../../lib/i18n/useT";
import type { SimError } from "../../lib/lab/sim/types";
import styles from "../../styles/lab.module.css";

interface SerialMonitorProps {
  lines: string[];
  error?: SimError;
}

export function SerialMonitor({ lines, error }: SerialMonitorProps) {
  const t = useT("lab");

  return (
    <div className={styles.serial}>
      <div className={styles.serialHead}>
        <i className="fas fa-terminal" /> {t("workbench.serialTitle")}
      </div>
      <div className={styles.serialBody}>
        {lines.length === 0 && !error ? (
          <span className={styles.serialEmpty}>{t("workbench.serialEmpty")}</span>
        ) : (
          lines.map((line, index) => (
            <div key={`${index}-${line}`} className={styles.serialLine}>
              <span className={styles.serialPrefix}>&gt;</span> {line}
            </div>
          ))
        )}
        {error ? (
          <div className={styles.serialError}>
            <strong>
              <i className="fas fa-triangle-exclamation" /> {t("workbench.errorTitle")} · {error.code}
            </strong>
            <span>{t("workbench.errorLine", { line: error.line })} · {error.detail}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
