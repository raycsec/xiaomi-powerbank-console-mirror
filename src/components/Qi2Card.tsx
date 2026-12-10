import type { PowerBankModelConfig, Qi2Status } from "../types/domain.js";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../context/I18nContext.js";
import {
  evaluateWpb0525sProtocolParity,
  getLoadedWpb0525sTestPack,
  isWpb0525sDevice,
  loadWpb0525sTestPack,
  type Wpb0525sTestPack,
} from "../services/wpb0525sPack.js";

const STAGE_KEY_MAP: Record<string, string> = {
  handshake: "qi2_stage_handshake",
  writing: "qi2_stage_writing",
  readback: "qi2_stage_readback",
};

export interface Qi2CardProps {
  modelConfig?: PowerBankModelConfig | null;
  qi2Status?: Qi2Status | null;
  chargeState?: number;
  noChargeMode?: boolean;
  busy?: boolean;
  stage?: string;
  error?: string;
  onToggle: (targetEnabled: boolean) => void;
}

export default function Qi2Card({
  modelConfig,
  qi2Status,
  chargeState = 0,
  noChargeMode = true,
  busy = false,
  stage = "",
  error = "",
  onToggle,
}: Qi2CardProps) {
  const { t } = useI18n();
  const [testPack, setTestPack] = useState<Wpb0525sTestPack>(() => getLoadedWpb0525sTestPack());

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
  if (!qi2 || qi2.mode === "none") return null;

  const is0525s = isWpb0525sDevice(modelConfig?.model, modelConfig?.id, testPack);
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
      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div>
            <h2 className="card-title-base">{t("qi2_card_unsupported_title")}</h2>
            <p className="card-subtitle">{t("qi2_card_unsupported_desc")}</p>
          </div>
          <span className="badge badge--red">{modelConfig?.model}</span>
        </div>
        {testSitePromptNode}
      </section>
    );
  }

  const enabled = qi2Status?.enabled === true;
  const isExperimental = qi2.mode === "experimental";
  const show0525sFirstUnlockNotice = is0525s && !enabled;
  const busyText = stage && STAGE_KEY_MAP[stage] ? t(STAGE_KEY_MAP[stage]) : t(enabled ? "qi2_btn_working" : "qi2_btn_enabling");

  return (
    <section className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2 className="card-title-base" style={{ margin: 0 }}>
              {enabled ? t("qi2_card_title_on") : t("qi2_card_title_off")}
            </h2>
            {enabled && <span className="badge badge--green">{t("qi2_btn_enabled")}</span>}
            {noChargeMode && (
              <span className={`pill ${chargeState === 0 ? "pill--green" : "pill--amber"}`}>
                {chargeState === 0 ? t("webhid_usb_ok") : t("webhid_usb_warn")}
              </span>
            )}
          </div>
          <p className="card-subtitle" style={{ marginTop: 4 }}>
            {enabled ? t("qi2_card_desc_on") : t("qi2_card_desc_off")}
          </p>
          {!show0525sFirstUnlockNotice && (!enabled || Boolean(error)) && (
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--text-secondary)" }}>
              {t("qi2_cable_tip")}
            </p>
          )}
          {isExperimental && (
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--amber-text)" }}>
              {t("qi2_card_experimental_tip")}
            </p>
          )}
          {error && <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--red-text)" }}>{error}</p>}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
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

      {show0525sFirstUnlockNotice && (
        <div
          style={{
            marginTop: 12,
            padding: "10px 12px",
            borderRadius: 10,
            background: "var(--amber-bg)",
            border: "1px solid var(--amber-border)",
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--amber-text)" }}>
            {t("qi2_0525s_unopened_title")}
          </div>
          <div style={{ fontSize: 12.5, lineHeight: 1.6, color: "var(--text-primary)", marginTop: 3 }}>
            {t("qi2_0525s_unopened_desc")}
          </div>
        </div>
      )}

      {testSitePromptNode}
    </section>
  );
}
