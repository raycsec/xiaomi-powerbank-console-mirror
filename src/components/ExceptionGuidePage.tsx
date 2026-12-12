import React from "react";
import { useI18n } from "../context/I18nContext.js";
import PageHeaderCard from "./PageHeaderCard.js";

export default function ExceptionGuidePage() {
  const { t } = useI18n();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <PageHeaderCard title={t("guide_title")} subtitle={t("guide_intro_body")} backTo="/" />
      <article className="card">
        <div className="inner-group">
          <div className="kv-row" style={{ alignItems: "flex-start" }}>
            <span className="kv-label" style={{ fontWeight: 600, color: "var(--text-primary)" }}>{t("guide_charge_ht_title")}</span>
            <span className="kv-value" style={{ textAlign: "left" }}>{t("guide_charge_ht_body")}</span>
          </div>
          <div className="kv-row" style={{ alignItems: "flex-start" }}>
            <span className="kv-label" style={{ fontWeight: 600, color: "var(--text-primary)" }}>{t("guide_discharge_ht_title")}</span>
            <span className="kv-value" style={{ textAlign: "left" }}>{t("guide_discharge_ht_body")}</span>
          </div>
          <div className="kv-row" style={{ alignItems: "flex-start" }}>
            <span className="kv-label" style={{ fontWeight: 600, color: "var(--text-primary)" }}>{t("guide_overvoltage_title")}</span>
            <span className="kv-value" style={{ textAlign: "left" }}>{t("guide_overvoltage_body")}</span>
          </div>
        </div>
        <p className="card-subtitle" style={{ marginTop: 14, color: "var(--amber-text)" }}>{t("guide_warm_tips")}</p>
      </article>
    </div>
  );
}
