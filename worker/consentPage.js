import { SPONSOR_QR_DATA_URI } from "./sponsorQrData.js";

const GATE_SHARED_CSS = `
:root {
  color-scheme: light;
  --font-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "HarmonyOS Sans SC", "MiSans", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", "Segoe UI", sans-serif;
  --font-mono: "SFMono-Regular", ui-monospace, Consolas, "Liberation Mono", Menlo, monospace;
  --bg-page: #f3f5f9;
  --bg-card: #ffffff;
  --bg-inner: #f8fafc;
  --border-card: #e2e8f0;
  --border-strong: #cbd5e1;
  --text-primary: #0f172a;
  --text-secondary: #334155;
  --text-muted: #64748b;
  --blue-banner: linear-gradient(90deg, #0066b8 0%, #2563eb 100%);
  --blue-primary: #2563eb;
  --blue-hover: #1d4ed8;
  --blue-soft: #eff6ff;
  --blue-border: #bfdbfe;
  --btn-neutral-bg: #f1f5f9;
  --btn-neutral-hover: #e2e8f0;
  --btn-neutral-text: #334155;
  --danger: #dc2626;
  --danger-hover: #b91c1c;
  --danger-bg: #fef2f2;
  --danger-border: #fecaca;
  --amber-text: #b45309;
  --amber-bg: #fffbeb;
  --amber-border: #fde68a;
  --emerald-text: #047857;
  --emerald-bg: #ecfdf5;
  --emerald-border: #a7f3d0;
  --shadow-card: 0 12px 36px -6px rgba(15, 23, 42, 0.08), 0 2px 6px rgba(15, 23, 42, 0.04);
  --backdrop: rgba(15, 23, 42, 0.52);
}
[data-theme="dark"] {
  color-scheme: dark;
  --bg-page: #0b0f17;
  --bg-card: #121826;
  --bg-inner: #161f31;
  --border-card: #1f2a3d;
  --border-strong: #2c3c57;
  --text-primary: #f1f5f9;
  --text-secondary: #cbd5e1;
  --text-muted: #94a3b8;
  --blue-banner: linear-gradient(90deg, #0b2547 0%, #13396c 100%);
  --blue-primary: #3b82f6;
  --blue-hover: #2563eb;
  --blue-soft: rgba(59, 130, 246, 0.16);
  --blue-border: rgba(96, 165, 250, 0.34);
  --btn-neutral-bg: #1a2438;
  --btn-neutral-hover: #23304a;
  --btn-neutral-text: #e2e8f0;
  --danger: #ef4444;
  --danger-hover: #dc2626;
  --danger-bg: rgba(239, 68, 68, 0.13);
  --danger-border: rgba(248, 113, 113, 0.34);
  --amber-text: #fbbf24;
  --amber-bg: rgba(245, 158, 11, 0.14);
  --amber-border: rgba(251, 191, 36, 0.32);
  --emerald-text: #34d399;
  --emerald-bg: rgba(16, 185, 129, 0.15);
  --emerald-border: rgba(52, 211, 153, 0.34);
  --shadow-card: 0 20px 48px rgba(0, 0, 0, 0.5);
  --backdrop: rgba(3, 7, 18, 0.76);
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100vh;
  background: var(--bg-page);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}
.cap-trim {
  display: block;
  line-height: 1;
  text-box-trim: trim-both;
  text-box-edge: cap alphabetic;
}
.gate-topbar {
  width: 100%;
  background: var(--blue-banner);
  color: #fff;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}
.gate-topbar__inner {
  max-width: 960px;
  margin: 0 auto;
  height: 46px;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.gate-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1;
  min-width: 0;
}
.gate-brand__title {
  display: block;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.gate-ver {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 20px;
  padding: 0 8px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.18);
  border: 1px solid rgba(255, 255, 255, 0.38);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  text-box-trim: trim-both;
  text-box-edge: cap alphabetic;
  flex-shrink: 0;
}
.gate-topbar__actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.gate-theme-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0.5px 11px 0;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.42);
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  text-box-trim: trim-both;
  text-box-edge: cap alphabetic;
  cursor: pointer;
  white-space: nowrap;
  transition: background .15s;
}
.gate-theme-btn svg {
  display: block;
  flex-shrink: 0;
}
.gate-theme-btn:hover { background: rgba(255, 255, 255, 0.25); }

.gate-stage {
  min-height: calc(100vh - 46px);
  min-height: calc(100dvh - 46px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 26px 18px 36px;
}
.gate-consent-shell {
  width: 100%;
  max-width: 856px;
  display: grid;
  grid-template-columns: minmax(0, 576px) 260px;
  gap: 20px;
  align-items: start;
  justify-content: center;
}
.gate-card {
  width: 100%;
  max-width: 560px;
  background: var(--bg-card);
  border: 1px solid var(--border-card);
  border-radius: 18px;
  padding: 26px 28px;
  box-shadow: var(--shadow-card);
}
.gate-card--consent {
  max-width: 576px;
}
.gate-card--narrow { max-width: 460px; text-align: center; }

.sponsor-side-card {
  width: 100%;
  background: var(--bg-card);
  border: 1px solid var(--border-card);
  border-radius: 18px;
  padding: 20px 18px 18px;
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.sponsor-side-card__title {
  margin: 10px 0 6px;
  font-size: 15.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.35;
}
.sponsor-side-card__desc {
  margin: 0 0 14px;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.6;
}
.sponsor-qr-pad {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  padding: 10px;
  box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
[data-theme="dark"] .sponsor-qr-pad {
  background: #ffffff;
  border-color: rgba(255, 255, 255, 0.24);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.36);
}
.sponsor-qr-img {
  display: block;
  width: 168px;
  height: 168px;
  border-radius: 8px;
  background: #ffffff;
  user-select: none;
}

.sponsor-side-card__cap {
  margin: 11px 0 4px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.35;
}
.sponsor-side-card__note {
  margin: 0;
  font-size: 11.5px;
  color: var(--text-muted);
  line-height: 1.4;
}

.sponsor-mobile-dock {
  display: none;
  width: 100%;
  background: var(--bg-card);
  border: 1px solid var(--border-card);
  border-radius: 16px;
  padding: 11px 14px;
  box-shadow: var(--shadow-card);
  flex-shrink: 0;
  align-items: center;
  gap: 14px;
}
.sponsor-mobile-dock .sponsor-qr-pad {
  padding: 6px;
  border-radius: 12px;
}
.sponsor-mobile-dock .sponsor-qr-img {
  width: 96px;
  height: 96px;
  border-radius: 6px;
}
.sponsor-mobile-dock__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
}
.sponsor-mobile-dock__title {
  margin: 2px 0 0;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.35;
}
.sponsor-mobile-dock__desc {
  margin: 0;
  font-size: 11.5px;
  color: var(--text-secondary);
  line-height: 1.45;
}
.sponsor-mobile-dock__note {
  margin: 0;
  font-size: 11px;
  color: var(--text-muted);
  line-height: 1.35;
}

.gate-head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 16px;
  flex-shrink: 0;
}
.gate-head--center {
  flex-direction: column;
  gap: 12px;
  margin-bottom: 14px;
}
.gate-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.gate-icon svg { display: block; }
.gate-icon--blue { background: var(--blue-soft); color: var(--blue-primary); border: 1px solid var(--blue-border); }
.gate-icon--danger { background: var(--danger-bg); color: var(--danger); border: 1px solid var(--danger-border); }
.gate-title { margin: 0; font-size: 19px; font-weight: 700; color: var(--text-primary); line-height: 1.3; }
.gate-sub { margin: 3px 0 0; font-size: 12.5px; color: var(--text-muted); }
.gate-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 23px;
  padding: 0.5px 10px 0;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1;
  text-box-trim: trim-both;
  text-box-edge: cap alphabetic;
  white-space: nowrap;
}
.gate-pill--latin {
  padding: 0 10px;
}
.gate-pill--blue { background: var(--blue-soft); color: var(--blue-primary); border: 1px solid var(--blue-border); }
.gate-pill--danger { background: var(--danger-bg); color: var(--danger); border: 1px solid var(--danger-border); }
.gate-pill--amber { background: var(--amber-bg); color: var(--amber-text); border: 1px solid var(--amber-border); }

.gate-scroll-body {
  scrollbar-width: thin;
  scrollbar-color: var(--border-strong) transparent;
}
.gate-scroll-body::-webkit-scrollbar {
  width: 5px;
}
.gate-scroll-body::-webkit-scrollbar-thumb {
  background: var(--border-strong);
  border-radius: 999px;
}
.gate-scroll-hint {
  display: none;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 30px;
  margin-top: 10px;
  padding: 0.5px 12px 0;
  border-radius: 9px;
  background: var(--amber-bg);
  border: 1px solid var(--amber-border);
  color: var(--amber-text);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  text-box-trim: trim-both;
  text-box-edge: cap alphabetic;
  flex-shrink: 0;
}
.gate-scroll-hint svg { display: block; flex-shrink: 0; }
.gate-scroll-hint.is-visible {
  display: flex;
}
.gate-scroll-hint.is-done {
  background: var(--emerald-bg);
  border-color: var(--emerald-border);
  color: var(--emerald-text);
}

.gate-clause-box {
  background: var(--bg-inner);
  border: 1px solid var(--border-card);
  border-radius: 13px;
  padding: 13px 15px;
  font-size: 13.5px;
  color: var(--text-secondary);
  line-height: 1.64;
}
.gate-clause-box p { margin: 0 0 9px; }
.gate-clause-box p:last-child { margin-bottom: 0; }
.gate-hazard {
  margin: 12px 0;
  background: var(--danger-bg);
  border: 1px solid var(--danger-border);
  border-left: 4px solid var(--danger);
  border-radius: 12px;
  padding: 12px 14px;
  color: var(--text-primary);
  font-size: 13.5px;
  line-height: 1.66;
}
.gate-hazard__head {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--danger);
  line-height: 1.2;
  margin-bottom: 5px;
}
.gate-hazard__head svg { display: block; flex-shrink: 0; }
.gate-hazard strong {
  color: var(--danger);
  font-weight: 700;
  padding: 0 2px;
}
.gate-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 18px;
  flex-shrink: 0;
}
.gate-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 42px;
  padding: 0 16px;
  border-radius: 11px;
  border: 1px solid transparent;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1;
  text-box-trim: trim-both;
  text-box-edge: cap alphabetic;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
  transition: background .15s, border-color .15s, opacity .15s;
}
.gate-btn svg { display: block; flex-shrink: 0; }
.gate-btn:disabled { opacity: 0.62; cursor: not-allowed; }
.gate-btn--primary { background: var(--blue-primary); color: #fff; }
.gate-btn--primary:hover:not(:disabled) { background: var(--blue-hover); }
.gate-btn--danger { background: var(--danger); color: #fff; }
.gate-btn--danger:hover:not(:disabled) { background: var(--danger-hover); }
.gate-btn--neutral {
  background: var(--btn-neutral-bg);
  color: var(--btn-neutral-text);
  border-color: var(--border-card);
}
.gate-btn--neutral:hover:not(:disabled) {
  background: var(--btn-neutral-hover);
  border-color: var(--border-strong);
}
.gate-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: var(--backdrop);
  backdrop-filter: blur(4px);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.gate-modal-card {
  max-width: 440px;
  max-height: calc(100vh - 32px);
  max-height: calc(100dvh - 32px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.gate-modal-card .gate-scroll-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}
.gate-browser-chips {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin: 14px 0 6px;
}
.gate-bchip {
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--bg-inner);
  border: 1px solid var(--border-card);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  text-box-trim: trim-both;
  text-box-edge: cap alphabetic;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

@media (max-width: 919px), (max-height: 699px) {
  .sponsor-side-card {
    display: none;
  }
  .sponsor-mobile-dock {
    display: flex;
  }
  .gate-stage--consent {
    height: calc(100vh - 46px);
    height: calc(100dvh - 46px);
    min-height: 0;
    padding: 12px 12px 14px;
    align-items: stretch;
  }
  .gate-consent-shell {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: stretch;
    gap: 10px;
    max-width: 560px;
    height: 100%;
    margin: 0 auto;
  }
  .gate-card--consent {
    max-width: 560px;
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .gate-card--consent .gate-scroll-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding-right: 4px;
  }
}

@media (max-width: 640px) {
  .gate-topbar__inner {
    padding: 0 12px;
  }
  .gate-brand {
    font-size: 12px;
    gap: 6px;
  }
  .gate-stage--consent {
    padding: 10px 12px 12px;
  }
  .gate-card {
    padding: 16px 15px 15px;
    border-radius: 16px;
  }
  .gate-card--consent {
    max-height: 560px;
  }
  .gate-head {
    gap: 11px;
    margin-bottom: 11px;
  }
  .gate-icon {
    width: 38px;
    height: 38px;
    border-radius: 10px;
  }
  .gate-title {
    font-size: 17px;
  }
  .gate-sub {
    font-size: 11.5px;
  }
  .gate-clause-box {
    padding: 11px 13px;
    font-size: 13px;
  }
  .gate-hazard {
    margin: 10px 0;
    padding: 11px 13px;
    font-size: 13px;
  }
  .gate-actions {
    margin-top: 11px;
    gap: 8px;
  }
  .gate-btn {
    height: 40px;
    font-size: 13px;
  }
}
`;

