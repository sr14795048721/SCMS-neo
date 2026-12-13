"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useT } from "../../lib/i18n/useT";
import styles from "../../styles/lab.module.css";

interface LabShellProps {
  children: ReactNode;
  crumb?: string;
}

export function LabShell({ children, crumb }: LabShellProps) {
  const t = useT("lab");

  return (
    <main className={styles.shell}>
      <header className={styles.shellHeader}>
        <div className={styles.shellHeaderInner}>
          <Link href="/lab" className={styles.shellBrand}>
            <span className={styles.shellMark}>
              <i className="fas fa-microchip" />
            </span>
            <span className={styles.shellBrandText}>
              <strong>{t("home.title")}</strong>
              <small>{t("home.eyebrow")}</small>
            </span>
          </Link>
          <nav className={styles.shellNav}>
            <Link href="/lab">{t("nav.home")}</Link>
            <Link href="/lab/teacher">{t("nav.teacher")}</Link>
            <a href="/">{t("nav.back")}</a>
          </nav>
        </div>
      </header>
      {crumb ? (
        <div className={styles.crumbBar}>
          <div className={styles.crumbInner}>
            <Link href="/lab">{t("nav.home")}</Link>
            <i className="fas fa-chevron-right" />
            <span>{crumb}</span>
          </div>
        </div>
      ) : null}
      {children}
    </main>
  );
}
