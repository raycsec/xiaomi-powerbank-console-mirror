import type { PowerBankModelConfig, Qi2Status } from "../types/domain.js";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../context/I18nContext.js";
import { evaluateWpb0525sReadiness, isFirstTimeWpb0525sDevice } from "../protocol/qi2Readiness.js";
import {
  evaluateWpb0525sProtocolParity,
  getLoadedWpb0525sTestPack,
  isWpb0525sDevice,
  loadWpb0525sTestPack,
  type Wpb0525sTestPack,
} from "../services/wpb0525sPack.js";
import Wpb0525sReadinessCard, { Wpb0525sGuideButton } from "./Wpb0525sReadinessCard.js";

const STAGE_KEY_MAP: Record<string, string> = {
  handshake: "qi2_stage_handshake",
  writing: "qi2_stage_writing",
  readback: "qi2_stage_readback",
};

function Qi2WirelessIcon({ tone }: { tone: "on" | "off" | "unsupported" }) {
  return (
    <div className={`qi2-feature-icon qi2-feature-icon--${tone}`} aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M13.2 3.5L7.8 12.6H12.2L10.8 20.5L16.2 11.4H11.8L13.2 3.5Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M5.6 7.8C3.9 9.8 3.9 14.2 5.6 16.2M18.4 7.8C20.1 9.8 20.1 14.2 18.4 16.2"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export interface Qi2CardProps {
  modelConfig?: PowerBankModelConfig | null;
  serialNumber?: string | null;
  qi2Status?: Qi2Status | null;
  qi2EverEnabled?: boolean;
  chargeState?: number;
  batteryCurrent?: number | null;
  noChargeMode?: boolean;
  busy?: boolean;
  stage?: string;
  error?: string;
  onEnableNoChargeMode?: () => void;
  onGuideExpandedChange?: (expanded: boolean) => void;
  onToggle: (targetEnabled: boolean) => void;
}

export default function Qi2Card({
  modelConfig,
  serialNumber = null,
  qi2Status,
  qi2EverEnabled = false,
  chargeState = 0,
  batteryCurrent = null,
  noChargeMode = true,
  busy = false,
  stage = "",
  error = "",
  onEnableNoChargeMode,
  onGuideExpandedChange,
  onToggle,
}: Qi2CardProps) {
  const { t } = useI18n();
  const [testPack, setTestPack] = useState<Wpb0525sTestPack>(() => getLoadedWpb0525sTestPack());
  const [guideExpanded, setGuideExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    void loadWpb0525sTestPack().then((pack) => {
      if (active) setTestPack(pack);
    });
    return () => {
      active = false;
    };
  }, []);

  const qi2 = modelConfig?.capabilities?.qi2;
  const is0525s = isWpb0525sDevice(modelConfig?.model, modelConfig?.id, testPack);
  const enabled = qi2Status?.enabled === true;
  const show0525sFirstTimeCard =
    !enabled &&
    isFirstTimeWpb0525sDevice({
      is0525s,
      qi2Enabled: qi2Status ? qi2Status.enabled : null,
      serialNumber,
      sessionEverEnabled: qi2EverEnabled,
    });

  useEffect(() => {
    if (!show0525sFirstTimeCard) {
      setGuideExpanded(false);
    }
  }, [show0525sFirstTimeCard, serialNumber]);

  useEffect(() => {
    onGuideExpandedChange?.(Boolean(show0525sFirstTimeCard && guideExpanded));
    return () => {
      onGuideExpandedChange?.(false);
    };
  }, [guideExpanded, onGuideExpandedChange, show0525sFirstTimeCard]);

  if (!qi2 || qi2.mode === "none") return null;

  const parity = evaluateWpb0525sProtocolParity(testPack);
  const showTestSitePrompt = is0525s && parity.shouldShowTestSitePrompt;

  const testSitePromptNode = showTestSitePrompt ? (
    <div
      style={{
        marginTop: 12,
        padding: "10px 12px",
        borderRadius: 10,
        background: "var(--amber-bg)",
        border: "1px solid var(--amber-border)",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        flexWrap: "wrap",
      }}
    >
      <div style={{ minWidth: 0, flex: "1 1 260px" }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--amber-text)" }}>
          {parity.notice.title}
        </div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
          {parity.notice.description}
        </div>
      </div>
      <Link
        to={parity.testSitePath}
        className="ui-btn ui-btn--neutral ui-btn--sm"
        style={{ flexShrink: 0 }}
      >
        {parity.notice.buttonText}
      </Link>
    </div>
  ) : null;

  if (qi2.mode === "unsupported_firmware") {
    return (
      <section className="card qi2-card">
        <div className="qi2-card-hero">
          <div className="qi2-card-hero__info">
            <Qi2WirelessIcon tone="unsupported" />
            <div className="qi2-card-hero__copy">
              <h2 className="card-title-base" style={{ margin: 0 }}>{t("qi2_card_unsupported_title")}</h2>
              <p className="card-subtitle" style={{ marginTop: 3 }}>{t("qi2_card_unsupported_desc")}</p>
            </div>
          </div>
          <span className="badge badge--red">{modelConfig?.model}</span>
        </div>
        {testSitePromptNode}
      </section>
    );
  }

  const isExperimental = qi2.mode === "experimental";
  const readiness = evaluateWpb0525sReadiness({ noChargeMode, chargeState, batteryCurrent });
  const busyText = stage && STAGE_KEY_MAP[stage] ? t(STAGE_KEY_MAP[stage]) : t(enabled ? "qi2_btn_working" : "qi2_btn_enabling");
  const resolvedErrorText = error ? t(error) : "";

  return (
    <section className={`card qi2-card ${enabled ? "qi2-card--enabled" : ""}`}>
      <div className="qi2-card-hero">
        <div className="qi2-card-hero__info">
          <Qi2WirelessIcon tone={enabled ? "on" : "off"} />
          <div className="qi2-card-hero__copy">
            <div className="qi2-card-hero__title-row">
              <h2 className="card-title-base" style={{ margin: 0 }}>
                {enabled ? t("qi2_card_title_on") : t("qi2_card_title_off")}
              </h2>
              {enabled && <span className="badge badge--green">{t("qi2_btn_enabled")}</span>}
              {isExperimental && !enabled && <span className="pill pill--amber">{t("models_qi2_experimental")}</span>}
            </div>
            <p className="card-subtitle" style={{ marginTop: 3 }}>
              {enabled ? t("qi2_card_desc_on") : t("qi2_card_desc_off")}
            </p>
            {resolvedErrorText && (
              <p className="qi2-card-hero__error">
                {resolvedErrorText}
              </p>
            )}
          </div>
        </div>

        <div className="qi2-card-actions">
          {show0525sFirstTimeCard && (
            <Wpb0525sGuideButton
              readiness={readiness}
              expanded={guideExpanded}
              onToggleExpand={() => setGuideExpanded((v) => !v)}
            />
          )}
          {enabled ? (
            qi2.allowDisable && (
              <button type="button" className="ui-btn ui-btn--neutral" disabled={busy} onClick={() => onToggle(false)}>
                {busy ? busyText : t("qi2_btn_disable")}
              </button>
            )
          ) : (
            <button
              type="button"
              className="ui-btn ui-btn--primary"
              disabled={busy}
              onClick={() => onToggle(true)}
            >
              {busy ? busyText : isExperimental ? t("qi2_btn_try") : t("qi2_btn_enable")}
            </button>
          )}
        </div>
      </div>

      {!noChargeMode && !enabled && !show0525sFirstTimeCard && (
        <div className="qi2-mode-off-bar">
          <span>{t("webhid_mode_off_warn")}</span>
          {onEnableNoChargeMode && (
            <button type="button" className="ui-btn ui-btn--mode-off ui-btn--sm" onClick={onEnableNoChargeMode}>
              {t("qi2_btn_enable_pause_mode")}
            </button>
          )}
        </div>
      )}

      {show0525sFirstTimeCard && guideExpanded && (
        <Wpb0525sReadinessCard readiness={readiness} onEnableNoChargeMode={onEnableNoChargeMode} />
      )}

      {testSitePromptNode}
    </section>
  );
}