const GATE_THEME_INIT_SCRIPT = `(function(){
  if (typeof location !== "undefined" && location.protocol === "http:" && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") { try { location.replace("https://" + location.host + location.pathname + location.search + location.hash); } catch (e) {} }
  function sysTheme() {
    try {
      return (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
    } catch (e) { return "light"; }
  }
  function clearLegacy() {
    try {
      localStorage.removeItem("mieco_theme");
      localStorage.removeItem("mieco_report_theme");
    } catch (e) {}
  }
  function syncGateBtn(th) {
    var isDark = th === "dark";
    var lbl = document.getElementById("__gate_theme_lbl");
    if (lbl) lbl.textContent = isDark ? "亮色" : "暗色";
    var sun = document.getElementById("__gate_icon_sun");
    var moon = document.getElementById("__gate_icon_moon");
    if (sun) sun.style.display = isDark ? "block" : "none";
    if (moon) moon.style.display = isDark ? "none" : "block";
  }
  clearLegacy();
  var initTh = "";
  try {
    var s = sessionStorage.getItem("mieco_theme_session");
    if (s === "dark" || s === "light") initTh = s;
  } catch (e) {}
  if (!initTh) initTh = sysTheme();
  document.documentElement.setAttribute("data-theme", initTh);

  window.__toggleMiecoGateTheme = function () {
    var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", cur);
    try {
      if (cur === sysTheme()) sessionStorage.removeItem("mieco_theme_session");
      else sessionStorage.setItem("mieco_theme_session", cur);
    } catch (e) {}
    syncGateBtn(cur);
  };

  try {
    if (window.matchMedia) {
      var mql = window.matchMedia("(prefers-color-scheme: dark)");
      var onSys = function (ev) {
        var next = ev.matches ? "dark" : "light";
        try { sessionStorage.removeItem("mieco_theme_session"); } catch (e) {}
        document.documentElement.setAttribute("data-theme", next);
        syncGateBtn(next);
      };
      if (mql.addEventListener) mql.addEventListener("change", onSys);
      else if (mql.addListener) mql.addListener(onSys);
    }
  } catch (e) {}

  document.addEventListener("DOMContentLoaded", function () {
    syncGateBtn(document.documentElement.getAttribute("data-theme") || sysTheme());
    var tb = document.getElementById("__gate_theme_btn");
    if (tb) tb.addEventListener("click", window.__toggleMiecoGateTheme);
  });
})();`;

