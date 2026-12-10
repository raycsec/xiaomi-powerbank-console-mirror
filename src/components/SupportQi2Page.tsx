import type {
  HandshakeResult,
  HidLogEntry,
  PowerBankModelConfig,
  Qi2ProtocolId,
} from "../types/domain.js";
import React, { useEffect, useRef, useState } from "react";
import { getQi2ModelGroups } from "../config/models.js";
import { useI18n } from "../context/I18nContext.js";
import { HidClient } from "../hid/HidClient.js";
import { WebHidTransport } from "../hid/WebHidTransport.js";

export function buildDualPollProtocols(hello: HandshakeResult): Qi2ProtocolId[] {
  if (hello.isEcho) return ["legacy"];
  const configuredFirst = hello.modelConfig?.capabilities?.qi2?.protocols?.[0];
  return configuredFirst === "legacy" ? ["legacy", "encrypted"] : ["encrypted", "legacy"];
}

export default function SupportQi2Page() {
  const { lang, t } = useI18n();
  const groups = getQi2ModelGroups();
  const [trialLog, setTrialLog] = useState<HidLogEntry[]>([]);
  const [currentState, setCurrentState] = useState<{ tone: string; text: string }>({ tone: "gray", text: "待测试" });
  const [busy, setBusy] = useState(false);
  const [show0525sNotice, setShow0525sNotice] = useState(false);
  const logBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = logBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [trialLog]);

  const runTrial = async (targetEnabled: boolean) => {
    setBusy(true);
    setShow0525sNotice(false);
    setCurrentState({ tone: "blue", text: targetEnabled ? "开启中…" : "关闭中…" });
    const collected: HidLogEntry[] = [];
    setTrialLog([]);
    let client: HidClient | null = null;

    try {
      const transport = await WebHidTransport.request();
      if (!transport) {
        setCurrentState({ tone: "gray", text: "已取消" });
        return;
      }
      client = new HidClient(transport, {
        onLog: (entry: HidLogEntry) => {
          collected.push(entry);
          setTrialLog([...collected]);
        },
      });
      await client.open();
      const hello = await client.handshake();
      const protocols = buildDualPollProtocols(hello);
      const res = await client.setQi2(targetEnabled, protocols);
      const isEnabledNow = res.status?.enabled ?? targetEnabled;
      if (isEnabledNow) setShow0525sNotice(false);
      setCurrentState({
        tone: "green",
        text: isEnabledNow ? "已开启" : "已关闭",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      collected.push({ at: new Date().toISOString(), direction: "ERROR", label: msg, hex: "" });
      setTrialLog([...collected]);
      setCurrentState({ tone: "red", text: "失败" });
    } finally {
      if (client) await client.close().catch(() => {});
      setBusy(false);
    }
  };

  return (
    <div style={{ maxWidth: 800, margin: "0 auto" }}>
      <div className="card">
        <h1 className="card-title-xl">{t("support_qi2_title")}</h1>
        <p className="card-subtitle">{t("support_qi2_subtitle")}</p>
      </div>

      <div style={{ fontSize: 14, fontWeight: 700, margin: "16px 4px 10px" }}>{t("support_qi2_group_supported")}</div>
      {groups.supported.map((m: PowerBankModelConfig, idx: number) => (
        <div key={m.model} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 22px", marginTop: idx ? 10 : 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{idx + 1}. {lang === "en" ? m.nameEn : m.name}</div>
          <span className="pill pill--blue">{m.model}</span>
        </div>
      ))}

      <div style={{ fontSize: 14, fontWeight: 700, margin: "18px 4px 10px" }}>{t("support_qi2_group_experimental")}</div>
      <p style={{ margin: "0 4px 4px", fontSize: 12, color: "var(--amber-text)" }}>{t("support_qi2_experimental_note")}</p>
      {groups.experimental.map((m: PowerBankModelConfig, idx: number) => (
        <div key={m.model} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 22px", marginTop: idx ? 10 : 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{idx + 1}. {lang === "en" ? m.nameEn : m.name}</div>
          <span className="pill pill--amber">{m.model} · {t("models_qi2_experimental")}</span>
        </div>
      ))}

      {groups.unsupportedFirmware.length > 0 && (
        <>
          <div style={{ fontSize: 14, fontWeight: 700, margin: "18px 4px 10px" }}>{t("support_qi2_group_unsupported")}</div>
          {groups.unsupportedFirmware.map((m: PowerBankModelConfig, idx: number) => (
            <div key={m.model} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 22px", marginTop: idx ? 10 : 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{idx + 1}. {lang === "en" ? m.nameEn : m.name}</div>
              <span className="pill pill--red">{m.model} · {t("support_qi2_group_unsupported")}</span>
            </div>
          ))}
        </>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-head-row" style={{ marginBottom: 8 }}>
          <div className="card-title-base">{t("support_qi2_trial_title")}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="ui-btn ui-btn--neutral ui-btn--sm"
              onClick={() => navigator.clipboard?.writeText(trialLog.map((l: HidLogEntry) => `${l.direction} ${l.label} ${l.hex}`).join("\n"))}
            >
              {t("trial_copy_log")}
            </button>
            <button type="button" className="ui-btn ui-btn--neutral ui-btn--sm" onClick={() => setTrialLog([])}>
              {t("trial_clear_log")}
            </button>
          </div>
        </div>
        <p className="card-subtitle" style={{ marginBottom: 12 }}>
          {t("qi2_cable_tip")} {t("support_qi2_trial_warn")}
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <button type="button" className="ui-btn ui-btn--primary" disabled={busy} onClick={() => runTrial(true)}>
            {t("support_qi2_trial_on")}
          </button>
          <button type="button" className="ui-btn ui-btn--neutral" disabled={busy} onClick={() => runTrial(false)}>
            {t("support_qi2_trial_off")}
          </button>
          <span className={`pill pill--${currentState.tone}`}>当前状态：{currentState.text}</span>
        </div>
        {show0525sNotice && (
          <div
            style={{
              marginBottom: 12,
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
        <div ref={logBoxRef} className="proto-log-box">
          {trialLog.length ? (
            trialLog.map((l: HidLogEntry, idx: number) => (
              <div key={idx} className="proto-log-row">
                <span className={`proto-dir ${l.direction === "TX" ? "proto-dir--tx" : l.direction === "RX" ? "proto-dir--rx" : "proto-dir--err"}`}>
                  {l.direction}
                </span>
                <span className="proto-label">{l.label}</span>
                <span className="proto-hex mono">{l.hex}</span>
              </div>
            ))
          ) : (
            <div className="card-subtitle">{t("protocol_empty")}</div>
          )}
        </div>
      </div>
    </div>
  );
}
