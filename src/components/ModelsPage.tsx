import React, { useMemo, useRef, useState } from "react";
import { getVisibleModels } from "../config/models.js";
import { useI18n } from "../context/I18nContext.js";
import type { PowerBankModelConfig } from "../types/domain.js";

function renderMppBadge(m: PowerBankModelConfig, t: (key: string) => string) {
  const mode = m.capabilities?.qi2?.mode || "none";
  if (mode === "enabled") return <span className="pill pill--green">{t("models_qi2_enabled")}</span>;
  if (mode === "experimental") return <span className="pill pill--amber">{t("models_qi2_experimental")}</span>;
  if (mode === "unsupported_firmware") return <span className="pill pill--red">{t("models_qi2_unsupported")}</span>;
  return <span className="models-dash">{t("models_qi2_none")}</span>;
}

export default function ModelsPage() {
  const { lang, t } = useI18n();
  const allModels = useMemo(() => getVisibleModels(), []);
  const [query, setQuery] = useState("");
  const [onlyMpp, setOnlyMpp] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allModels.filter((m) => {
      if (onlyMpp && (!m.capabilities?.qi2 || m.capabilities.qi2.mode === "none")) {
        return false;
      }
      if (!q) return true;
      return (
        m.model.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.nameEn.toLowerCase().includes(q) ||
        m.connection.toLowerCase().includes(q)
      );
    });
  }, [allModels, onlyMpp, query]);

  return (
    <div className="card">
      <div className="models-toolbar">
        <div className="models-filter-pills">
          <button
            type="button"
            className={`ui-btn ui-btn--sm ${!onlyMpp ? "ui-btn--primary" : "ui-btn--neutral"}`}
            onClick={() => setOnlyMpp(false)}
          >
            {t("models_filter_all", { count: allModels.length })}
          </button>
          <button
            type="button"
            className={`ui-btn ui-btn--sm ${onlyMpp ? "ui-btn--primary" : "ui-btn--neutral"}`}
            onClick={() => setOnlyMpp(true)}
          >
            {t("models_filter_mpp")}
          </button>
        </div>
        <div className="custom-search">
          <svg className="custom-search__icon" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="7.2" cy="7.2" r="4.9" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10.9 10.9L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            className="custom-search__input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("models_search_placeholder")}
            aria-label={t("models_search_placeholder")}
          />
          {query && (
            <button
              type="button"
              className="custom-search__clear"
              aria-label="Clear"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div className="models-table-wrap">
        {filtered.length === 0 ? (
          <div className="card-subtitle" style={{ padding: "18px 8px", textAlign: "center" }}>
            {t("models_search_empty")}
          </div>
        ) : (
          <table className="mirror-table">
            <thead>
              <tr>
                <th style={{ width: 60, textAlign: "center" }}>{t("models_col_index")}</th>
                <th>{t("models_col_name")}</th>
                <th style={{ width: 120 }}>{t("models_col_model")}</th>
                <th style={{ width: 92, textAlign: "center" }}>{t("models_col_port")}</th>
                <th style={{ width: 112, textAlign: "center" }}>{t("models_col_temp")}</th>
                <th style={{ width: 124, textAlign: "center" }}>{t("models_col_qi2")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((m, idx) => (
                <tr key={`${m.id}-${m.model}-${m.connection}`}>
                  <td className="mono" style={{ textAlign: "center", color: "var(--text-muted)" }}>{idx + 1}</td>
                  <td style={{ fontWeight: 500 }}>{lang === "en" ? m.nameEn : m.name}</td>
                  <td className="mono" style={{ fontWeight: 600 }}>{m.model}</td>
                  <td style={{ textAlign: "center" }}>
                    <span className="pill pill--gray mono">{m.connection}</span>
                  </td>
                  <td className="mono" style={{ textAlign: "center", color: "var(--text-secondary)", fontSize: 12.5 }}>
                    {m.tempRange}
                  </td>
                  <td style={{ textAlign: "center" }}>{renderMppBadge(m, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