export const WEBHID_GATE_SCRIPT = `(function(){
  try{
    var hasHid = typeof navigator !== "undefined" && !!navigator.hid && typeof navigator.hid.requestDevice === "function";
    if (hasHid) return;
    window.__mieco_env_blocked = true;
    try {
      localStorage.removeItem("mieco_theme");
      localStorage.removeItem("mieco_report_theme");
    } catch(e){}
    var sysDark = function(){
      try { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); } catch(e){ return false; }
    };
    var saved = "";
    try {
      var s = sessionStorage.getItem("mieco_theme_session");
      if (s === "dark" || s === "light") saved = s;
    } catch(e){}
    if (!saved) saved = sysDark() ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", saved);
    var draw = function(){
      try{
        if (!document.getElementById("__mieco_gate_css")) {
          var st = document.createElement("style");
          st.id = "__mieco_gate_css";
          st.textContent = ${JSON.stringify(GATE_SHARED_CSS)};
          document.head.appendChild(st);
        }
        var curDark = document.documentElement.getAttribute("data-theme") === "dark";
        document.body.innerHTML =
          '<div class="gate-topbar"><div class="gate-topbar__inner">' +
            '<div class="gate-brand"><span class="gate-brand__title">小米移动电源详情</span><span class="gate-ver"><span class="cap-trim">v44</span></span></div>' +
            '<div class="gate-topbar__actions">' +
              '<button type="button" class="gate-theme-btn" id="__mieco_env_theme"><span class="cap-trim" id="__mieco_env_theme_lbl">' + (curDark ? "亮色" : "暗色") + '</span></button>' +
            '</div>' +
          '</div></div>' +
          '<div class="gate-stage"><div class="gate-card gate-card--narrow">' +
            '<div class="gate-head gate-head--center">' +
              '<div class="gate-icon gate-icon--danger">' +
                '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/></svg>' +
              '</div>' +
              '<span class="gate-pill gate-pill--latin gate-pill--danger"><span class="cap-trim">WebHID Unavailable</span></span>' +
              '<h1 class="gate-title">当前浏览器不支持 WebHID</h1>' +
            '</div>' +
            '<p style="font-size:13.5px;color:var(--text-muted);line-height:1.7;margin:0 0 8px;">本工具依赖桌面端 Chromium 内核原生的 WebHID 硬件通讯接口，当前环境未检测到 <code>navigator.hid</code>。</p>' +
            '<div class="gate-browser-chips">' +
              '<span class="gate-bchip"><span class="cap-trim">Chrome</span></span>' +
              '<span class="gate-bchip"><span class="cap-trim">Edge</span></span>' +
              '<span class="gate-bchip"><span class="cap-trim">Brave</span></span>' +
              '<span class="gate-bchip"><span class="cap-trim">Opera</span></span>' +
              '<span class="gate-bchip"><span class="cap-trim">Vivaldi</span></span>' +
              '<span class="gate-bchip"><span class="cap-trim">Arc</span></span>' +
            '</div>' +
            '<div class="gate-actions">' +
              '<button type="button" id="__mieco_env_copy" class="gate-btn gate-btn--primary">复制当前网址至桌面浏览器打开</button>' +
              '<button type="button" id="__mieco_env_reload" class="gate-btn gate-btn--neutral">重新检测浏览器环境</button>' +
            '</div>' +
          '</div></div>';
        var rl = document.getElementById("__mieco_env_reload");
        if (rl) rl.addEventListener("click", function(ev){ ev.preventDefault(); window.location.reload(); });
        var cp = document.getElementById("__mieco_env_copy");
        if (cp) cp.addEventListener("click", function(){
          if (navigator.clipboard) {
            navigator.clipboard.writeText(window.location.href).then(function(){ cp.textContent = "已复制当前网址"; });
          }
        });
        var syncEnvLbl = function(th){
          var l = document.getElementById("__mieco_env_theme_lbl");
          if (l) l.textContent = th === "dark" ? "亮色" : "暗色";
        };
        var tb = document.getElementById("__mieco_env_theme");
        if (tb) tb.addEventListener("click", function(){
          var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
          document.documentElement.setAttribute("data-theme", next);
          try {
            var sys = sysDark() ? "dark" : "light";
            if (next === sys) sessionStorage.removeItem("mieco_theme_session");
            else sessionStorage.setItem("mieco_theme_session", next);
          } catch(e){}
          syncEnvLbl(next);
        });
        try {
          if (window.matchMedia) {
            var mql = window.matchMedia("(prefers-color-scheme: dark)");
            var onEnvSys = function(ev){
              var next = ev.matches ? "dark" : "light";
              try { sessionStorage.removeItem("mieco_theme_session"); } catch(e){}
              document.documentElement.setAttribute("data-theme", next);
              syncEnvLbl(next);
            };
            if (mql.addEventListener) mql.addEventListener("change", onEnvSys);
            else if (mql.addListener) mql.addListener(onEnvSys);
          }
        } catch(e){}
      }catch(e){}
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", draw);
    else draw();
  }catch(e){}
})();`;

