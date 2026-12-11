import React from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../context/I18nContext.js";
import type { LocaleCode } from "../types/domain.js";

export interface PageHeaderCardProps {
  title: string;
  subtitle: string;
  showLangSwitch?: boolean;
  backTo?: string;
  backLabel?: string;
}

export default function PageHeaderCard({
  title,
  subtitle,
  showLangSwitch = true,
  backTo,
  backLabel,
}: PageHeaderCardProps) {
  const { lang, setLang, t } = useI18n();

  return (
    <header className="card">
      <div className="card-header">
        <div style={{ minWidth: 0 }}>
          <h1 className="card-title-xl">{title}</h1>
          <p className="card-subtitle">{subtitle}</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          {backTo && (
            <Link to={backTo} className="ui-btn ui-btn--neutral ui-btn--sm">
              {backLabel || t("btn_back")}
            </Link>
          )}
          {showLangSwitch && (
            <select
              className="lang-select"
              value={lang}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setLang(e.target.value as LocaleCode)}
              aria-label="Language"
            >
              <option value="en">EN</option>
              <option value="zh-CN">中文</option>
            </select>
          )}
        </div>
      </div>
    </header>
  );
}
