import type { Wpb0525sReadinessState } from "../protocol/qi2Readiness.js";
import React from "react";
import { useI18n } from "../context/I18nContext.js";

function CheckStatusIcon({ passed }: { passed: boolean }) {
  return (
    <span className={`qi2-check-icon ${passed ? "qi2-check-icon--pass" : "qi2-check-icon--fail"}`} aria-hidden="true">
      {passed ? (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none">
          <path
            d="M3.2 8.4L6.5 11.7L12.8 4.6"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
          <path
            d="M4.6 4.6L11.4 11.4M11.4 4.6L4.6 11.4"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  );
}

export interface Wpb0525sGuideButtonProps {
  readiness: Wpb0525sReadinessState;
  expanded: boolean;
  onToggleExpand: () => void;
}

export function Wpb0525sGuideButton({
  readiness,
  expanded,
  onToggleExpand,
}: Wpb0525sGuideButtonProps) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      className={`ui-btn ${readiness.allReady ? "ui-btn--guide-pass" : "ui-btn--guide-warn"}`}
      aria-expanded={expanded}
      onClick={onToggleExpand}
    >
      <span className="qi2-guide-dot" aria-hidden="true" />
      <span>{t("qi2_0525s_guide_btn", { passed: readiness.passedCount })}</span>
      <svg
        className={`qi2-guide-chevron ${expanded ? "is-open" : ""}`}
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3.5 5.75L8 10.25L12.5 5.75"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export interface Wpb0525sReadinessCardProps {
  readiness: Wpb0525sReadinessState;
  onEnableNoChargeMode?: () => void;
}

export default function Wpb0525sReadinessCard({
  readiness,
  onEnableNoChargeMode,
}: Wpb0525sReadinessCardProps) {
  const { t } = useI18n();

  return (
    <div className={`qi2-ready-card ${readiness.allReady ? "qi2-ready-card--pass" : "qi2-ready-card--warn"}`}>
      <div className="qi2-ready-card__head">
        <div className="qi2-ready-card__title-wrap">
          <div className="qi2-ready-steps" aria-hidden="true">
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`qi2-ready-step ${idx < readiness.passedCount ? "is-done" : ""}`}
              />
            ))}
          </div>
          <span className="qi2-ready-card__title">
            {readiness.allReady ? t("qi2_0525s_ready_title_pass") : t("qi2_0525s_ready_title_warn")}
          </span>
        </div>
        <span
          className={`qi2-ready-card__badge ${readiness.allReady ? "qi2-ready-card__badge--pass" : "qi2-ready-card__badge--warn"}`}
        >
          <span className="qi2-ready-card__dot" aria-hidden="true" />
          {readiness.allReady
            ? t("qi2_0525s_ready_badge_pass")
            : t("qi2_0525s_ready_badge_warn", { passed: readiness.passedCount })}
        </span>
      </div>

      <div className="qi2-check-list">
        <div className={`qi2-check-row ${readiness.pauseModeReady ? "qi2-check-row--pass" : "qi2-check-row--fail"}`}>
          <div className="qi2-check-row__main">
            <CheckStatusIcon passed={readiness.pauseModeReady} />
            <span>{readiness.pauseModeReady ? t("qi2_0525s_chk_mode_ok") : t("qi2_0525s_chk_mode_fail")}</span>
          </div>
          {readiness.pauseModeReady ? (
            <span className="pill pill--green">{t("qi2_0525s_item_pass")}</span>
          ) : onEnableNoChargeMode ? (
            <button type="button" className="ui-btn ui-btn--mode-off ui-btn--sm" onClick={onEnableNoChargeMode}>
              {t("qi2_btn_enable_pause_mode")}
            </button>
          ) : (
            <span className="pill pill--red">{t("qi2_0525s_item_fail")}</span>
          )}
        </div>

        <div className={`qi2-check-row ${readiness.usbIdleReady ? "qi2-check-row--pass" : "qi2-check-row--fail"}`}>
          <div className="qi2-check-row__main">
            <CheckStatusIcon passed={readiness.usbIdleReady} />
            <span>{readiness.usbIdleReady ? t("qi2_0525s_chk_usb_ok") : t("qi2_0525s_chk_usb_fail")}</span>
          </div>
          <span className={`pill ${readiness.usbIdleReady ? "pill--green" : "pill--red"}`}>
            {readiness.usbIdleReady ? t("qi2_0525s_item_pass") : t("qi2_0525s_item_fail")}
          </span>
        </div>

        <div className={`qi2-check-row ${readiness.wirelessAwakeReady ? "qi2-check-row--pass" : "qi2-check-row--fail"}`}>
          <div className="qi2-check-row__main">
            <CheckStatusIcon passed={readiness.wirelessAwakeReady} />
            <span>
              {readiness.wirelessAwakeReady
                ? t("qi2_0525s_chk_wake_ok", { current: readiness.absCurrentMa })
                : readiness.usbIdleReady
                  ? t("qi2_0525s_chk_wake_fail_idle")
                  : t("qi2_0525s_chk_wake_fail_usb")}
            </span>
          </div>
          <span className={`pill ${readiness.wirelessAwakeReady ? "pill--green" : "pill--red"}`}>
            {readiness.wirelessAwakeReady ? t("qi2_0525s_item_pass") : t("qi2_0525s_item_fail")}
          </span>
        </div>
      </div>
    </div>
  );
}
