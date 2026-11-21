/**
 * SCMS shell top bar.
 *
 * A framework-agnostic Web Component shared by the Django course site and the
 * Vue material app, so both render the same navigation strip without sharing a
 * build pipeline. Shadow DOM keeps Bootstrap / Element Plus / antd styles out.
 *
 * The component performs no network requests. Visibility per role is decided by
 * the host page, which sets `show-course` / `show-material` before rendering.
 * Logging out only dispatches `scms-shell:logout`; each host keeps its own
 * logout mechanics (CSRF form for Django, token cleanup for Vue).
 */

const BRAND_COLOR = "#8B1A1A";

const template = (host) => {
  const active = host.getAttribute("active") || "home";
  const links = [];

  links.push(
    link(host.getAttribute("home-url") || "/scms", host.getAttribute("home-label") || "Workspace", active === "home")
  );
  if (host.hasAttribute("show-course")) {
    links.push(
      link(host.getAttribute("course-url") || "/scms/course/", host.getAttribute("course-label") || "Course", active === "course")
    );
  }
  if (host.hasAttribute("show-material")) {
    links.push(
      link(
        host.getAttribute("material-url") || "/scms/material/",
        host.getAttribute("material-label") || "Material",
        active === "material"
      )
    );
  }

  const userName = (host.getAttribute("user-name") || "").trim();
  const roleLabel = (host.getAttribute("role-label") || "").trim();
  const logoutLabel = host.getAttribute("logout-label") || "Sign out";

  return `
    <style>
      :host {
        display: block;
        --bar-height: 42px;
        --bar-surface: #ffffff;
        --bar-text: #1f2329;
        --bar-muted: #6b7280;
        --bar-border: #e5e7eb;
        --bar-hover: rgba(139, 26, 26, 0.08);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      }
      .bar {
        display: flex;
        align-items: center;
        gap: 16px;
        height: var(--bar-height);
        padding: 0 20px;
        box-sizing: border-box;
        background: var(--bar-surface);
        border-bottom: 1px solid var(--bar-border);
        color: var(--bar-text);
        font-size: 13px;
        line-height: 1;
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: var(--bar-text);
        text-decoration: none;
        font-weight: 600;
        letter-spacing: 0.02em;
        white-space: nowrap;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: ${BRAND_COLOR};
      }
      .divider {
        width: 1px;
        height: 18px;
        background: var(--bar-border);
      }
      nav {
        display: flex;
        align-items: center;
        gap: 4px;
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
      }
      a.nav-link {
        padding: 6px 10px;
        border-radius: 6px;
        color: var(--bar-muted);
        text-decoration: none;
        white-space: nowrap;
      }
      a.nav-link:hover {
        background: var(--bar-hover);
        color: var(--bar-text);
      }
      a.nav-link[aria-current="page"] {
        background: var(--bar-hover);
        color: ${BRAND_COLOR};
        font-weight: 600;
      }
      .account {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .user {
        color: var(--bar-text);
        font-weight: 500;
        max-width: 180px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .role {
        padding: 2px 6px;
        border-radius: 999px;
        border: 1px solid var(--bar-border);
        color: var(--bar-muted);
        font-size: 11px;
        white-space: nowrap;
      }
      button.logout {
        border: 0;
        background: transparent;
        color: var(--bar-muted);
        font: inherit;
        cursor: pointer;
        padding: 6px 8px;
        border-radius: 6px;
      }
      button.logout:hover {
        background: var(--bar-hover);
        color: ${BRAND_COLOR};
      }
      @media (max-width: 640px) {
        .bar { padding: 0 12px; gap: 10px; }
        .user, .role, .divider { display: none; }
      }
      @media (prefers-color-scheme: dark) {
        :host {
          --bar-surface: #1f2329;
          --bar-text: #f2f3f5;
          --bar-muted: #a9b0bb;
          --bar-border: #33383f;
          --bar-hover: rgba(255, 255, 255, 0.08);
        }
      }
    </style>
    <div class="bar" part="bar">
      <a class="brand" href="${escapeAttr(host.getAttribute("home-url") || "/scms")}">
        <span class="dot" aria-hidden="true"></span>
        <span>${escapeHtml(host.getAttribute("brand-label") || "SCMS")}</span>
      </a>
      <span class="divider" aria-hidden="true"></span>
      <nav aria-label="${escapeAttr(host.getAttribute("nav-label") || "Subsystems")}">
        ${links.join("")}
      </nav>
      ${
        userName
          ? `<span class="account">
               <span class="user" title="${escapeAttr(userName)}">${escapeHtml(userName)}</span>
               ${roleLabel ? `<span class="role">${escapeHtml(roleLabel)}</span>` : ""}
               <button class="logout" type="button">${escapeHtml(logoutLabel)}</button>
             </span>`
          : ""
      }
    </div>
  `;
};

function link(href, label, isActive) {
  return `<a class="nav-link" href="${escapeAttr(href)}"${isActive ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a>`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}

class ScmsTopBar extends HTMLElement {
  static get observedAttributes() {
    return [
      "brand-label",
      "home-url",
      "home-label",
      "course-url",
      "course-label",
      "material-url",
      "material-label",
      "active",
      "show-course",
      "show-material",
      "user-name",
      "role-label",
      "logout-label",
      "nav-label"
    ];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.render();
    this.shadowRoot.addEventListener("click", (event) => {
      const target = event.target;
      if (target instanceof Element && target.closest(".logout")) {
        this.dispatchEvent(
          new CustomEvent("scms-shell:logout", { bubbles: true, composed: true })
        );
      }
    });
  }

  attributeChangedCallback() {
    if (this.isConnected) {
      this.render();
    }
  }

  render() {
    this.shadowRoot.innerHTML = template(this);
  }
}

if (!customElements.get("scms-topbar")) {
  customElements.define("scms-topbar", ScmsTopBar);
}
