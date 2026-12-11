import type {
  BatteryIdInfo,
  BatteryInfo,
  CellStatus,
  HandshakeResult,
  HidLogEntry,
  HidTransport,
  HistoryEntry,
  Qi2Status,
  SessionAlert,
  TempModelInfo,
} from "../types/domain.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { HidClient } from "../hid/HidClient.js";
import { WebHidTransport } from "../hid/WebHidTransport.js";
import { shouldQueryTempModel } from "../protocol/cellIdentity.js";
import { TIMEOUT_MS, WIRELESS_WAKE_MIN_CURRENT_MA } from "../protocol/constants.js";
import {
  classifyQi2ToggleError,
  hasDeviceEverEnabledQi2,
  isFirstTimeWpb0525sDevice,
  markDeviceQi2EverEnabled,
} from "../protocol/qi2Readiness.js";

const AUTO_REFRESH_INTERVAL_MS = 3000;
const MAX_HISTORY_RECORDS = 500;

export function usePowerBank() {
  const [status, setStatus] = useState<"idle" | "connecting" | "connected">("idle");
  const [noChargeMode, setNoChargeModeState] = useState(true);
  const [hello, setHello] = useState<HandshakeResult | null>(null);
  const [battery, setBatteryState] = useState<BatteryInfo | null>(null);
  const [cells, setCells] = useState<CellStatus[]>([]);
  const [cellIds, setCellIds] = useState<Record<number, BatteryIdInfo>>({});
  const [tempModel, setTempModel] = useState<TempModelInfo | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [qi2Status, setQi2StatusState] = useState<Qi2Status | null>(null);
  const [qi2EverEnabled, setQi2EverEnabled] = useState(false);
  const [readinessWatchActive, setReadinessWatchActive] = useState(false);
  const [qi2Busy, setQi2Busy] = useState(false);
  const [qi2Stage, setQi2Stage] = useState("");
  const [qi2Error, setQi2Error] = useState("");
  const [sessionAlert, setSessionAlert] = useState<SessionAlert | null>(null);
  const [logs, setLogs] = useState<HidLogEntry[]>([]);

  const clientRef = useRef<HidClient | null>(null);
  const helloRef = useRef<HandshakeResult | null>(null);
  const batteryRef = useRef<BatteryInfo | null>(null);
  const noChargeModeRef = useRef(true);
  const workerRef = useRef<Worker | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const readinessTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const logsRef = useRef<HidLogEntry[]>([]);
  const refreshingRef = useRef(false);
  const qi2BusyRef = useRef(false);
  const lastHistoryCountRef = useRef(-1);
  const manualDisconnectedRef = useRef(false);
  const recoveryAttemptedRef = useRef(false);

  const setBattery = useCallback((next: BatteryInfo | null) => {
    batteryRef.current = next;
    setBatteryState(next);
    if (next && next.cellCount === 1) {
      setCells((prev) =>
        prev.length === 1
          ? [
              {
                ...prev[0],
                voltage: next.voltage,
                current: next.current,
                temperature: prev[0].hasTemperatureSensor ? next.temperature : null,
              },
            ]
          : prev,
      );
    }
  }, []);

  const updateQi2Status = useCallback((next: Qi2Status | null, sn?: string | null) => {
    setQi2StatusState(next);
    if (next?.enabled) {
      setQi2EverEnabled(true);
      markDeviceQi2EverEnabled(sn ?? helloRef.current?.serialNumber);
    }
  }, []);

  const appendLog = useCallback((entry: HidLogEntry) => {
    const next = [...logsRef.current.slice(-299), entry];
    logsRef.current = next;
    setLogs(next);
  }, []);

  const stopReadinessPoll = useCallback(() => {
    if (readinessTimerRef.current) {
      clearInterval(readinessTimerRef.current);
      readinessTimerRef.current = null;
    }
  }, []);

  const stopBackgroundTasks = useCallback(() => {
    stopReadinessPoll();
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (workerRef.current) {
      workerRef.current.postMessage({ type: "stop" });
      workerRef.current.terminate();
      workerRef.current = null;
    }
    refreshingRef.current = false;
  }, [stopReadinessPoll]);

  const resetSessionState = useCallback(() => {
    helloRef.current = null;
    noChargeModeRef.current = true;
    setNoChargeModeState(true);
    setStatus("idle");
    setHello(null);
    setBattery(null);
    setCells([]);
    setCellIds({});
    setTempModel(null);
    setHistory([]);
    setQi2StatusState(null);
    setQi2EverEnabled(false);
    setReadinessWatchActive(false);
  }, [setBattery]);

  const applyCellSensorMask = (cellList: CellStatus[], helloInfo: HandshakeResult | null): CellStatus[] => {
    const maxSensors = helloInfo?.modelConfig?.display?.maxTemperatureSensors;
    return maxSensors != null
      ? cellList.map((c, idx) => (idx < maxSensors ? c : { ...c, hasTemperatureSensor: false, temperature: null }))
      : cellList;
  };

  const fetchHistoryIfNeeded = useCallback(async (client: HidClient, batt: BatteryInfo, helloInfo: HandshakeResult | null, force = false) => {
    if (!force && batt.historyErrorCount === lastHistoryCountRef.current) return;
    if (batt.historyErrorCount <= 0) {
      lastHistoryCountRef.current = 0;
      setHistory([]);
      return;
    }
    const minTs = helloInfo?.modelConfig?.capabilities?.historyMinTimestamp ?? 0;
    const totalToFetch = Math.min(MAX_HISTORY_RECORDS, batt.historyErrorCount);
    const all: HistoryEntry[] = [];
    let completedAll = true;

    for (let start = 1; start <= totalToFetch; start += 7) {
      if (!client.opened || qi2BusyRef.current) {
        completedAll = false;
        break;
      }
      const end = Math.min(totalToFetch, start + 6);
      const batch = await client.getHistory(start, end, minTs);
      all.push(...batch);
    }

    if (completedAll) {
      lastHistoryCountRef.current = batt.historyErrorCount;
    }
    if (all.length > 0 || completedAll) {
      setHistory(all.sort((a, b) => b.timestamp - a.timestamp));
    }
  }, []);

  const refreshLive = useCallback(async (client: HidClient, helloInfo: HandshakeResult | null, manual = false) => {
    if (!client?.opened || refreshingRef.current || qi2BusyRef.current || client.qi2InFlight) return;
    refreshingRef.current = true;
    try {
      const batt = await client.getBatteryInfo();
      if (!client.opened || qi2BusyRef.current || client.qi2InFlight) return;
      setBattery(batt);
      if (batt.cellCount > 0) {
        const cellList = await client.getCellStatus(batt.cellCount);
        if (!client.opened || qi2BusyRef.current || client.qi2InFlight) return;
        setCells(applyCellSensorMask(cellList, helloInfo));
      } else {
        setCells([]);
      }
      if (manual && helloInfo?.modelConfig?.capabilities?.qi2?.mode !== "none" && !qi2BusyRef.current && !client.qi2InFlight) {
        try {
          updateQi2Status(await client.getQi2Status(), helloInfo?.serialNumber);
        } catch {}
      }
      if (!client.opened || qi2BusyRef.current || client.qi2InFlight) return;
      await fetchHistoryIfNeeded(client, batt, helloInfo, false);
    } catch {
    } finally {
      refreshingRef.current = false;
    }
  }, [fetchHistoryIfNeeded, setBattery, updateQi2Status]);

  const loadInitialSnapshot = useCallback(async (client: HidClient, helloInfo: HandshakeResult | null) => {
    refreshingRef.current = true;
    try {
      const batt = await client.getBatteryInfo();
      setBattery(batt);

      const cellList = batt.cellCount > 0 ? await client.getCellStatus(batt.cellCount) : [];
      setCells(applyCellSensorMask(cellList, helloInfo));

      const needTempModel = shouldQueryTempModel(
        helloInfo?.modelId,
        Boolean(helloInfo?.modelConfig?.capabilities?.supportsTempModelQuery),
      );
      if (needTempModel) {
        try {
          setTempModel(await client.getTempModel());
        } catch {
          setTempModel(null);
        }
      } else {
        setTempModel(null);
      }

      const ids: Record<number, BatteryIdInfo> = {};
      for (let i = 1; i <= Math.min(batt.cellCount, 8); i += 1) {
        if (!client.opened || qi2BusyRef.current) break;
        try {
          ids[i] = await client.getBatteryId(i);
        } catch {}
      }
      setCellIds(ids);

      if (helloInfo?.modelConfig?.capabilities?.qi2?.mode !== "none") {
        try {
          updateQi2Status(await client.getQi2Status(), helloInfo?.serialNumber);
        } catch {
          updateQi2Status(null, helloInfo?.serialNumber);
        }
      }

      await fetchHistoryIfNeeded(client, batt, helloInfo, true);
    } finally {
      refreshingRef.current = false;
    }
  }, [fetchHistoryIfNeeded, setBattery, updateQi2Status]);

  const startBackgroundTasks = useCallback((client: HidClient, helloInfo: HandshakeResult | null) => {
    stopBackgroundTasks();
    if (noChargeModeRef.current) {
      return;
    }
    if (typeof Worker !== "undefined") {
      const worker = new Worker(new URL("../workers/heartbeat.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = () => {
        if (!qi2BusyRef.current && client.opened) void client.sendHeartbeat();
      };
      worker.postMessage({ type: "start", interval: TIMEOUT_MS.HEARTBEAT_INTERVAL });
      workerRef.current = worker;
    }
    pollTimerRef.current = setInterval(() => {
      void refreshLive(client, helloInfo, false);
    }, AUTO_REFRESH_INTERVAL_MS);
  }, [refreshLive, stopBackgroundTasks]);

  const setNoChargeMode = useCallback((enabled: boolean) => {
    noChargeModeRef.current = enabled;
    setNoChargeModeState(enabled);
    if (enabled) {
      setQi2Error((prev) => (prev === "qi2_err_pause_mode_off" ? "" : prev));
    }
    const client = clientRef.current;
    if (!client?.opened) return;
    if (enabled) {
      stopBackgroundTasks();
      appendLog({
        at: new Date().toISOString(),
        direction: "INFO",
        label: "WebHID communication paused",
        hex: "",
      });
    } else {
      startBackgroundTasks(client, helloRef.current);
      void refreshLive(client, helloRef.current, false);
      appendLog({
        at: new Date().toISOString(),
        direction: "INFO",
        label: "WebHID communication resumed",
        hex: "",
      });
    }
  }, [appendLog, refreshLive, startBackgroundTasks, stopBackgroundTasks]);

  const startSession = useCallback(async (transport: HidTransport, options: { silentRecovery?: boolean } = {}) => {
    setStatus("connecting");
    setQi2Error("");
    if (!options.silentRecovery) {
      setSessionAlert(null);
    }
    lastHistoryCountRef.current = -1;
    logsRef.current = [];
    setLogs([]);

    const client = new HidClient(transport, {
      onLog: appendLog,
      onHeartbeatLost: () => {
        setSessionAlert({
          titleKey: "alert_heartbeat_lost_title",
          bodyKey: "alert_heartbeat_lost_body",
        });
      },
      onDisconnect: () => {
        stopBackgroundTasks();
        clientRef.current = null;
        resetSessionState();
      },
    });
    clientRef.current = client;

    try {
      await client.open();
      const helloInfo = await client.handshake();
      helloRef.current = helloInfo;
      setHello(helloInfo);
      setQi2EverEnabled(hasDeviceEverEnabledQi2(helloInfo.serialNumber));
      await loadInitialSnapshot(client, helloInfo);
      setStatus("connected");
      startBackgroundTasks(client, helloInfo);
    } catch {
      stopBackgroundTasks();
      clientRef.current = null;
      await client.close().catch(() => {});
      resetSessionState();
      if (!options.silentRecovery) {
        setSessionAlert({
          titleKey: "alert_handshake_failed_title",
          bodyKey: "alert_handshake_failed_body",
        });
      }
    }
  }, [appendLog, loadInitialSnapshot, resetSessionState, startBackgroundTasks, stopBackgroundTasks]);

  const connectWebHid = useCallback(async () => {
    manualDisconnectedRef.current = false;
    const transport = await WebHidTransport.request();
    if (!transport) return;
    await startSession(transport, { silentRecovery: false });
  }, [startSession]);

  const recoverOpenedDevice = useCallback(async () => {
    if (manualDisconnectedRef.current || clientRef.current?.opened) return;
    try {
      const transport = await WebHidTransport.findAuthorizedForRecovery();
      if (!transport || manualDisconnectedRef.current || clientRef.current?.opened) return;
      await startSession(transport, { silentRecovery: true });
    } catch {
    }
  }, [startSession]);

  const disconnect = useCallback(async () => {
    manualDisconnectedRef.current = true;
    stopBackgroundTasks();
    const client = clientRef.current;
    clientRef.current = null;
    if (client) await client.disconnect();
    resetSessionState();
  }, [resetSessionState, stopBackgroundTasks]);

  const toggleQi2 = useCallback(async (targetEnabled: boolean) => {
    const client = clientRef.current;
    const qi2Cfg = hello?.modelConfig?.capabilities?.qi2;
    if (!client || !qi2Cfg?.protocols?.length || qi2BusyRef.current) return;
    qi2BusyRef.current = true;
    stopBackgroundTasks();
    setQi2Busy(true);
    setQi2Stage("handshake");
    setQi2Error("");

    try {
      setQi2Stage("writing");
      const result = await client.setQi2(targetEnabled, qi2Cfg.protocols);
      setQi2Stage("readback");
      updateQi2Status(result.status, hello?.serialNumber);
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const latestBatt = batteryRef.current;
      setQi2Error(
        classifyQi2ToggleError({
          rawMessage,
          targetEnabled,
          modelId: hello?.modelId,
          noChargeMode: noChargeModeRef.current,
          chargeState: latestBatt?.chargeState ?? hello?.chargeState ?? 0,
          batteryCurrent: latestBatt?.current,
        }),
      );
    } finally {
      qi2BusyRef.current = false;
      setQi2Stage("");
      setQi2Busy(false);
      if (!noChargeModeRef.current && client.opened) {
        startBackgroundTasks(client, helloRef.current);
      }
    }
  }, [hello, startBackgroundTasks, stopBackgroundTasks, updateQi2Status]);

  useEffect(() => {
    if (!qi2Error) return;
    const chg = battery?.chargeState ?? hello?.chargeState ?? 0;
    const cur = battery?.current ?? 0;
    if (qi2Error === "qi2_err_usb_power_active" && chg === 0) {
      setQi2Error("");
    } else if (qi2Error === "qi2_err_0525s_wireless_asleep" && chg === 0 && Math.abs(cur) >= WIRELESS_WAKE_MIN_CURRENT_MA) {
      setQi2Error("");
    }
  }, [battery, hello, qi2Error]);

  const isFirstTime0525s = isFirstTimeWpb0525sDevice({
    is0525s: hello?.modelId === 10 || hello?.modelConfig?.model === "WPB0525S",
    qi2Enabled: qi2Status ? qi2Status.enabled : null,
    serialNumber: hello?.serialNumber,
    sessionEverEnabled: qi2EverEnabled,
  });
  const shouldWatchReadiness =
    status === "connected" && noChargeMode && !qi2Busy && isFirstTime0525s && readinessWatchActive;

  useEffect(() => {
    stopReadinessPoll();
    if (!shouldWatchReadiness) return undefined;

    const pollOnce = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const client = clientRef.current;
      if (!client?.opened || refreshingRef.current || qi2BusyRef.current || client.qi2InFlight) return;
      refreshingRef.current = true;
      void client
        .getBatteryInfo({ silent: true })
        .then((batt) => {
          if (client.opened && !qi2BusyRef.current) {
            setBattery(batt);
          }
        })
        .catch(() => {})
        .finally(() => {
          refreshingRef.current = false;
        });
    };
    pollOnce();
    readinessTimerRef.current = setInterval(pollOnce, TIMEOUT_MS.READINESS_POLL);

    return () => stopReadinessPoll();
  }, [setBattery, shouldWatchReadiness, stopReadinessPoll]);

  useEffect(() => {
    if (recoveryAttemptedRef.current) return;
    recoveryAttemptedRef.current = true;
    void recoverOpenedDevice();
  }, [recoverOpenedDevice]);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const handleVisibilityChange = () => {
      if (document.hidden) return;
      const client = clientRef.current;
      if (!client?.opened || qi2BusyRef.current || client.lastHeartbeatAt <= 0) return;
      const elapsed = Date.now() - client.lastHeartbeatAt;
      if (elapsed <= TIMEOUT_MS.VISIBILITY_HEARTBEAT_STALE) return;
      if (!noChargeModeRef.current) {
        void client.sendHeartbeat();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(
    () => () => {
      stopBackgroundTasks();
      clientRef.current?.detachSessionWithoutClosing();
      clientRef.current = null;
    },
    [stopBackgroundTasks],
  );

  return {
    client: clientRef.current,
    status,
    isConnected: status === "connected",
    noChargeMode,
    setNoChargeMode,
    hello,
    battery,
    cells,
    cellIds,
    tempModel,
    history,
    qi2Status,
    qi2EverEnabled,
    qi2Busy,
    qi2Stage,
    qi2Error,
    sessionAlert,
    dismissSessionAlert: () => setSessionAlert(null),
    logs,
    appendExternalLog: appendLog,
    connectWebHid,
    recoverOpenedDevice,
    disconnect,
    refresh: () => clientRef.current && refreshLive(clientRef.current, hello, true),
    setReadinessWatchActive,
    toggleQi2,
    clearLogs: () => {
      logsRef.current = [];
      setLogs([]);
    },
  };
}
