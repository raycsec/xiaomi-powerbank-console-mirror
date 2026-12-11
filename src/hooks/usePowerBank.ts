import type {
  BatteryIdInfo,
  BatteryInfo,
  CellStatus,
  HandshakeResult,
  HidLogEntry,
  HidTransport,
  HistoryEntry,
  Qi2Status,
  TempModelInfo,
} from "../types/domain.js";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { DEFAULT_MAX_CELLS, getModelCapabilities } from "../config/models.js";
import { HidClient } from "../hid/HidClient.js";
import { LogRingBuffer } from "../hid/LogRingBuffer.js";
import { WebHidTransport } from "../hid/WebHidTransport.js";
import { shouldQueryTempModel } from "../protocol/cellIdentity.js";
import { TIMEOUT_MS, WIRELESS_WAKE_MIN_CURRENT_MA } from "../protocol/constants.js";
import {
  classifyQi2ToggleError,
  hasDeviceEverEnabledQi2,
  isFirstTimeWpb0525sDevice,
  markDeviceQi2EverEnabled,
} from "../protocol/qi2Readiness.js";
import {
  deviceSessionReducer,
  INITIAL_DEVICE_SESSION_STATE,
} from "../state/deviceSessionReducer.js";

const AUTO_REFRESH_INTERVAL_MS = 3000;
const MAX_HISTORY_RECORDS = 500;
const MAX_LOG_ENTRIES = 300;

function applyCellSensorMask(cellList: CellStatus[], helloInfo: HandshakeResult | null): CellStatus[] {
  const maxSensors = helloInfo?.modelConfig?.display?.maxTemperatureSensors;
  return maxSensors != null
    ? cellList.map((c, idx) => (idx < maxSensors ? c : { ...c, hasTemperatureSensor: false, temperature: null }))
    : cellList;
}

