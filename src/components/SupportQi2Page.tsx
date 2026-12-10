import type {
  BatteryInfo,
  HandshakeResult,
  HidLogEntry,
  HidTransport,
  PowerBankModelConfig,
  Qi2ProtocolId,
  Qi2Status,
} from "../types/domain.js";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { getQi2ModelGroups } from "../config/models.js";
import { useI18n } from "../context/I18nContext.js";
import { HidClient } from "../hid/HidClient.js";
import { WebHidTransport } from "../hid/WebHidTransport.js";
import { TIMEOUT_MS } from "../protocol/constants.js";
import {
  classifyQi2ToggleError,
  evaluateWpb0525sReadiness,
  hasDeviceEverEnabledQi2,
  isFirstTimeWpb0525sDevice,
  markDeviceQi2EverEnabled,
} from "../protocol/qi2Readiness.js";
import Wpb0525sReadinessCard from "./Wpb0525sReadinessCard.js";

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
  const [noChargeMode, setNoChargeModeState] = useState(true);
  const [hello, setHello] = useState<HandshakeResult | null>(null);
  const [battery, setBattery] = useState<BatteryInfo | null>(null);
  const [qi2Status, setQi2Status] = useState<Qi2Status | null>(null);
  const [qi2EverEnabled, setQi2EverEnabled] = useState(false);
  const [trialError, setTrialError] = useState("");

  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const clientRef = useRef<HidClient | null>(null);
  const helloRef = useRef<HandshakeResult | null>(null);
  const batteryRef = useRef<BatteryInfo | null>(null);
  const noChargeModeRef = useRef(true);
  const busyRef = useRef(false);
  const pollingRef = useRef(false);
  const readinessTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const logsRef = useRef<HidLogEntry[]>([]);
  const recoveryTriedRef = useRef(false);

  const appendLog = useCallback((entry: HidLogEntry) => {
    const next = [...logsRef.current.slice(-299), entry];
    logsRef.current = next;
    setTrialLog(next);
  }, []);

  const stopReadinessTimer = useCallback(() => {
    if (readinessTimerRef.current) {
      clearInterval(readinessTimerRef.current);
      readinessTimerRef.current = null;
    }
  }, []);

  const teardownClient = useCallback(async () => {
    stopReadinessTimer();
    const client = clientRef.current;
    clientRef.current = null;
    helloRef.current = null;
    batteryRef.current = null;
    if (client) {
      await client.close().catch(() => {});
    }
  }, [stopReadinessTimer]);

  const setNoChargeMode = useCallback((enabled: boolean) => {
    noChargeModeRef.current = enabled;
    setNoChargeModeState(enabled);
  }, []);

  const attachDeviceSession = useCallback(async (transport: HidTransport): Promise<{ client: HidClient; helloInfo: HandshakeResult }> => {
    await teardownClient();
    const client = new HidClient(transport, {
      onLog: appendLog,
      onDisconnect: () => {
        stopReadinessTimer();
        clientRef.current = null;
        helloRef.current = null;
        batteryRef.current = null;
        setHello(null);
        setBattery(null);
        setQi2Status(null);
      },
    });
    await client.open();
    const helloInfo = await client.handshake();
    clientRef.current = client;
    helloRef.current = helloInfo;
    setHello(helloInfo);
    setQi2EverEnabled(hasDeviceEverEnabledQi2(helloInfo.serialNumber));

    if (!helloInfo.isEcho) {
      try {
        const batt = await client.getBatteryInfo({ silent: true });
        batteryRef.current = batt;
        setBattery(batt);
      } catch {}
      try {
        const st = await client.getQi2Status();
        setQi2Status(st);
        if (st.enabled) {
          setQi2EverEnabled(true);
          markDeviceQi2EverEnabled(helloInfo.serialNumber);
        }
      } catch {}
    }
    return { client, helloInfo };
  }, [appendLog, stopReadinessTimer, teardownClient]);

  useEffect(() => {
    const el = logBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [trialLog]);

  useEffect(() => {
    if (recoveryTriedRef.current) return;
    recoveryTriedRef.current = true;
    void (async () => {
      try {
        const transport = await WebHidTransport.findAuthorizedForRecovery();
        if (!transport || busyRef.current || clientRef.current?.opened) return;
        await attachDeviceSession(transport);
      } catch {}
    })();
  }, [attachDeviceSession]);

  const is0525s = hello?.modelId === 10 || hello?.modelConfig?.model === "WPB0525S";
  const show0525sFirstTimeCard = isFirstTimeWpb0525sDevice({
    is0525s,
    qi2Enabled: qi2Status ? qi2Status.enabled : null,
    serialNumber: hello?.serialNumber,
    sessionEverEnabled: qi2EverEnabled,
  });

  useEffect(() => {
    stopReadinessTimer();
    if (!show0525sFirstTimeCard || busy) return undefined;

    readinessTimerRef.current = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      const client = clientRef.current;
      if (!client?.opened || busyRef.current || pollingRef.current) return;
      pollingRef.current = true;
      void client
        .getBatteryInfo({ silent: true })
        .then((batt) => {
          if (client.opened && !busyRef.current) {
            batteryRef.current = batt;
            setBattery(batt);
          }
        })
        .catch(() => {})
        .finally(() => {
          pollingRef.current = false;
        });
    }, TIMEOUT_MS.READINESS_POLL);

    return () => stopReadinessTimer();
  }, [busy, show0525sFirstTimeCard, stopReadinessTimer]);

  useEffect(() => () => { void teardownClient(); }, [teardownClient]);

  const runTrial = async (targetEnabled: boolean) => {
    if (busyRef.current) return;
    busyRef.current = true;
    stopReadinessTimer();
    setBusy(true);
    setTrialError("");
    setCurrentState({ tone: "blue", text: targetEnabled ? "开启中…" : "关闭中…" });

    try {
      let client = clientRef.current;
      let helloInfo = helloRef.current;

      if (!client?.opened || !helloInfo) {
        logsRef.current = [];
        setTrialLog([]);
        const transport = await WebHidTransport.request();
        if (!transport) {
          setCurrentState({ tone: "gray", text: "已取消" });
          return;
        }
        const session = await attachDeviceSession(transport);
        client = session.client;
        helloInfo = session.helloInfo;
      }

      const protocols = buildDualPollProtocols(helloInfo);
      const res = await client.setQi2(targetEnabled, protocols);
      const isEnabledNow = res.status?.enabled ?? targetEnabled;
      setQi2Status(res.status);
      if (isEnabledNow) {
        setQi2EverEnabled(true);
        markDeviceQi2EverEnabled(helloInfo.serialNumber);
      }
      setCurrentState({
        tone: "green",
        text: isEnabledNow ? "已开启" : "已关闭",
      });
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      appendLog({ at: new Date().toISOString(), direction: "ERROR", label: rawMessage, hex: "" });
      const latestBatt = batteryRef.current;
      const latestHello = helloRef.current;
      setTrialError(
        classifyQi2ToggleError({
          rawMessage,
          targetEnabled,
          modelId: latestHello?.modelId,
          noChargeMode: noChargeModeRef.current,
          chargeState: latestBatt?.chargeState ?? latestHello?.chargeState ?? 0,
          batteryCurrent: latestBatt?.current,
        }),
      );
      setCurrentState({ tone: "red", text: "失败" });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const liveChargeState = battery?.chargeState ?? hello?.chargeState ?? 0;
  const readiness = evaluateWpb0525sReadiness({
    noChargeMode,
    chargeState: liveChargeState,
    batteryCurrent: battery?.current ?? null,
  });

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
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: 12.5,
                color: "var(--text-secondary)",
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              <input
                type="checkbox"
                checked={noChargeMode}
                onChange={(e) => setNoChargeMode(e.target.checked)}
              />
              <span>{t("webhid_mode_label")}</span>
            </label>
            <button
              type="button"
              className="ui-btn ui-btn--neutral ui-btn--sm"
              onClick={() => navigator.clipboard?.writeText(trialLog.map((l: HidLogEntry) => `${l.direction} ${l.label} ${l.hex}`).join("\n"))}
            >
              {t("trial_copy_log")}
            </button>
            <button
              type="button"
              className="ui-btn ui-btn--neutral ui-btn--sm"
              onClick={() => {
                logsRef.current = [];
                setTrialLog([]);
              }}
            >
              {t("trial_clear_log")}
            </button>
          </div>
        </div>
        <p className="card-subtitle" style={{ marginBottom: 12 }}>
          {t("qi2_cable_tip")} {t("support_qi2_trial_warn")}
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <button type="button" className="ui-btn ui-btn--primary" disabled={busy} onClick={() => { void runTrial(true); }}>
            {t("support_qi2_trial_on")}
          </button>
          <button type="button" className="ui-btn ui-btn--neutral" disabled={busy} onClick={() => { void runTrial(false); }}>
            {t("support_qi2_trial_off")}
          </button>
          <span className={`pill pill--${currentState.tone}`}>当前状态：{currentState.text}</span>
          {show0525sFirstTimeCard && (
            <span className={`qi2-switch-hint ${readiness.allReady ? "qi2-switch-hint--pass" : "qi2-switch-hint--warn"}`}>
              {readiness.allReady
                ? t("qi2_0525s_switch_hint_pass")
                : t("qi2_0525s_switch_hint_warn", { passed: readiness.passedCount })}
            </span>
          )}
          {!show0525sFirstTimeCard && !noChargeMode && (
            <span className="qi2-switch-hint qi2-switch-hint--warn">{t("webhid_mode_off_warn")}</span>
          )}
        </div>
        {trialError && (
          <p style={{ margin: "0 0 12px", fontSize: 12.5, fontWeight: 500, color: "var(--red-text)" }}>
            {t(trialError)}
          </p>
        )}
        {!noChargeMode && !show0525sFirstTimeCard && (
          <div className="qi2-mode-off-bar" style={{ marginBottom: 12 }}>
            <span>{t("webhid_mode_off_banner")}</span>
            <button type="button" className="ui-btn ui-btn--amber ui-btn--sm" onClick={() => setNoChargeMode(true)}>
              {t("qi2_btn_enable_pause_mode")}
            </button>
          </div>
        )}
        {show0525sFirstTimeCard && (
          <div style={{ marginBottom: 12 }}>
            <Wpb0525sReadinessCard
              readiness={readiness}
              onEnableNoChargeMode={() => setNoChargeMode(true)}
            />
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