function renderGateTopbar() {
  return `<div class="gate-topbar">
    <div class="gate-topbar__inner">
      <div class="gate-brand">
        <span class="gate-brand__title">小米移动电源详情</span>
        <span class="gate-ver"><span class="cap-trim">v44</span></span>
      </div>
      <div class="gate-topbar__actions">
        <button type="button" class="gate-theme-btn" id="__gate_theme_btn">
          <svg id="__gate_icon_sun" style="display:none" width="13.5" height="13.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="3.2"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.48 3.48l1.13 1.13M11.39 11.39l1.13 1.13M12.52 3.48l-1.13 1.13M4.61 11.39l-1.13 1.13" stroke-linecap="round"/></svg>
          <svg id="__gate_icon_moon" width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M13.4 9.95A5.8 5.8 0 0 1 6.05 2.6a5.8 5.8 0 1 0 7.35 7.35Z" stroke-linejoin="round"/></svg>
          <span class="cap-trim" id="__gate_theme_lbl">暗色</span>
        </button>
      </div>
    </div>
  </div>`;
}

function renderSponsorQrImage(sizePx) {
  return `<img src="${SPONSOR_QR_DATA_URI}" alt="给 Ling 赞赏" class="sponsor-qr-img" width="${sizePx}" height="${sizePx}" />`;
}