export function usePowerBank() {
  const [session, dispatch] = useReducer(deviceSessionReducer, INITIAL_DEVICE_SESSION_STATE);
  const [logs, setLogs] = useState<HidLogEntry[]>([]);

  const mountedRef = useRef(true);
  const clientRef = useRef<HidClient | null>(null);
  const helloRef = useRef<HandshakeResult | null>(null);
  const batteryRef = useRef<BatteryInfo | null>(null);
  const cellIdsRef = useRef<Record<number, BatteryIdInfo>>({});
  const tempModelRef = useRef<TempModelInfo | null>(null);
  const noChargeModeRef = useRef(true);
  const workerRef = useRef<Worker | null>(null);
  const fallbackPollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const readinessTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const logRingRef = useRef<LogRingBuffer>(new LogRingBuffer(MAX_LOG_ENTRIES));
  const logFlushScheduledRef = useRef(false);
  const refreshingRef = useRef(false);
  const refreshSeqRef = useRef(0);
  const qi2BusyRef = useRef(false);
  const lastHistoryCountRef = useRef(-1);
  const manualDisconnectedRef = useRef(false);
  const recoveryAttemptedRef = useRef(false);

  const commitBattery = useCallback((next: BatteryInfo | null) => {
    batteryRef.current = next;
    dispatch({ type: "BATTERY_UPDATED", battery: next });
  }, []);

  const commitCellIds = useCallback((next: Record<number, BatteryIdInfo>) => {
    cellIdsRef.current = next;
    dispatch({ type: "CELL_IDS_UPDATED", cellIds: next });
  }, []);

  const commitTempModel = useCallback((next: TempModelInfo | null) => {
    tempModelRef.current = next;
    dispatch({ type: "TEMP_MODEL_UPDATED", tempModel: next });
  }, []);

  const commitQi2Status = useCallback((next: Qi2Status | null, sn?: string | null) => {
    dispatch({ type: "QI2_STATUS_UPDATED", status: next });
    if (next?.enabled) {
      markDeviceQi2EverEnabled(sn ?? helloRef.current?.serialNumber);
    }
  }, []);

  const appendLog = useCallback((entry: HidLogEntry) => {
    logRingRef.current.push(entry);
    if (logFlushScheduledRef.current) return;
    logFlushScheduledRef.current = true;
    queueMicrotask(() => {
      logFlushScheduledRef.current = false;
      if (mountedRef.current) {
        setLogs(logRingRef.current.toArray());
      }
    });
  }, []);

  const clearLogs = useCallback(() => {
    logRingRef.current.clear();
    setLogs([]);
  }, []);

  const dismissSessionAlert = useCallback(() => {
    dispatch({ type: "SET_SESSION_ALERT", alert: null });
  }, []);

  const setReadinessWatchActive = useCallback((active: boolean) => {
    dispatch({ type: "SET_READINESS_WATCH", active });
  }, []);

  const stopReadinessPoll = useCallback(() => {
    if (readinessTimerRef.current) {
      clearInterval(readinessTimerRef.current);
      readinessTimerRef.current = null;
    }
  }, []);

  const stopBackgroundTasks = useCallback(() => {
    stopReadinessPoll();
    if (fallbackPollTimerRef.current) {
      clearInterval(fallbackPollTimerRef.current);
      fallbackPollTimerRef.current = null;
    }
    if (workerRef.current) {
      workerRef.current.postMessage({ type: "stop" });
      workerRef.current.terminate();
      workerRef.current = null;
    }
    refreshSeqRef.current += 1;
    refreshingRef.current = false;
  }, [stopReadinessPoll]);

  const resetSessionState = useCallback(() => {
    helloRef.current = null;
    batteryRef.current = null;
    cellIdsRef.current = {};
    tempModelRef.current = null;
    noChargeModeRef.current = true;
    dispatch({ type: "SESSION_RESET" });
  }, []);

  const fetchHistoryIfNeeded = useCallback(async (client: HidClient, batt: BatteryInfo, helloInfo: HandshakeResult | null, force = false) => {
    const caps = getModelCapabilities(helloInfo?.modelConfig ?? helloInfo?.modelId);
    if (!caps.supportsHistory) {
      dispatch({ type: "HISTORY_UPDATED", history: [] });
      return;
    }
    if (!force && batt.historyErrorCount === lastHistoryCountRef.current) return;
    if (batt.historyErrorCount <= 0) {
      lastHistoryCountRef.current = 0;
      dispatch({ type: "HISTORY_UPDATED", history: [] });
      return;
    }
    const minTs = caps.historyMinTimestamp;
    const totalToFetch = Math.min(MAX_HISTORY_RECORDS, batt.historyErrorCount);
    const all: HistoryEntry[] = [];
    let completedAll = true;

    for (let start = 1; start <= totalToFetch; start += 7) {
      if (!client.opened || qi2BusyRef.current || client.qi2InFlight) {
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
      dispatch({
        type: "HISTORY_UPDATED",
        history: all.sort((a, b) => b.timestamp - a.timestamp),
      });
    }
  }, []);

  const refreshLive = useCallback(async (client: HidClient, helloInfo: HandshakeResult | null, manual = false) => {
    if (!client?.opened || refreshingRef.current || qi2BusyRef.current || client.qi2InFlight) return;
    refreshSeqRef.current += 1;
    const seq = refreshSeqRef.current;
    refreshingRef.current = true;
    try {
      const batt = await client.getBatteryInfo();
      if (!client.opened || qi2BusyRef.current || client.qi2InFlight || refreshSeqRef.current !== seq) return;
      commitBattery(batt);
      if (batt.cellCount > 0) {
        const cellList = await client.getCellStatus(batt.cellCount);
        if (!client.opened || qi2BusyRef.current || client.qi2InFlight || refreshSeqRef.current !== seq) return;
        dispatch({ type: "CELLS_UPDATED", cells: applyCellSensorMask(cellList, helloInfo) });
      } else {
        dispatch({ type: "CELLS_UPDATED", cells: [] });
      }
      if (manual && helloInfo?.modelConfig?.capabilities?.qi2?.mode !== "none" && !qi2BusyRef.current && !client.qi2InFlight) {
        try {
          commitQi2Status(await client.getQi2Status(), helloInfo?.serialNumber);
        } catch {}
      }
      if (!client.opened || qi2BusyRef.current || client.qi2InFlight || refreshSeqRef.current !== seq) return;
      await fetchHistoryIfNeeded(client, batt, helloInfo, false);
    } catch {
    } finally {
      if (refreshSeqRef.current === seq) {
        refreshingRef.current = false;
      }
    }
  }, [commitBattery, commitQi2Status, fetchHistoryIfNeeded]);

  const refresh = useCallback(() => {
    const client = clientRef.current;
    if (!client?.opened) return undefined;
    return refreshLive(client, helloRef.current, true);
  }, [refreshLive]);

  const loadInitialSnapshot = useCallback(async (client: HidClient, helloInfo: HandshakeResult | null) => {
    refreshSeqRef.current += 1;
    const seq = refreshSeqRef.current;
    refreshingRef.current = true;
    try {
      const caps = getModelCapabilities(helloInfo?.modelConfig ?? helloInfo?.modelId);
      const displayCfg = helloInfo?.modelConfig?.display;
      const batt = await client.getBatteryInfo();
      commitBattery(batt);

      const cellList = batt.cellCount > 0 ? await client.getCellStatus(batt.cellCount) : [];
      dispatch({ type: "CELLS_UPDATED", cells: applyCellSensorMask(cellList, helloInfo) });

      const needTempModel = shouldQueryTempModel(helloInfo?.modelId, caps.supportsTempModelQuery);
      if (needTempModel) {
        try {
          commitTempModel(await client.getTempModel());
        } catch {
          commitTempModel(null);
        }
      } else {
        commitTempModel(null);
      }

      const ids: Record<number, BatteryIdInfo> = {};
      if (displayCfg?.showCellSerialNumber !== false) {
        const cellLimit = Math.min(batt.cellCount, caps.maxCells || DEFAULT_MAX_CELLS);
        for (let i = 1; i <= cellLimit; i += 1) {
          if (!client.opened || qi2BusyRef.current) break;
          try {
            ids[i] = await client.getBatteryId(i);
          } catch {}
        }
      }
      commitCellIds(ids);

      if (caps.qi2.mode !== "none") {
        try {
          commitQi2Status(await client.getQi2Status(), helloInfo?.serialNumber);
        } catch {
          commitQi2Status(null, helloInfo?.serialNumber);
        }
      }

      await fetchHistoryIfNeeded(client, batt, helloInfo, true);
    } finally {
      if (refreshSeqRef.current === seq) {
        refreshingRef.current = false;
      }
    }
  }, [commitBattery, commitCellIds, commitQi2Status, commitTempModel, fetchHistoryIfNeeded]);

  const startBackgroundTasks = useCallback((client: HidClient, helloInfo: HandshakeResult | null) => {
    stopBackgroundTasks();
    if (noChargeModeRef.current || !client.opened) {
      return;
    }
    if (typeof Worker !== "undefined") {
      const worker = new Worker(new URL("../workers/heartbeat.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<{ type?: string }>) => {
        const msgType = event.data?.type;
        if (msgType === "poll") {
          if (typeof document !== "undefined" && document.hidden) return;
          void refreshLive(client, helloInfo, false);
        } else if (!qi2BusyRef.current && client.opened && !client.qi2InFlight) {
          void client.sendHeartbeat();
        }
      };
      worker.postMessage({
        type: "start",
        interval: TIMEOUT_MS.HEARTBEAT_INTERVAL,
        pollInterval: AUTO_REFRESH_INTERVAL_MS,
      });
      workerRef.current = worker;
    } else {
      fallbackPollTimerRef.current = setInterval(() => {
        if (typeof document !== "undefined" && document.hidden) return;
        void refreshLive(client, helloInfo, false);
      }, AUTO_REFRESH_INTERVAL_MS);
    }
  }, [refreshLive, stopBackgroundTasks]);

  const setNoChargeMode = useCallback((enabled: boolean) => {
    noChargeModeRef.current = enabled;
    dispatch({ type: "SET_NO_CHARGE_MODE", enabled });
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
    stopBackgroundTasks();
    if (clientRef.current) {
      clientRef.current.detachSessionWithoutClosing();
      clientRef.current = null;
    }
    dispatch({ type: "CONNECT_START", clearAlert: !options.silentRecovery });
    lastHistoryCountRef.current = -1;
    logRingRef.current.clear();
    setLogs([]);

    const client = new HidClient(transport, {
      onLog: appendLog,
      onHeartbeatLost: () => {
        dispatch({
          type: "SET_SESSION_ALERT",
          alert: {
            titleKey: "alert_heartbeat_lost_title",
            bodyKey: "alert_heartbeat_lost_body",
          },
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
      dispatch({
        type: "HANDSHAKE_RESOLVED",
        hello: helloInfo,
        everEnabled: hasDeviceEverEnabledQi2(helloInfo.serialNumber),
      });
      await loadInitialSnapshot(client, helloInfo);
      dispatch({ type: "CONNECT_READY" });
      startBackgroundTasks(client, helloInfo);
    } catch {
      stopBackgroundTasks();
      if (clientRef.current === client) {
        clientRef.current = null;
      }
      await client.close().catch(() => {});
      helloRef.current = null;
      batteryRef.current = null;
      cellIdsRef.current = {};
      tempModelRef.current = null;
      noChargeModeRef.current = true;
      dispatch({
        type: "CONNECT_FAILED",
        alert: options.silentRecovery
          ? null
          : {
              titleKey: "alert_handshake_failed_title",
              bodyKey: "alert_handshake_failed_body",
            },
      });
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
    const currentHello = helloRef.current;
    const qi2Cfg = currentHello?.modelConfig?.capabilities?.qi2;
    if (!client?.opened || !qi2Cfg?.protocols?.length || qi2BusyRef.current) return;
    qi2BusyRef.current = true;
    stopBackgroundTasks();
    dispatch({ type: "QI2_TOGGLE_START" });
    try {
      dispatch({ type: "QI2_STAGE_CHANGED", stage: "writing" });
      const result = await client.setQi2(targetEnabled, qi2Cfg.protocols);
      dispatch({ type: "QI2_STAGE_CHANGED", stage: "readback" });
      if (client.lastBatteryInfo) {
        commitBattery(client.lastBatteryInfo);
      }
      if (result.status.enabled) {
        markDeviceQi2EverEnabled(currentHello?.serialNumber);
      }
      dispatch({ type: "QI2_TOGGLE_SUCCESS", status: result.status });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (client.lastBatteryInfo) {
        commitBattery(client.lastBatteryInfo);
      }
      const curBatt = client.lastBatteryInfo ?? batteryRef.current;
      dispatch({
        type: "QI2_TOGGLE_ERROR",
        error: classifyQi2ToggleError({
          rawMessage: errMsg,
          error: err,
          targetEnabled,
          modelId: currentHello?.modelId,
          noChargeMode: noChargeModeRef.current,
          chargeState: curBatt?.chargeState ?? currentHello?.chargeState ?? 0,
          batteryCurrent: curBatt?.current,
        }),
      });
    } finally {
      qi2BusyRef.current = false;
      dispatch({ type: "QI2_TOGGLE_FINISH" });
      if (!noChargeModeRef.current && client.opened) {
        startBackgroundTasks(client, helloRef.current);
      }
    }
  }, [commitBattery, startBackgroundTasks, stopBackgroundTasks]);

  useEffect(() => {
    const curError = session.qi2.error;
    if (!curError) return;
    const chg = session.battery?.chargeState ?? session.hello?.chargeState ?? 0;
    const cur = session.battery?.current ?? 0;
    if (curError === "qi2_err_usb_power_active" && chg === 0) {
      dispatch({ type: "QI2_CLEAR_ERROR" });
    } else if (
      curError === "qi2_err_0525s_wireless_asleep" &&
      chg === 0 &&
      Math.abs(cur) >= WIRELESS_WAKE_MIN_CURRENT_MA
    ) {
      dispatch({ type: "QI2_CLEAR_ERROR" });
    }
  }, [session.battery, session.hello, session.qi2.error]);

  const requiresWirelessWake = getModelCapabilities(
    session.hello?.modelConfig ?? session.hello?.modelId,
  ).requiresFirstTimeWirelessWake;
  const isFirstTime0525s = isFirstTimeWpb0525sDevice({
    is0525s: requiresWirelessWake || session.hello?.modelConfig?.model === "WPB0525S",
    qi2Enabled: session.qi2.status ? session.qi2.status.enabled : null,
    serialNumber: session.hello?.serialNumber,
    sessionEverEnabled: session.qi2.everEnabled,
  });
  const shouldWatchReadiness =
    session.status === "connected" &&
    session.noChargeMode &&
    !session.qi2.busy &&
    isFirstTime0525s &&
    session.readinessWatchActive;

  useEffect(() => {
    stopReadinessPoll();
    if (!shouldWatchReadiness) return undefined;

    const pollOnce = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const client = clientRef.current;
      if (!client?.opened || refreshingRef.current || qi2BusyRef.current || client.qi2InFlight) return;
      refreshSeqRef.current += 1;
      const seq = refreshSeqRef.current;
      refreshingRef.current = true;
      void client
        .getBatteryInfo({ silent: true })
        .then((batt) => {
          if (client.opened && !qi2BusyRef.current && refreshSeqRef.current === seq) {
            commitBattery(batt);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (refreshSeqRef.current === seq) {
            refreshingRef.current = false;
          }
        });
    };
    pollOnce();
    readinessTimerRef.current = setInterval(pollOnce, TIMEOUT_MS.READINESS_POLL);

    return () => stopReadinessPoll();
  }, [commitBattery, shouldWatchReadiness, stopReadinessPoll]);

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
      if (!client?.opened || qi2BusyRef.current || client.qi2InFlight || client.lastHeartbeatAt <= 0) return;
      const elapsed = Date.now() - client.lastHeartbeatAt;
      if (elapsed <= TIMEOUT_MS.VISIBILITY_HEARTBEAT_STALE) return;
      if (!noChargeModeRef.current) {
        void client.sendHeartbeat();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopBackgroundTasks();
      clientRef.current?.detachSessionWithoutClosing();
      clientRef.current = null;
    };
  }, [stopBackgroundTasks]);

  return {
    client: clientRef.current,
    session,
    status: session.status,
    isConnected: session.status === "connected",
    noChargeMode: session.noChargeMode,
    setNoChargeMode,
    hello: session.hello,
    battery: session.battery,
    cells: session.cells,
    cellIds: session.cellIds,
    tempModel: session.tempModel,
    history: session.history,
    qi2Status: session.qi2.status,
    qi2EverEnabled: session.qi2.everEnabled,
    qi2Busy: session.qi2.busy,
    qi2Stage: session.qi2.stage,
    qi2Error: session.qi2.error,
    sessionAlert: session.sessionAlert,
    dismissSessionAlert,
    logs,
    appendExternalLog: appendLog,
    connectWebHid,
    recoverOpenedDevice,
    disconnect,
    refresh,
    setReadinessWatchActive,
    toggleQi2,
    clearLogs,
  };
}
