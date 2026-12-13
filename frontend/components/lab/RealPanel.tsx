"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "../../lib/i18n/useT";
import {
  connectRealboard,
  serialSupported,
  type RealboardConnection,
  type RealboardStatus
} from "../../lib/lab/realboard";
import styles from "../../styles/lab.module.css";

const MAX_LINES = 300;

interface RealPanelProps {
  code: string;
  boardKind: "uno" | "kzb";
}

export function RealPanel({ code, boardKind }: RealPanelProps) {
  const t = useT("lab");
  const [supported, setSupported] = useState(true);
  const [status, setStatus] = useState<RealboardStatus>("disconnected");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [baud, setBaud] = useState(9600);
  const [lines, setLines] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const connectionRef = useRef<RealboardConnection | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSupported(serialSupported());
    const connection = connectionRef.current;
    return () => {
      void connection?.disconnect();
      connectionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [lines]);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleConnect = async () => {
    setErrorText(null);
    setStatus("connecting");
    try {
      connectionRef.current = await connectRealboard(baud, {
        onLine: (line) => {
          setLines((previous) => [...previous.slice(-(MAX_LINES - 1)), line]);
        },
        onStatus: (next, detail) => {
          setStatus(next);
          if (next === "error" && detail) {
            setErrorText(detail);
          }
        }
      });
    } catch (error) {
      setStatus("disconnected");
      if (error instanceof DOMException && error.name === "NotFoundError") {
        return; // User cancelled the port picker — not an error.
      }
      setErrorText(String(error));
    }
  };

  const handleDisconnect = async () => {
    const connection = connectionRef.current;
    connectionRef.current = null;
    await connection?.disconnect();
    setStatus("disconnected");
  };

  const handleCopy = async () => {
    try {
      // Clipboard can hang indefinitely in some environments (headless, kiosk);
      // race against a timeout so the UI always gets feedback.
      await Promise.race([
        navigator.clipboard.writeText(code),
        new Promise((_, reject) => window.setTimeout(() => reject(new Error("clipboard-timeout")), 1500))
      ]);
      setCopied(true);
    } catch {
      setErrorText(t("workbench.realCopyFail"));
    }
  };

  return (
    <div className={styles.realPanel}>
      {!supported ? (
        <p className={styles.realWarn}>
          <i className="fas fa-triangle-exclamation" /> {t("workbench.realUnsupported")}
        </p>
      ) : (
        <div className={styles.realToolbar}>
          <label className={styles.realBaud}>
            {t("workbench.realBaudLabel")}
            <select
              value={baud}
              onChange={(event) => setBaud(Number(event.target.value))}
              disabled={status === "connected"}
            >
              <option value={9600}>9600</option>
              <option value={115200}>115200</option>
            </select>
          </label>
          {status === "connected" ? (
            <>
              <span className={styles.realChipOn}>
                <i className="fas fa-link" /> {t("workbench.realConnected")}
              </span>
              <button
                type="button"
                className={styles.softButton}
                onClick={() => void connectionRef.current?.reset()}
              >
                <i className="fas fa-rotate-right" /> {t("workbench.realReset")}
              </button>
              <button
                type="button"
                className={styles.softButton}
                onClick={() => void handleDisconnect()}
              >
                {t("workbench.realDisconnect")}
              </button>
            </>
          ) : (
            <>
              <span className={styles.realChipOff}>
                <i className="fas fa-plug" /> {t("workbench.realDisconnected")}
              </span>
              <button
                type="button"
                className={styles.runButton}
                onClick={() => void handleConnect()}
                disabled={status === "connecting"}
              >
                <i className="fas fa-usb" />
                {status === "connecting" ? t("workbench.realConnecting") : t("workbench.realConnect")}
              </button>
            </>
          )}
          <button type="button" className={styles.softButton} onClick={() => setLines([])}>
            {t("workbench.realClear")}
          </button>
        </div>
      )}
      {errorText ? (
        <p className={styles.realError}>
          <i className="fas fa-triangle-exclamation" /> {errorText}
        </p>
      ) : null}
      <div className={styles.serial}>
        <div className={styles.serialHead}>
          <i className="fas fa-terminal" /> {t("workbench.realMonitorTitle")}
        </div>
        <div className={styles.serialBody} ref={bodyRef}>
          {lines.length === 0 ? (
            <span className={styles.serialEmpty}>{t("workbench.realMonitorEmpty")}</span>
          ) : (
            lines.map((line, index) => (
              <div key={`${index}-${line}`} className={styles.serialLine}>
                <span className={styles.serialPrefix}>&gt;</span> {line}
              </div>
            ))
          )}
        </div>
      </div>
      <div className={styles.realGuide}>
        <h3>
          <i className="fas fa-list-ol" /> {t("workbench.realGuideTitle")}
        </h3>
        <ol className={styles.realGuideList}>
          <li>
            {t("workbench.realGuideStep1")}
            <button type="button" className={styles.softButton} onClick={() => void handleCopy()}>
              <i className={copied ? "fas fa-check" : "fas fa-copy"} />
              {copied ? t("workbench.realCopied") : t("workbench.realCopyCode")}
            </button>
          </li>
          <li>{boardKind === "kzb" ? t("workbench.realGuideStep2Kzb") : t("workbench.realGuideStep2Uno")}</li>
          <li>{t("workbench.realGuideStep3")}</li>
          <li>{t("workbench.realGuideStep4")}</li>
          <li>{t("workbench.realGuideStep5")}</li>
        </ol>
        <p className={styles.realNote}>{t("workbench.realPortExclusive")}</p>
      </div>
    </div>
  );
}
