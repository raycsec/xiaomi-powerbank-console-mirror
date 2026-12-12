import React, { useState } from "react";
import { useI18n } from "../context/I18nContext.js";
import { checkWebHidSupport } from "../hid/browserSupport.js";
import MirrorBanner from "./MirrorBanner.js";
import PageHeaderCard from "./PageHeaderCard.js";

const SUPPORTED_KERNELS = ["Chrome", "Edge", "Brave", "Opera", "Vivaldi", "Arc"];

export default function BrowserGate({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const { supported } = checkWebHidSupport();

  if (supported) return <>{children}</>;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <>
      <MirrorBanner />
      <div className="mirror-app">
        <PageHeaderCard title={t("app_title")} subtitle={t("app_subtitle")} />
        <div className="card" style={{ maxWidth: 540, margin: "20px auto 0", textAlign: "center", padding: "30px 28px" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <div className="qi2-feature-icon qi2-feature-icon--unsupported" style={{ width: 46, height: 46, borderRadius: 13 }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83" />
              </svg>
            </div>
            <span className="badge badge--red"><span className="cap-trim">WebHID Unavailable</span></span>
            <h2 className="card-title-xl" style={{ margin: 0 }}>{t("browser_unsupported_title")}</h2>
          </div>
          <p className="card-subtitle" style={{ marginTop: 10, lineHeight: 1.7 }}>
            {t("browser_unsupported_desc")}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6, marginTop: 14 }}>
            {SUPPORTED_KERNELS.map((name) => (
              <span key={name} className="pill pill--gray"><span className="cap-trim">{name}</span></span>
            ))}
          </div>
          <div style={{ marginTop: 22, display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
            <button type="button" className="ui-btn ui-btn--primary" onClick={copyUrl}>
              {copied ? t("browser_copied") : t("browser_copy_url")}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