export function renderErrorPage({ pathname, scriptNonce }) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="renderer" content="webkit" />
  <title>校验失败 · 小米移动电源详情</title>
  <style>${GATE_SHARED_CSS}</style>
  <script nonce="${scriptNonce}">${GATE_THEME_INIT_SCRIPT}</script>
  <script nonce="${scriptNonce}">${WEBHID_GATE_SCRIPT}</script>
</head>
<body>
  ${renderGateTopbar()}
  <main class="gate-stage">
    <div class="gate-card gate-card--narrow">
      <div class="gate-head gate-head--center">
        <div class="gate-icon gate-icon--danger">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
          </svg>
        </div>
        <span class="gate-pill gate-pill--latin gate-pill--danger"><span class="cap-trim">Session Verification Failed</span></span>
        <h2 class="gate-title">安全令牌校验失败</h2>
      </div>
      <p style="color:var(--text-secondary);line-height:1.65;font-size:13.5px;margin:0 0 14px;">
        当前访问凭证已失效或未通过完整性核验（可能由页面长时间停留超时、网络中断或重复提交引起）。为保障硬件通讯安全，请重新完成知情同意流程。
      </p>
      <div class="gate-browser-chips">
        <span class="gate-bchip">单次有效令牌</span>
        <span class="gate-bchip">防重放保护</span>
        <span class="gate-bchip">本地会话隔离</span>
      </div>
      <div class="gate-actions">
        <a href="${pathname}" class="gate-btn gate-btn--primary">重新获取安全凭证</a>
      </div>
    </div>
  </main>
