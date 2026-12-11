import type {
  BatteryIdInfo,
  BatteryInfo,
  CellStatus,
  DisconnectResponse,
  HandshakeResult,
  HidLogDirection,
  HidLogEntry,
  HidTransport,
  HistoryEntry,
  Qi2ProtocolId,
  Qi2SessionMaterial,
  Qi2SetResult,
  Qi2Status,
  TempModelInfo,
} from "../types/domain.js";
import type { Qi2ExecuteOptions } from "../protocol/qi2Strategies.js";
import { CMD, CRC_EXEMPT_MODEL_IDS, RESP, TIMEOUT_MS } from "../protocol/constants.js";
import {
  decodeBatteryId,
  decodeBatteryInfo,
  decodeCellStatus,
  decodeDisconnectResponse,
  decodeHelloResponse,
  decodeHistoryBatch,
  decodeQi2Status,
  decodeQi2WriteResponse,
  decodeTempModel,
} from "../protocol/decoders.js";
import {
  buildCommandFrame,
  buildHelloFrame,
  buildHelloFrameWithTimestamp,
  bytesToHex,
  extractFrames,
} from "../protocol/codec.js";
import { QI2_STRATEGIES } from "../protocol/qi2Strategies.js";

type TaggedPayload = Uint8Array & { __command?: number; __crcValid?: boolean };
const OPEN_DEVICE_SESSION_TS = new WeakMap<object, number>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeFrameForConsole(cmd: number, payload: Uint8Array): unknown {
  try {
    if (cmd === RESP.HELLO) {
      const h = decodeHelloResponse(payload);
      return { modelId: h.modelId, model: h.modelConfig?.model, snLen: h.snBytes.length, sn: h.serialNumber, chgState: h.chargeState };
    }
    if (cmd === RESP.BATTERY_INFO) return decodeBatteryInfo(payload);
    if (cmd === RESP.CELL_STATUS) return decodeCellStatus(payload);
    if (cmd === RESP.HISTORY) return decodeHistoryBatch(payload, 0);
    if (cmd === RESP.BATTERY_ID) return decodeBatteryId(payload);
    if (cmd === RESP.DISCONNECT) return decodeDisconnectResponse(payload);
    if (cmd === RESP.CELL_TEMP_MODEL) return decodeTempModel(payload);
    if (cmd === RESP.QI2_STATUS) return decodeQi2Status(payload);
    if (cmd === RESP.SET_QI2_LEGACY || cmd === RESP.SET_QI2_ENCRYPTED) return decodeQi2WriteResponse(payload);
  } catch {}
  return null;
}

export interface HidClientCallbacks {
  onLog?: (entry: HidLogEntry) => void;
  onDisconnect?: () => void;
  onHeartbeatLost?: (error: Error) => void;
  consoleLog?: boolean;
}

export interface HidRequestOptions {
  silent?: boolean;
}

export interface BatteryIdQueryOptions {
  maxRetries?: number;
  retryDelayMs?: number;
}

interface PendingEntry {
  expectedList: number[];
  resolve: (payload: TaggedPayload) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  silent: boolean;
}

export class HidClient {
  transport: HidTransport;
  callbacks: HidClientCallbacks;
  onLog: ((entry: HidLogEntry) => void) | null;
  consoleLog: boolean;
  pending: Map<number, PendingEntry>;
  inputBuffer: Uint8Array;
  opened: boolean;
  faultIgnoreCrc: boolean;
  lastHeartbeatAt: number;
  sessionVersion: number;
  commandQueue: Promise<unknown>;
  detachReport: (() => void) | null;
  detachDisconnect: (() => void) | null;
  qi2Session: Qi2SessionMaterial | null;
  initialHelloTimestamp: number | null;
  qi2InFlight: boolean;

