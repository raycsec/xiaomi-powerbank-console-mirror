import React, { useEffect, useRef, useState } from "react";
import { useI18n } from "../context/I18nContext.js";

export interface CopyableTextProps {
  value?: string | null;
  mono?: boolean;
  className?: string;
}

export default function CopyableText({ value, mono = true, className = "" }: CopyableTextProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    },
    [],
  );

  if (!value || value === "--") return <span className={`${mono ? "mono" : ""} ${className}`.trim()}>--</span>;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(String(value));
      if (timerRef.current) clearTimeout(timerRef.current);
      setCopied(true);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setCopied(false);
      }, 1400);
    } catch {}
  };

  return (
    <span
      role="button"
      tabIndex={0}
      title={t("copy_button")}
      className={`copyable-text ${mono ? "mono" : ""} ${copied ? "is-copied" : ""} ${className}`.trim()}
      onClick={() => { void handleCopy(); }}
      onKeyDown={(e: React.KeyboardEvent<HTMLSpanElement>) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          void handleCopy();
        }
      }}
    >
      <span>{value}</span>
      {copied ? (
        <span className="copyable-toast">{t("copied_button")}</span>
      ) : (
        <svg className="copyable-icon" width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="5.5" y="5.5" width="8" height="8" rx="1.8" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10.5 5.5V3.8C10.5 3.08 9.92 2.5 9.2 2.5H3.8C3.08 2.5 2.5 3.08 2.5 3.8V9.2C2.5 9.92 3.08 10.5 3.8 10.5H5.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}
