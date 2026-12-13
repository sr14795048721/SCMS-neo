"use client";

import { createElement, useEffect } from "react";
import { useT } from "../../lib/i18n/useT";

const TOP_BAR_SCRIPT = "/scms/shell/scms-topbar.js";

let topBarLoader: Promise<void> | null = null;

function loadTopBar(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }
  if (window.customElements?.get("scms-topbar")) {
    return Promise.resolve();
  }
  if (!topBarLoader) {
    topBarLoader = new Promise<void>((resolve) => {
      const script = document.createElement("script");
      script.type = "module";
      script.src = TOP_BAR_SCRIPT;
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.head.appendChild(script);
    });
  }
  return topBarLoader;
}

type GlobalTopBarProps = {
  active?: "home" | "course" | "material";
  userName?: string;
  roleLabel?: string;
  showCourse?: boolean;
  showMaterial?: boolean;
};

/**
 * React wrapper around the shared <scms-topbar> Web Component so SCMS pages
 * render exactly the same strip as the Django and Vue subsystems.
 */
export function GlobalTopBar({
  active = "home",
  userName,
  roleLabel,
  showCourse,
  showMaterial
}: GlobalTopBarProps) {
  const t = useT("portal");

  useEffect(() => {
    void loadTopBar();
  }, []);

  return createElement("scms-topbar", {
    "brand-label": "SCMS",
    "nav-label": t("shell.navLabel"),
    "home-url": "/scms",
    "home-label": t("shell.home"),
    // i18n-allow: subsystem entries go through the SSO bridge so a one-time
    // ticket is issued automatically; the bare subsystem path lacks a ticket
    // and gets bounced to the subsystem's own login page.
    "course-url": "/scms/sso/bridge?target=course",
    "course-label": t("shell.course"),
    "material-url": "/scms/sso/bridge?target=material",
    "material-label": t("shell.material"),
    "logout-label": t("shell.logout"),
    active,
    "show-course": showCourse ? "" : undefined,
    "show-material": showMaterial ? "" : undefined,
    "user-name": userName,
    "role-label": roleLabel
  });
}