  constructor(transport: HidTransport, callbacks: HidClientCallbacks = {}) {
    this.transport = transport;
    this.callbacks = callbacks;
    this.onLog = callbacks.onLog || null;
    this.consoleLog = callbacks.consoleLog ?? (typeof window !== "undefined");
    this.pending = new Map();
    this.inputBuffer = new Uint8Array(0);
    this.opened = false;
    this.faultIgnoreCrc = true;
    this.lastHeartbeatAt = 0;
    this.sessionVersion = 0;
    this.commandQueue = Promise.resolve();
    this.detachReport = null;
    this.detachDisconnect = null;
    this.qi2Session = null;
    this.initialHelloTimestamp = null;
    this.qi2InFlight = false;
  }

  private getDeviceLatchKey(): object {
    const raw = (this.transport as unknown as { device?: object })?.device;
    return raw && typeof raw === "object" ? raw : (this.transport as unknown as object);
  }

  setFaultIgnoreCrc(ignore: boolean): void {
    this.faultIgnoreCrc = ignore;
  }

  detachSessionWithoutClosing(): void {
    this.sessionVersion += 1;
    this.opened = false;
    this.qi2InFlight = false;
    this.rejectAll(new Error("Session detached"));
    this.detachReport?.();
    this.detachDisconnect?.();
    this.detachReport = null;
    this.detachDisconnect = null;
    this.inputBuffer = new Uint8Array(0);
  }

  async open(): Promise<void> {
    this.qi2Session = null;
    this.initialHelloTimestamp = null;
    this.qi2InFlight = false;
    this.faultIgnoreCrc = true;
    this.lastHeartbeatAt = 0;
    await this.transport.open();
    this.opened = true;
    this.detachReport = this.transport.onInputReport((data) => this.handleInputReport(data));
    this.detachDisconnect = this.transport.onDisconnect(() => this.handleUnexpectedDisconnect());
    this.emitLog("INFO", "HID session opened", null, { ...this.transport.info });
  }

  async close(): Promise<void> {
    OPEN_DEVICE_SESSION_TS.delete(this.getDeviceLatchKey());
    this.sessionVersion += 1;
    this.opened = false;
    this.qi2Session = null;
    this.initialHelloTimestamp = null;
    this.qi2InFlight = false;
    this.faultIgnoreCrc = true;
    this.lastHeartbeatAt = 0;
    this.rejectAll(new Error("Session closed"));
    this.detachReport?.();
    this.detachDisconnect?.();
    this.detachReport = null;
    this.detachDisconnect = null;
    this.inputBuffer = new Uint8Array(0);
    await this.transport.close();
  }

  async disconnect(): Promise<DisconnectResponse | null> {
    if (!this.opened) return null;
    let ack: DisconnectResponse | null = null;
    try {
      const payload = await this.request(CMD.DISCONNECT, RESP.DISCONNECT, TIMEOUT_MS.DISCONNECT);
      ack = decodeDisconnectResponse(payload);
    } catch {
      ack = null;
    }
    await this.close();
    return ack;
  }

  async handshake(): Promise<HandshakeResult> {
    const deviceKey = this.getDeviceLatchKey();
    const lockedTs = this.initialHelloTimestamp ?? OPEN_DEVICE_SESSION_TS.get(deviceKey) ?? null;
    const built = lockedTs !== null
      ? { frame: buildHelloFrameWithTimestamp(lockedTs), timestamp: lockedTs }
      : buildHelloFrame();
    const { frame, timestamp } = built;
    const payload = await this.enqueue(() =>
      this.requestRawUnlocked(CMD.HELLO, [RESP.HELLO, RESP.ECHO], TIMEOUT_MS.HELLO, frame, "Hello"),
    );
    if (payload.__command === RESP.ECHO) {
      if (payload.__crcValid === false) {
        throw new Error("CRC-8 mismatch on 0xFE");
      }
      this.setFaultIgnoreCrc(false);
      this.qi2Session = null;
      this.lastHeartbeatAt = Date.now();
      return {
        isEcho: true,
        timestamp,
        modelId: null,
        snBytes: new Uint8Array(0),
        serialNumber: "",
        chargeState: 0,
        modelConfig: null,
      };
    }
    const decoded = decodeHelloResponse(payload);
    const exemptCrc = CRC_EXEMPT_MODEL_IDS.includes(decoded.modelId);
    this.setFaultIgnoreCrc(exemptCrc);
    if (!exemptCrc && payload.__crcValid === false) {
      this.qi2Session = null;
      this.initialHelloTimestamp = null;
      throw new Error("CRC-8 mismatch on 0x10");
    }
    if (this.initialHelloTimestamp === null) {
      this.initialHelloTimestamp = timestamp;
    }
    OPEN_DEVICE_SESSION_TS.set(deviceKey, this.initialHelloTimestamp);
    this.qi2Session = {
      timestamp: this.initialHelloTimestamp,
      snBytes: decoded.snBytes,
      modelId: decoded.modelId,
      chargeState: decoded.chargeState,
    };
    this.lastHeartbeatAt = Date.now();
    return { isEcho: false, timestamp, ...decoded };
  }

