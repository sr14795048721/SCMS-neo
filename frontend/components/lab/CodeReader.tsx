"use client";

import { useState } from "react";
import { useT } from "../../lib/i18n/useT";
import type { CodeExplain } from "../../lib/lab/types";
import styles from "../../styles/lab.module.css";

const KEYWORDS = new Set([
  "void",
  "int",
  "long",
  "float",
  "double",
  "bool",
  "char",
  "byte",
  "const",
  "unsigned",
  "if",
  "else",
  "for",
  "while",
  "return",
  "true",
  "false"
]);

const CONSTANTS = new Set(["HIGH", "LOW", "OUTPUT", "INPUT", "INPUT_PULLUP"]);

const BUILTINS = new Set([
  "pinMode",
  "digitalWrite",
  "digitalRead",
  "analogRead",
  "analogWrite",
  "delay",
  "millis",
  "tone",
  "noTone",
  "setup",
  "loop",
  "rgbWrite",
  "Serial",
  "begin",
  "print",
  "println"
]);

interface Token {
  text: string;
  cls: string | null;
}

const TOKEN_PATTERN = /(\/\/[^\n]*|"(?:[^"\\]|\\.)*"|\b[A-Za-z_]\w*\b|\b\d+\b)/g;

function tokenize(line: string): Token[] {
  const tokens: Token[] = [];
  let lastIndex = 0;
  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, start), cls: null });
    }
    const text = match[0];
    let cls: string | null = null;
    if (text.startsWith("//")) {
      cls = styles.readerComment;
    } else if (text.startsWith('"')) {
      cls = styles.readerString;
    } else if (/^\d+$/.test(text)) {
      cls = styles.readerNumber;
    } else if (KEYWORDS.has(text)) {
      cls = styles.readerKeyword;
    } else if (CONSTANTS.has(text)) {
      cls = styles.readerConstant;
    } else if (BUILTINS.has(text)) {
      cls = styles.readerBuiltin;
    }
    tokens.push({ text, cls });
    lastIndex = start + text.length;
  }
  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), cls: null });
  }
  return tokens;
}

interface CodeReaderProps {
  code: string;
  segments: CodeExplain[];
}

export function CodeReader({ code, segments }: CodeReaderProps) {
  const t = useT("lab");
  const [active, setActive] = useState<number | null>(0);
  const lines = code.split("\n");
  const activeSegment = active !== null ? segments[active] : null;
  const segmentForLine = (lineNumber: number): number | null => {
    const index = segments.findIndex(
      (segment) => lineNumber >= segment.lines[0] && lineNumber <= segment.lines[1]
    );
    return index >= 0 ? index : null;
  };

  return (
    <div className={styles.reader}>
      <p className={styles.readerHint}>{t("workbench.readerHint")}</p>
      <div className={styles.readerBody}>
        <div className={styles.readerCode}>
          {lines.map((line, index) => {
            const lineNumber = index + 1;
            const segmentIndex = segmentForLine(lineNumber);
            const isActive =
              activeSegment &&
              lineNumber >= activeSegment.lines[0] &&
              lineNumber <= activeSegment.lines[1];
            return (
              <div
                key={index}
                className={
                  isActive
                    ? styles.readerLineActive
                    : segmentIndex !== null
                      ? styles.readerLineClickable
                      : styles.readerLine
                }
                onClick={
                  segmentIndex !== null
                    ? () => setActive(segmentIndex)
                    : undefined
                }
                title={
                  segmentIndex !== null
                    ? segments[segmentIndex].title
                    : undefined
                }
              >
                <span className={styles.readerLineNo}>{lineNumber}</span>
                <code>
                  {tokenize(line).map((token, tokenIndex) =>
                    token.cls ? (
                      <span key={tokenIndex} className={token.cls}>
                        {token.text}
                      </span>
                    ) : (
                      <span key={tokenIndex}>{token.text}</span>
                    )
                  )}
                </code>
              </div>
            );
          })}
        </div>
        <div className={styles.readerSegments}>
          {segments.map((segment, index) => (
            <button
              key={index}
              type="button"
              className={active === index ? styles.readerSegActive : styles.readerSeg}
              onClick={() => setActive(active === index ? null : index)}
            >
              <span className={styles.readerSegHead}>
                <strong>{segment.title}</strong>
                <small>
                  L{segment.lines[0]}–L{segment.lines[1]}
                </small>
              </span>
              <p>{segment.text}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
