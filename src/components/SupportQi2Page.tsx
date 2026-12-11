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
import Wpb0525sReadinessCard, { Wpb0525sGuideButton } from "./Wpb0525sReadinessCard.js";

const AUTO_REFRESH_INTERVAL_MS = 3000;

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
  const [guideExpanded, setGuideExpanded] = useState(false);

  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const clientRef = useRef<HidClient | null>(null);
  const helloRef = useRef<HandshakeResult | null>(null);
  const batteryRef = useRef<BatteryInfo | null>(null);
  const noChargeModeRef = useRef(true);
  const busyRef = useRef(false);
  const pollingRef = useRef(false);
  const readinessTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bgPollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bgHeartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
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

  const stopBackgroundComm = useCallback(() => {
    stopReadinessTimer();
    if (bgPollTimerRef.current) {
      clearInterval(bgPollTimerRef.current);
      bgPollTimerRef.current = null;
    }
    if (bgHeartbeatTimerRef.current) {
      clearInterval(bgHeartbeatTimerRef.current);
      bgHeartbeatTimerRef.current = null;
    }
  }, [stopReadinessTimer]);

  const pollLiveBatteryOnce = useCallback((client: HidClient, silent = false) => {
    if (!client?.opened || busyRef.current || pollingRef.current) return;
    pollingRef.current = true;
    void client
      .getBatteryInfo({ silent })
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
  }, []);

  const startBackgroundComm = useCallback((client: HidClient) => {
    stopBackgroundComm();
    if (noChargeModeRef.current || !client?.opened) return;
    pollLiveBatteryOnce(client, false);
    bgPollTimerRef.current = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      pollLiveBatteryOnce(client, false);
    }, AUTO_REFRESH_INTERVAL_MS);
    bgHeartbeatTimerRef.current = setInterval(() => {
      if (!busyRef.current && client.opened) {
        void client.sendHeartbeat();
      }
    }, TIMEOUT_MS.HEARTBEAT_INTERVAL);
  }, [pollLiveBatteryOnce, stopBackgroundComm]);

  const teardownClient = useCallback(async () => {
    stopBackgroundComm();
    const client = clientRef.current;
    clientRef.current = null;
    helloRef.current = null;
    batteryRef.current = null;
    noChargeModeRef.current = true;
    setNoChargeModeState(true);
    if (client) {
      await client.close().catch(() => {});
    }
  }, [stopBackgroundComm]);

  const setNoChargeMode = useCallback((enabled: boolean) => {
    noChargeModeRef.current = enabled;
    setNoChargeModeState(enabled);
    const client = clientRef.current;
    if (!client?.opened) return;
    if (enabled) {
      stopBackgroundComm();
      appendLog({
        at: new Date().toISOString(),
        direction: "INFO",
        label: "WebHID communication paused",
        hex: "",
      });
    } else {
      startBackgroundComm(client);
      appendLog({
        at: new Date().toISOString(),
        direction: "INFO",
        label: "WebHID communication resumed",
        hex: "",
      });
    }
  }, [appendLog, startBackgroundComm, stopBackgroundComm]);

  const attachDeviceSession = useCallback(async (transport: HidTransport): Promise<{ client: HidClient; helloInfo: HandshakeResult }> => {
    await teardownClient();
    const client = new HidClient(transport, {
      onLog: appendLog,
      onDisconnect: () => {
        stopBackgroundComm();
        clientRef.current = null;
        helloRef.current = null;
        batteryRef.current = null;
        noChargeModeRef.current = true;
        setNoChargeModeState(true);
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
    startBackgroundComm(client);
    return { client, helloInfo };
  }, [appendLog, startBackgroundComm, stopBackgroundComm, teardownClient]);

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
  const show0525sFirstTimeCard =
    qi2Status?.enabled !== true &&
    isFirstTimeWpb0525sDevice({
      is0525s,
      qi2Enabled: qi2Status ? qi2Status.enabled : null,
      serialNumber: hello?.serialNumber,
      sessionEverEnabled: qi2EverEnabled,
    });

  useEffect(() => {
    if (!show0525sFirstTimeCard) {
      setGuideExpanded(false);
    }
  }, [show0525sFirstTimeCard, hello?.serialNumber]);

  useEffect(() => {
    stopReadinessTimer();
    if (!show0525sFirstTimeCard || !guideExpanded || !noChargeMode || busy) return undefined;

    const pollOnce = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const client = clientRef.current;
      if (client?.opened) {
        pollLiveBatteryOnce(client, true);
      }
    };
    pollOnce();
    readinessTimerRef.current = setInterval(pollOnce, TIMEOUT_MS.READINESS_POLL);

    return () => stopReadinessTimer();
  }, [busy, guideExpanded, noChargeMode, pollLiveBatteryOnce, show0525sFirstTimeCard, stopReadinessTimer]);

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

  useEffect(() => {
    setTrialError((prev) => {
      if (!prev) return prev;
      if (prev === "qi2_err_pause_mode_off" && noChargeMode) return "";
      if (prev === "qi2_err_usb_power_active" && liveChargeState === 0) return "";
      if (prev === "qi2_err_0525s_wireless_asleep" && readiness.wirelessAwakeReady) return "";
      return prev;
    });
  }, [liveChargeState, noChargeMode, readiness.wirelessAwakeReady]);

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
        <div className="card-head-row" style={{ marginBottom: 12 }}>
          <div className="card-title-base">{t("support_qi2_trial_title")}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {hello && (
              <button
                type="button"
                className={`ui-btn ui-btn--sm ${noChargeMode ? "ui-btn--mode-on" : "ui-btn--mode-off"}`}
                onClick={() => setNoChargeMode(!noChargeMode)}
              >
                {noChargeMode ? t("webhid_mode_btn_on") : t("webhid_mode_btn_off")}
              </button>
            )}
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

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          {show0525sFirstTimeCard && (
            <Wpb0525sGuideButton
              readiness={readiness}
              expanded={guideExpanded}
              onToggleExpand={() => setGuideExpanded((v) => !v)}
            />
          )}
          <button type="button" className="ui-btn ui-btn--primary" disabled={busy} onClick={() => { void runTrial(true); }}>
            {t("support_qi2_trial_on")}
          </button>
          <button type="button" className="ui-btn ui-btn--neutral" disabled={busy} onClick={() => { void runTrial(false); }}>
            {t("support_qi2_trial_off")}
          </button>
          <span className={`pill pill--${currentState.tone}`}>当前状态：{currentState.text}</span>
        </div>

        {trialError && (
          <p style={{ margin: "0 0 12px", fontSize: 12.5, fontWeight: 500, color: "var(--red-text)" }}>
            {t(trialError)}
          </p>
        )}

        {!noChargeMode && hello && !show0525sFirstTimeCard && (
          <div className="qi2-mode-off-bar" style={{ marginBottom: 12 }}>
            <span>{t("webhid_mode_off_warn")}</span>
            <button type="button" className="ui-btn ui-btn--amber ui-btn--sm" onClick={() => setNoChargeMode(true)}>
              {t("qi2_btn_enable_pause_mode")}
            </button>
          </div>
        )}

        {show0525sFirstTimeCard && guideExpanded && (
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
                <span className={`proto-dir ${l.direction === "TX" ? "proto-dir--tx" : l.direction === "RX" ? "proto-dir--rx" : l.direction === "INFO" ? "proto-dir--info" : "proto-dir--err"}`}>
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