  async sendHeartbeat(): Promise<void> {
    if (!this.opened || this.qi2InFlight) return;
    const version = this.sessionVersion;
    try {
      const lockedTs = this.initialHelloTimestamp ?? this.qi2Session?.timestamp ?? null;
      const frame = lockedTs !== null
        ? buildHelloFrameWithTimestamp(lockedTs)
        : buildHelloFrame().frame;
      const hbPayload = await this.enqueue(async () => {
        if (!this.opened || this.qi2InFlight) return null;
        return this.requestRawUnlocked(CMD.HELLO, [RESP.HELLO, RESP.ECHO], TIMEOUT_MS.HELLO, frame, "Heartbeat");
      });
      if (!hbPayload) return;
      if (hbPayload.__command === RESP.HELLO && this.qi2Session) {
        try {
          const hbDecoded = decodeHelloResponse(hbPayload);
          this.qi2Session = {
            ...this.qi2Session,
            timestamp: this.initialHelloTimestamp ?? this.qi2Session.timestamp,
            chargeState: hbDecoded.chargeState,
          };
        } catch {}
      }
      this.lastHeartbeatAt = Date.now();
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.emitLog("ERROR", "Heartbeat failed", null, { message: err.message });
      if (version === this.sessionVersion) {
        this.callbacks.onHeartbeatLost?.(err);
        this.handleUnexpectedDisconnect();
      }
    }
  }

  async getBatteryInfo(options: HidRequestOptions = {}): Promise<BatteryInfo> {
    const payload = await this.request(
      CMD.GET_BATTERY_INFO,
      RESP.BATTERY_INFO,
      TIMEOUT_MS.COMMAND,
      new Uint8Array(0),
      options,
    );
    return decodeBatteryInfo(payload);
  }

  async getCellStatus(cellCount: number): Promise<CellStatus[]> {
    if (cellCount <= 0) return [];
    const payload = await this.request(
      CMD.GET_CELL_STATUS,
      RESP.CELL_STATUS,
      TIMEOUT_MS.COMMAND,
      new Uint8Array([1, Math.min(255, cellCount)]),
    );
    return decodeCellStatus(payload);
  }

  async getBatteryId(cellIndex: number, options: BatteryIdQueryOptions = {}): Promise<BatteryIdInfo> {
    const maxRetries = Math.max(1, options.maxRetries ?? 3);
    const retryDelayMs = Math.max(0, options.retryDelayMs ?? 80);
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
      if (!this.opened) {
        throw new Error("Device is not connected");
      }
      try {
        const payload = await this.request(
          CMD.GET_BATTERY_ID,
          RESP.BATTERY_ID,
          TIMEOUT_MS.BATTERY_ID,
          new Uint8Array([cellIndex & 0xff]),
        );
        const decoded = decodeBatteryId(payload);
        if (decoded.success && decoded.raw) {
          return decoded;
        }
        lastError = new Error(`Cell #${cellIndex} SN reply invalid (status=${decoded.statusCode})`);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
      if (attempt < maxRetries && this.opened && retryDelayMs > 0) {
        await sleep(retryDelayMs);
      }
    }

    throw lastError || new Error(`Failed to read cell #${cellIndex} SN`);
  }

