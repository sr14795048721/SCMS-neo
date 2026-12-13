"use client";

import { useRef, type KeyboardEvent, type UIEvent } from "react";
import { useT } from "../../lib/i18n/useT";
import styles from "../../styles/lab.module.css";

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  errorLine?: number;
  readOnly?: boolean;
}

export function CodeEditor({ value, onChange, errorLine, readOnly = false }: CodeEditorProps) {
  const t = useT("lab");
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const lines = value.split("\n");

  const handleScroll = (event: UIEvent<HTMLTextAreaElement>) => {
    if (gutterRef.current) {
      gutterRef.current.scrollTop = event.currentTarget.scrollTop;
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Tab") {
      return;
    }
    event.preventDefault();
    const element = event.currentTarget;
    const start = element.selectionStart;
    const end = element.selectionEnd;
    const nextValue = `${value.slice(0, start)}  ${value.slice(end)}`;
    onChange(nextValue);
    requestAnimationFrame(() => {
      element.selectionStart = start + 2;
      element.selectionEnd = start + 2;
    });
  };

  return (
    <div className={styles.editor}>
      <div className={styles.editorGutter} ref={gutterRef}>
        {lines.map((_, index) => (
          <div
            key={index}
            className={errorLine === index + 1 ? styles.editorLineError : styles.editorLineNo}
          >
            {index + 1}
          </div>
        ))}
      </div>
      <textarea
        className={styles.editorArea}
        value={value}
        readOnly={readOnly}
        spellCheck={false}
        placeholder={t("workbench.codePlaceholder")}
        onChange={(event) => onChange(event.target.value)}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
      />
    </div>
  );
}
