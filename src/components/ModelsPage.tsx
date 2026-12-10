import React from "react";
import { getVisibleModels } from "../config/models.js";
import { useI18n } from "../context/I18nContext.js";

export default function ModelsPage() {
  const { lang, t } = useI18n();
  const models = getVisibleModels();

  return (
    <div className="card">
      <div style={{ background: "#f9fafb", border: "1px solid #eef0f3", borderRadius: 12, padding: "14px 20px" }}>
        <table className="mirror-table">
          <thead>
            <tr>
              <th style={{ width: 72, textAlign: "center" }}>{t("models_col_index")}</th>
              <th>{t("models_col_name")}</th>
              <th style={{ width: 140 }}>{t("models_col_model")}</th>
              <th style={{ width: 110, textAlign: "center" }}>{t("models_col_port")}</th>
            </tr>
          </thead>
          <tbody>
            {models.map((m, idx) => (
              <tr key={m.id}>
                <td className="mono" style={{ textAlign: "center" }}>{idx + 1}</td>
                <td>{lang === "en" ? m.nameEn : m.name}</td>
                <td className="mono">{m.model}</td>
                <td className="mono" style={{ textAlign: "center" }}>{m.connection}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