</body>
</html>`;
}

export function renderConsentPage({
  scriptNonce,
  csrfToken,
  challenge,
  challengeSig,
  pageToken,
  uniqueId,
  isCN,
  prefetchTags = "",
}) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="renderer" content="webkit" />
  <title>知情同意书 · 小米移动电源详情</title>
  ${prefetchTags}
  <style>${GATE_SHARED_CSS}</style>
  <script nonce="${scriptNonce}">${GATE_THEME_INIT_SCRIPT}</script>
  <script nonce="${scriptNonce}">${WEBHID_GATE_SCRIPT}</script>
</head>
<body>
  ${renderGateTopbar()}

  <div id="cn-modal" class="gate-modal-backdrop" role="dialog" aria-modal="true">
    <div class="gate-card gate-modal-card">
      <div class="gate-head">
        <div class="gate-icon gate-icon--danger">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>
        <div>
          <span class="gate-pill gate-pill--danger">无线电合规校验</span>
          <h2 class="gate-title" style="margin-top:4px;font-size:17.5px;">地域限制提醒</h2>
        </div>
      </div>
      <div id="cn-scroll-body" class="gate-scroll-body">
        <div class="gate-clause-box">
          <p>系统检测到您当前的网络接入点可能位于<strong>中国大陆境内</strong>。</p>
          <p>MPP 25W 无线快充所使用的 360kHz 频段在中国大陆境内<strong>不被允许</strong>开启或使用，违规开启可能干扰航空无线电导航安全。</p>
          <p>若边缘节点地域识别有误、且您确认当前实际<strong>不在</strong>中国大陆境内，可点击下方按钮继续；否则请<strong>立即退出</strong>。</p>
        </div>
      </div>
      <div class="gate-actions">
        <button id="cn-confirm-btn" type="button" class="gate-btn gate-btn--danger" disabled>确认我不在中国大陆地区 (3s)</button>
        <button id="cn-exit-btn" type="button" class="gate-btn gate-btn--neutral">立即退出</button>
      </div>
    </div>
  </div>

  <main class="gate-stage gate-stage--consent">
    <div class="gate-consent-shell">
      <section class="gate-card gate-card--consent">
        <div class="gate-head">
          <div class="gate-icon gate-icon--blue">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <div>
            <h1 class="gate-title">知情同意书</h1>
            <p class="gate-sub">进入控制台前请完整阅读以下硬件安全与无线电频率合规声明</p>
          </div>
        </div>

        <input type="hidden" id="c_m" value="${csrfToken}" />
        <input type="hidden" id="ch_m" value="${challenge}" />
        <input type="hidden" id="ch_s" value="${challengeSig}" />
        <input type="hidden" id="pt_m" value="${pageToken}" />
        <input type="hidden" id="is_cn" value="${isCN ? "1" : "0"}" />

        <div id="consent-scroll-body" class="gate-scroll-body">
          <div class="gate-clause-box">
            <p>1. 本工具用于查看小米移动电源电池健康度、分电芯国标溯源信息与异常记录，并提供部分支持机型的 MPP 25W 配置开关。</p>
            <p>2. 本网页仅通过官方标准 WebHID 报文读取与配置寄存器，<strong>不会</strong>刷写或篡改移动电源固件，不影响过温、过压等硬件保护逻辑。如遇通讯异常，长按移动电源按键即可重置恢复。</p>
          </div>

          <div class="gate-hazard">
            <div class="gate-hazard__head">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
              </svg>
              <span>无线电频率与航空安全强制声明</span>
            </div>
            <div>
              MPP 25W 功能在中国大陆境内<strong>不被允许</strong>使用，开启可能影响航空器无线电安全。<strong>请勿</strong>在中国大陆境内或注册于中国大陆航司的航空器上开启或使用此功能；此配置仅可在 360kHz 无线充电频段合法的地区开启。在受限区域或非无线电屏蔽环境内<strong>禁止开启</strong>，如已开启请<strong>立即</strong>重置移动电源并关闭此配置项。
            </div>
          </div>

          <div class="gate-clause-box">
            <p>3. 使用本网页及相关功能开关所产生的一切合规与安全责任由使用者自行承担，与网站维护者、软件开发者及小米公司无关。如不同意以上条款，请<strong>立即退出</strong>。</p>
          </div>
        </div>

        <div id="consent-scroll-hint" class="gate-scroll-hint" aria-live="polite">
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M8 3v10M4.2 9.2L8 13l3.8-3.8"/>
          </svg>
          <span id="consent-scroll-hint-text">请向下滑动阅读至底部以解锁同意按钮</span>
        </div>

        <div class="gate-actions">
          <button id="c-a" type="button" class="gate-btn gate-btn--primary" disabled>计算安全证明中...</button>
          <button id="c-d" type="button" class="gate-btn gate-btn--neutral">我不同意，立即退出</button>
        </div>
      </section>

      <aside id="__sponsor_mobile_dock" class="sponsor-mobile-dock" aria-label="支持作者">
        <div class="sponsor-qr-pad">
          ${renderSponsorQrImage(96)}
        </div>
        <div class="sponsor-mobile-dock__info">
          <span class="gate-pill gate-pill--blue">开源项目维护不易</span>
          <p class="sponsor-mobile-dock__title">微信扫一扫 · 给 Ling 赞赏</p>
          <p class="sponsor-mobile-dock__desc">免费无广告，支持后续协议逆向与新机型跟进</p>
          <p class="sponsor-mobile-dock__note">不影响常规功能</p>
        </div>
      </aside>

      <aside class="sponsor-side-card" aria-label="支持作者">
        <span class="gate-pill gate-pill--blue">开源项目维护不易</span>
        <h2 class="sponsor-side-card__title">请作者喝杯咖啡</h2>
        <p class="sponsor-side-card__desc">
          本工具完全免费、无广告且持续开源。若它帮您顺利查看了电芯健康度或完成机型适配，欢迎扫码赞赏，支持后续协议逆向与新机型跟进。
        </p>
        <div class="sponsor-qr-pad">
          ${renderSponsorQrImage(168)}
        </div>
        <p class="sponsor-side-card__cap">微信扫一扫 · 给 Ling 赞赏</p>
        <p class="sponsor-side-card__note">不影响常规功能</p>
      </aside>
    </div>
  </main>

  <script nonce="${scriptNonce}">
    document.addEventListener("DOMContentLoaded", async function () {
      const btnAgree = document.getElementById("c-a");
      const btnDeny = document.getElementById("c-d");
      const cnModal = document.getElementById("cn-modal");
      const cnScrollBody = document.getElementById("cn-scroll-body");
      const cnConfirm = document.getElementById("cn-confirm-btn");
      const cnExit = document.getElementById("cn-exit-btn");
      const scrollBody = document.getElementById("consent-scroll-body");
      const scrollHint = document.getElementById("consent-scroll-hint");
      const scrollHintText = document.getElementById("consent-scroll-hint-text");
      const isCn = document.getElementById("is_cn").value === "1";
      const isHumanClick = (e) => !!(e && e.isTrusted && e.clientX !== 0 && e.clientY !== 0);

      let ott = null;
      let actionToken = null;
      let powReady = false;
      let countdown = 10;
      let needsScroll = false;
      let scrolledToBottom = true;

      let cnCountdown = 3;
      let cnTimer = null;
      let cnScrolledToBottom = true;

      const renderAgreeState = () => {
        if (!powReady) return;
        if (countdown > 0) {
          btnAgree.disabled = true;
          btnAgree.innerText = !scrolledToBottom
            ? "请下滑阅读到底部并等待 (" + countdown + "s)"
            : "我已完整阅读并同意以上条款 (" + countdown + "s)";
          return;
        }
        if (!scrolledToBottom) {
          btnAgree.disabled = true;
          btnAgree.innerText = "请继续向下滑动阅读至底部以解锁";
          return;
        }
        btnAgree.disabled = false;
        btnAgree.innerText = "我已完整阅读并同意以上条款";
      };

      const evaluateConsentScroll = () => {
        if (!scrollBody) {
          needsScroll = false;
          scrolledToBottom = true;
        } else {
          const overflow = scrollBody.scrollHeight - scrollBody.clientHeight;
          if (overflow <= 6) {
            needsScroll = false;
            scrolledToBottom = true;
          } else {
            needsScroll = true;
            if (scrollBody.scrollTop + scrollBody.clientHeight >= scrollBody.scrollHeight - 8) {
              scrolledToBottom = true;
            }
          }
        }
        if (scrollHint && scrollHintText) {
          if (!needsScroll) {
            scrollHint.classList.remove("is-visible", "is-done");
          } else {
            scrollHint.classList.add("is-visible");
            if (scrolledToBottom) {
              scrollHint.classList.add("is-done");
              scrollHintText.textContent = "已滑动阅读至条款底部";
            } else {
              scrollHint.classList.remove("is-done");
              scrollHintText.textContent = "请向下滑动阅读至底部以解锁同意按钮";
            }
          }
        }
        renderAgreeState();
      };

      const checkInitialScroll = () => {
        scrolledToBottom = false;
        evaluateConsentScroll();
      };

      if (scrollBody) {
        scrollBody.addEventListener("scroll", evaluateConsentScroll, { passive: true });
      }
      window.addEventListener("resize", () => {
        if (scrollBody && scrollBody.scrollHeight - scrollBody.clientHeight > 6) {
          scrolledToBottom = scrollBody.scrollTop + scrollBody.clientHeight >= scrollBody.scrollHeight - 8;
        }
        evaluateConsentScroll();
      });
      checkInitialScroll();

      const renderCnConfirmState = () => {
        if (!cnConfirm) return;
        if (cnCountdown > 0) {
          cnConfirm.disabled = true;
          cnConfirm.innerText = !cnScrolledToBottom
            ? "请下滑阅读并等待 (" + cnCountdown + "s)"
            : "确认我不在中国大陆地区 (" + cnCountdown + "s)";
          return;
        }
        if (!cnScrolledToBottom) {
          cnConfirm.disabled = true;
          cnConfirm.innerText = "请下滑阅读完整提醒后确认";
          return;
        }
        cnConfirm.disabled = false;
        cnConfirm.innerText = "确认我不在中国大陆地区";
      };

      const syncCnModalScroll = () => {
        if (!cnScrollBody) {
          cnScrolledToBottom = true;
        } else {
          const overflow = cnScrollBody.scrollHeight - cnScrollBody.clientHeight;
          cnScrolledToBottom = overflow <= 6 || cnScrollBody.scrollTop + cnScrollBody.clientHeight >= cnScrollBody.scrollHeight - 8;
        }
        renderCnConfirmState();
      };
      if (cnScrollBody) {
        cnScrollBody.addEventListener("scroll", syncCnModalScroll, { passive: true });
      }

      const openCnModal = () => {
        if (cnTimer) {
          clearInterval(cnTimer);
          cnTimer = null;
        }
        cnCountdown = 3;
        cnModal.style.display = "flex";
        syncCnModalScroll();
        cnTimer = setInterval(() => {
          cnCountdown -= 1;
          if (cnCountdown <= 0) {
            cnCountdown = 0;
            clearInterval(cnTimer);
            cnTimer = null;
          }
          renderCnConfirmState();
        }, 1000);
      };

      btnDeny.addEventListener("click", (e) => {
        if (!isHumanClick(e)) return;
        window.location.href = window.location.pathname + "?reject=1";
      });
      cnExit.addEventListener("click", (e) => {
        if (!isHumanClick(e)) return;
        window.location.href = window.location.pathname + "?reject=1";
      });

      const submitAgree = async () => {
        btnAgree.innerText = "正在验证安全会话...";
        btnAgree.disabled = true;
        try {
          const res = await fetch("/api/agree", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ott, action_token: actionToken }),
          });
          if (res.ok) window.location.reload();
          else window.location.href = "?error=1";
        } catch {
          window.location.href = "?error=1";
        }
      };

      cnConfirm.addEventListener("click", async (e) => {
        if (!isHumanClick(e) || cnConfirm.disabled || cnCountdown > 0 || !cnScrolledToBottom) return;
        cnModal.style.display = "none";
        try {
          const res = await fetch("/api/confirm-cn", { method: "POST" });
          if (!res.ok) { window.location.href = "?error=1"; return; }
          const data = await res.json();
          actionToken = data.action_token;
          await submitAgree();
        } catch {
          window.location.href = "?error=1";
        }
      });

      if (!window.crypto?.subtle) { window.location.href = "?error=1"; return; }

      const enc = new TextEncoder();
      const bytesToHex = (u8) => Array.from(u8).map((b) => b.toString(16).padStart(2, "0")).join("");
      const sha256Hex = async (text) => bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))));

      try {
        const csrf = document.getElementById("c_m").value;
        const ch = document.getElementById("ch_m").value;
        const chSig = document.getElementById("ch_s").value;
        const pageTok = document.getElementById("pt_m").value;

        let nonce = 0;
        let sig = "";
        const BATCH = 32;
        while (!sig) {
          const tasks = [];
          for (let i = 0; i < BATCH; i += 1) {
            tasks.push(crypto.subtle.digest("SHA-256", enc.encode(ch + (nonce + i) + chSig)));
          }
          const digests = await Promise.all(tasks);
          for (let i = 0; i < BATCH; i += 1) {
            const u8 = new Uint8Array(digests[i]);
            if (u8[0] === 0 && u8[1] === 0) {
              nonce = nonce + i;
              sig = bytesToHex(u8);
              break;
            }
          }
          if (!sig) {
            nonce += BATCH;
            if (nonce % 512 === 0) {
              btnAgree.innerText = "计算安全证明中... (" + nonce + ")";
              await new Promise((r) => setTimeout(r, 0));
            }
          }
        }

        const integritySig = await sha256Hex(ch + pageTok + document.body.constructor.name + chSig);
        const res = await fetch("/api/report-fingerprint", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf, "X-Page-Integrity": integritySig },
          body: JSON.stringify({ visitId: "${uniqueId}", nonce, sig }),
        });
        if (!res.ok) { window.location.href = "?error=1"; return; }
        ott = (await res.json()).ott;

        powReady = true;
        checkInitialScroll();
        const timer = setInterval(() => {
          countdown -= 1;
          if (countdown <= 0) {
            countdown = 0;
            clearInterval(timer);
          }
          renderAgreeState();
        }, 1000);
      } catch {
        window.location.href = "?error=1";
      }

      btnAgree.addEventListener("click", (e) => {
        if (!isHumanClick(e) || btnAgree.disabled || !ott || !scrolledToBottom || countdown > 0) return;
        if (isCn && !actionToken) {
          openCnModal();
          return;
        }
        void submitAgree();
      });
    });
  </script>
</body>
</html>`;
}
