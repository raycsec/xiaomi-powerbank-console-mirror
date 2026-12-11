import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../context/I18nContext.js";
import type { LocaleCode } from "../types/domain.js";

const LANG_OPTIONS: readonly { value: LocaleCode; label: string }[] = [
  { value: "zh-CN", label: "中文" },
  { value: "en", label: "EN" },
];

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
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const currentLabel = LANG_OPTIONS.find((item) => item.value === lang)?.label ?? "中文";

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
            <div className="lang-dropdown" ref={dropdownRef}>
              <button
                type="button"
                className={`lang-dropdown__btn ${menuOpen ? "is-open" : ""}`}
                aria-haspopup="listbox"
                aria-expanded={menuOpen}
                aria-label="Language"
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <svg className="lang-dropdown__globe" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.2" stroke="currentColor" strokeWidth="1.35" />
                  <path d="M2 8h12M8 1.8c1.7 1.8 2.6 4 2.6 6.2S9.7 12.4 8 14.2M8 1.8C6.3 3.6 5.4 5.8 5.4 8S6.3 12.4 8 14.2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
                </svg>
                <span className="lang-dropdown__label">{currentLabel}</span>
                <svg className={`lang-dropdown__chevron ${menuOpen ? "is-open" : ""}`} width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path d="M4.2 6.2L8 10l3.8-3.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {menuOpen && (
                <div className="lang-dropdown__menu" role="listbox" aria-label="Language">
                  {LANG_OPTIONS.map((option) => {
                    const selected = option.value === lang;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`lang-dropdown__option ${selected ? "is-selected" : ""}`}
                        onClick={() => {
                          setLang(option.value);
                          setMenuOpen(false);
                        }}
                      >
                        <span>{option.label}</span>
                        {selected && (
                          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path d="M3.5 8.3l3 3 6-6.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
