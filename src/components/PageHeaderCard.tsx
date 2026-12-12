import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../context/I18nContext.js";
import type { LocaleCode } from "../types/domain.js";
import { applyTheme, getInitialTheme, subscribeSystemTheme, type ThemeMode } from "../utils/theme.js";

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
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    applyTheme(theme, false);
  }, [theme]);

  useEffect(() => {
    const syncTheme = (event: Event) => {
      const next = (event as CustomEvent<ThemeMode>).detail || getInitialTheme();
      if (next === "dark" || next === "light") {
        setTheme((prev) => (prev === next ? prev : next));
      }
    };
    window.addEventListener("mieco-theme-change", syncTheme);
    const unsubscribeSys = subscribeSystemTheme((sysTheme) => {
      setTheme(sysTheme);
    });
    return () => {
      window.removeEventListener("mieco-theme-change", syncTheme);
      unsubscribeSys();
    };
  }, []);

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
  const isDark = theme === "dark";

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    applyTheme(next, true);
    setTheme(next);
  };

  return (
    <header className="card">
      <div className="card-header">
        <div className="card-header__titles">
          <h1 className="card-title-xl">{title}</h1>
          <p className="card-subtitle">{subtitle}</p>
        </div>
        <div className="card-header__actions">
          {backTo && (
            <Link to={backTo} className="ui-btn ui-btn--neutral ui-btn--sm">
              {backLabel || t("btn_back")}
            </Link>
          )}
          <button
            type="button"
            className="theme-toggle-btn"
            aria-label={isDark ? t("theme_to_light") : t("theme_to_dark")}
            title={isDark ? t("theme_to_light") : t("theme_to_dark")}
            onClick={handleToggleTheme}
          >
            {isDark ? (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="8" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.4" />
                <path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.48 3.48l1.13 1.13M11.39 11.39l1.13 1.13M12.52 3.48l-1.13 1.13M4.61 11.39l-1.13 1.13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="13.5" height="13.5" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M13.4 9.95A5.8 5.8 0 0 1 6.05 2.6a5.8 5.8 0 1 0 7.35 7.35Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              </svg>
            )}
            <span>{isDark ? t("theme_light") : t("theme_dark")}</span>
          </button>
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