  async getTempModel(): Promise<TempModelInfo> {
    const payload = await this.request(CMD.GET_CELL_TEMP_MODEL, RESP.CELL_TEMP_MODEL, TIMEOUT_MS.COMMAND);
    return decodeTempModel(payload);
  }

  async getHistory(start: number, end: number, historyMinTimestamp = 0): Promise<HistoryEntry[]> {
    const reqPayload = new Uint8Array([
      start & 0xff,
      (start >>> 8) & 0xff,
      end & 0xff,
      (end >>> 8) & 0xff,
    ]);
    const payload = await this.request(CMD.GET_HISTORY, RESP.HISTORY, TIMEOUT_MS.HISTORY, reqPayload);
    return decodeHistoryBatch(payload, historyMinTimestamp);
  }

  async getQi2Status(): Promise<Qi2Status> {
    const payload = await this.request(CMD.GET_QI2_STATUS, RESP.QI2_STATUS, TIMEOUT_MS.COMMAND);
    return decodeQi2Status(payload);
  }

  async setQi2(
    targetEnabled: boolean,
    protocolChain: Qi2ProtocolId[] = ["encrypted", "legacy"],
    options: Qi2ExecuteOptions = {},
  ): Promise<Qi2SetResult> {
    if (!protocolChain.length) {
      throw new Error("MPP 25W toggle is not supported for this model");
    }
    this.qi2InFlight = true;
    return this.enqueue(async () => {
      const errors: Array<{ protocol: Qi2ProtocolId; message: string }> = [];
      for (let i = 0; i < protocolChain.length; i += 1) {
        const strategyId = protocolChain[i];
        const strategy = QI2_STRATEGIES[strategyId];
        if (!strategy) continue;
        try {
          const result = await strategy.execute(this, targetEnabled, options);
          return {
            ...result,
            usedFallback: i > 0,
            errors,
          };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          errors.push({ protocol: strategyId, message });
          this.emitLog("WARN", `MPP 25W ${strategyId} strategy failed`, null, { message });
          if (!this.opened) break;
        }
      }
      const summary = errors.map((e) => `${e.protocol}: ${e.message}`).join(" | ");
      throw new Error(summary || "All MPP 25W protocols failed");
    }).finally(() => {
      this.qi2InFlight = false;
    });
  }

  enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const version = this.sessionVersion;
    const next = this.commandQueue.then(() => {
      if (!this.opened || version !== this.sessionVersion) {
        throw new Error("Device is not connected");
      }
      return operation();
    });
    this.commandQueue = next.catch(() => undefined);
    return next;
  }

  request(
    command: number,
    expectedResp: number | number[],
    timeoutMs: number,
    payload: Uint8Array = new Uint8Array(0),
    options: HidRequestOptions = {},
  ): Promise<TaggedPayload> {
    const frame = buildCommandFrame(command, payload);
    return this.enqueue(() => this.requestRawUnlocked(command, expectedResp, timeoutMs, frame, undefined, options));
  }

  requestUnlocked(
    command: number,
    expectedResp: number | number[],
    timeoutMs: number,
    payload: Uint8Array = new Uint8Array(0),
    options: HidRequestOptions = {},
  ): Promise<TaggedPayload> {
    return this.requestRawUnlocked(command, expectedResp, timeoutMs, buildCommandFrame(command, payload), undefined, options);
  }

  async requestRawUnlocked(
    command: number,
    expectedResp: number | number[],
    timeoutMs: number,
    frame: Uint8Array,
    label?: string,
    options: HidRequestOptions = {},
  ): Promise<TaggedPayload> {
    if (!this.opened) throw new Error("Device is not connected");
    const expectedList = Array.isArray(expectedResp) ? expectedResp : [expectedResp];
    const silent = Boolean(options.silent);

    const responsePromise = new Promise<TaggedPayload>((resolve, reject) => {
      const timer = setTimeout(() => {
        for (const key of expectedList) this.pending.delete(key);
        reject(new Error(`HID command 0x${command.toString(16).toUpperCase()} timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      const entry: PendingEntry = { expectedList, resolve, reject, timer, silent };
      for (const key of expectedList) this.pending.set(key, entry);
    });
    void responsePromise.catch(() => undefined);

    if (!silent) {
      this.emitLog("TX", label || `0x${command.toString(16).toUpperCase().padStart(2, "0")}`, frame, {
        cmd: `0x${command.toString(16).toUpperCase().padStart(2, "0")}`,
        len: frame.length >= 4 ? frame[2] : 0,
        frameLen: frame.length,
      });
    }
    try {
      await this.transport.send(frame);
    } catch (error) {
      const entry = this.pending.get(expectedList[0]);
      if (entry) {
        clearTimeout(entry.timer);
        for (const key of entry.expectedList) this.pending.delete(key);
        entry.reject(error instanceof Error ? error : new Error(String(error)));
      }
      throw error;
    }
    return responsePromise;
  }

  handleInputReport(chunk: Uint8Array): void {
    if (!this.opened) return;
    const merged = new Uint8Array(this.inputBuffer.length + chunk.length);
    merged.set(this.inputBuffer);
    merged.set(chunk, this.inputBuffer.length);
    const { frames, frameErrors, remaining } = extractFrames(merged, {
      ignoreCrc: this.faultIgnoreCrc,
    });
    this.inputBuffer = remaining.length > 1024 ? new Uint8Array(0) : remaining;

    for (const err of frameErrors) {
      this.emitLog("WARN", `Frame discarded (${err.errorCode})`, err.rawFrame, {
        errorCode: err.errorCode,
      });
    }

    for (const frame of frames) {
      const waiter = this.pending.get(frame.command);
      if (!waiter?.silent) {
        this.emitLog(
          "RX",
          `0x${frame.command.toString(16).toUpperCase().padStart(2, "0")}`,
          frame.raw,
          {
            cmd: `0x${frame.command.toString(16).toUpperCase().padStart(2, "0")}`,
            len: frame.length,
            crcOk: frame.crcValid,
            crcIgnored: !frame.crcValid && this.faultIgnoreCrc,
            decoded: decodeFrameForConsole(frame.command, frame.payload),
          },
        );
      }

      if (!waiter) continue;
      clearTimeout(waiter.timer);
      for (const key of waiter.expectedList) this.pending.delete(key);

      if (!frame.crcValid && !this.faultIgnoreCrc) {
        waiter.reject(new Error(`CRC-8 mismatch on 0x${frame.command.toString(16).toUpperCase()}`));
      } else {
        const result = frame.payload as TaggedPayload;
        result.__command = frame.command;
        result.__crcValid = frame.crcValid;
        waiter.resolve(result);
      }
    }
  }

  handleUnexpectedDisconnect(): void {
    OPEN_DEVICE_SESSION_TS.delete(this.getDeviceLatchKey());
    if (!this.opened) return;
    this.opened = false;
    this.qi2Session = null;
    this.initialHelloTimestamp = null;
    this.qi2InFlight = false;
    this.faultIgnoreCrc = true;
    this.sessionVersion += 1;
    this.rejectAll(new Error("Device disconnected"));
    this.callbacks.onDisconnect?.();
  }

  rejectAll(error: Error): void {
    const visited = new Set();
    for (const entry of this.pending.values()) {
      if (visited.has(entry)) continue;
      visited.add(entry);
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    this.pending.clear();
  }

  emitLog(direction: HidLogDirection, label: string, bytes: Uint8Array | null, meta: Record<string, unknown> | null = null): void {
    const hex = bytes ? bytesToHex(bytes, true) : "";
    if (this.consoleLog && typeof console !== "undefined") {
      const tag = direction === "TX" ? "[HID TX]" : direction === "RX" ? "[HID RX]" : `[HID ${direction}]`;
      console.log(tag, meta ? { ...meta, raw: hex } : { label, raw: hex });
    }
    if (!this.onLog) return;
    this.onLog({ at: new Date().toISOString(), direction, label, hex, ...(meta ? { meta } : {}) });
  }
}
