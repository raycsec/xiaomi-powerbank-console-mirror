import type {
  BatteryIdInfo,
  BatteryInfo,
  CellStatus,
  DisconnectResponse,
  HandshakeResult,
  HelloResponse,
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
import type { HidCommand } from "../protocol/commands.js";
import type { Qi2ExecuteOptions } from "../protocol/qi2Strategies.js";
import { CMD, RESP, TIMEOUT_MS } from "../protocol/constants.js";
import {
  buildCommandFrame,
  buildHelloFrame,
  buildHelloFrameWithTimestamp,
  bytesToHex,
  extractFrames,
} from "../protocol/codec.js";
import {
  createBatteryIdCommand,
  createBatteryInfoCommand,
  createCellStatusCommand,
  createDisconnectCommand,
  createHistoryBatchCommand,
  createTempModelCommand,
} from "../protocol/commands.js";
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
import { HidCrcError, HidTimeoutError, SessionDetachedError } from "../protocol/errors.js";
import { Qi2Service } from "../protocol/qi2/Qi2Service.js";
import { CommandQueue } from "./CommandQueue.js";
import { HeartbeatService } from "./HeartbeatService.js";
import { SessionManager } from "./SessionManager.js";

type TaggedPayload = Uint8Array & { __command?: number; __crcValid?: boolean };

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
  readonly transport: HidTransport;
  readonly callbacks: HidClientCallbacks;
  readonly queue: CommandQueue;
  readonly session: SessionManager;
  readonly heartbeatService: HeartbeatService;
  readonly qi2Service: Qi2Service;

  onLog: ((entry: HidLogEntry) => void) | null;
  consoleLog: boolean;
  pending: Map<number, PendingEntry>;
  inputBuffer: Uint8Array;
  opened: boolean;
  lastHeartbeatAt: number;
  detachReport: (() => void) | null;
  detachDisconnect: (() => void) | null;
  qi2InFlight: boolean;

  constructor(transport: HidTransport, callbacks: HidClientCallbacks = {}) {
    this.transport = transport;
    this.callbacks = callbacks;
    this.queue = new CommandQueue();
    this.session = new SessionManager();
    this.heartbeatService = new HeartbeatService();
    this.qi2Service = new Qi2Service();
    this.onLog = callbacks.onLog || null;
    this.consoleLog = callbacks.consoleLog ?? (typeof window !== "undefined");
    this.pending = new Map();
    this.inputBuffer = new Uint8Array(0);
    this.opened = false;
    this.lastHeartbeatAt = 0;
    this.detachReport = null;
    this.detachDisconnect = null;
    this.qi2InFlight = false;
  }

  get sessionVersion(): number {
    return this.queue.version;
  }

  get faultIgnoreCrc(): boolean {
    return this.session.faultIgnoreCrc;
  }

  set faultIgnoreCrc(ignore: boolean) {
    this.session.faultIgnoreCrc = ignore;
  }

  get qi2Session(): Qi2SessionMaterial | null {
    return this.session.qi2Session;
  }

  set qi2Session(next: Qi2SessionMaterial | null) {
    this.session.qi2Session = next;
  }

  get initialHelloTimestamp(): number | null {
    return this.session.initialHelloTimestamp;
  }

  set initialHelloTimestamp(next: number | null) {
    this.session.initialHelloTimestamp = next;
  }

  get lastBatteryInfo(): BatteryInfo | null {
    return this.session.lastBatteryInfo;
  }

  set lastBatteryInfo(next: BatteryInfo | null) {
    this.session.lastBatteryInfo = next;
  }

  getLockedHelloTimestamp(): number | null {
    return this.session.getLockedHelloTimestamp(this.transport);
  }

  latchHelloSession(timestamp: number, decoded: Pick<HelloResponse, "snBytes" | "modelId" | "chargeState">): number {
    return this.session.latchHelloSession(this.transport, timestamp, decoded);
  }

  recordBatteryInfo(info: BatteryInfo): void {
    this.session.recordBatteryInfo(info);
  }

  setFaultIgnoreCrc(ignore: boolean): void {
    this.session.faultIgnoreCrc = ignore;
  }

  detachSessionWithoutClosing(): void {
    this.session.releaseOwnerOnly(this.transport, this);
    this.queue.advanceEpoch();
    this.opened = false;
    this.qi2InFlight = false;
    this.rejectAll(new SessionDetachedError("detached"));
    this.detachReport?.();
    this.detachDisconnect?.();
    this.detachReport = null;
    this.detachDisconnect = null;
    this.inputBuffer = new Uint8Array(0);
  }

  async open(): Promise<void> {
    if (this.opened) {
      this.detachSessionWithoutClosing();
    }
    this.session.claimDevice(this.transport, this);
    this.session.resetForOpen();
    this.qi2InFlight = false;
    this.lastHeartbeatAt = 0;
    await this.transport.open();
    this.opened = true;
    this.detachReport = this.transport.onInputReport((data) => this.handleInputReport(data));
    this.detachDisconnect = this.transport.onDisconnect(() => this.handleUnexpectedDisconnect());
    this.emitLog("INFO", "HID session opened", null, { ...this.transport.info });
  }

  async close(): Promise<void> {
    this.session.releaseDeviceLatch(this.transport, this);
    this.queue.advanceEpoch();
    this.opened = false;
    this.session.resetForClose();
    this.qi2InFlight = false;
    this.lastHeartbeatAt = 0;
    this.rejectAll(new SessionDetachedError("closed"));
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
      ack = await this.execute(createDisconnectCommand());
    } catch {
      ack = null;
    } finally {
      await this.close();
    }
    return ack;
  }

  async handshake(): Promise<HandshakeResult> {
    const lockedTs = this.getLockedHelloTimestamp();
    const built = lockedTs !== null
      ? { frame: buildHelloFrameWithTimestamp(lockedTs), timestamp: lockedTs }
      : buildHelloFrame();
    const { frame, timestamp } = built;
    const payload = await this.enqueue(() =>
      this.requestRawUnlocked(CMD.HELLO, [RESP.HELLO, RESP.ECHO], TIMEOUT_MS.HELLO, frame, "Hello"),
    );
    if (payload.__command === RESP.ECHO) {
      if (payload.__crcValid === false) {
        throw new HidCrcError(RESP.ECHO);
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
    const exemptCrc = decoded.modelConfig.capabilities.crcExempt;
    this.setFaultIgnoreCrc(exemptCrc);
    if (!exemptCrc && payload.__crcValid === false) {
      this.qi2Session = null;
      this.initialHelloTimestamp = null;
      throw new HidCrcError(RESP.HELLO);
    }
    this.latchHelloSession(timestamp, decoded);
    this.lastHeartbeatAt = Date.now();
    return { isEcho: false, timestamp, ...decoded };
  }

  async sendHeartbeat(): Promise<void> {
    await this.heartbeatService.send({
      opened: this.opened,
      qi2InFlight: this.qi2InFlight,
      sessionVersion: this.sessionVersion,
      getLockedHelloTimestamp: () => this.getLockedHelloTimestamp(),
      getSessionTimestamp: () => this.qi2Session?.timestamp ?? null,
      enqueue: <T>(op: () => Promise<T>) => this.enqueue(op),
      requestRawUnlocked: (cmd, resp, timeout, frame, label) =>
        this.requestRawUnlocked(cmd, resp, timeout, frame, label),
      onHeartbeatHelloDecoded: (chargeState: number) => {
        this.session.updateHeartbeatChargeState(chargeState);
      },
      onHeartbeatSuccess: (timestampMs: number) => {
        this.lastHeartbeatAt = timestampMs;
      },
      onHeartbeatError: (err: Error, scheduledVersion: number) => {
        this.emitLog("ERROR", "Heartbeat failed", null, { message: err.message });
        if (scheduledVersion === this.sessionVersion) {
          this.callbacks.onHeartbeatLost?.(err);
          this.handleUnexpectedDisconnect();
        }
      },
    });
  }

  async execute<T>(command: HidCommand<T>, options: HidRequestOptions = {}): Promise<T> {
    const maxRetries = Math.max(1, command.maxRetries ?? 1);
    const retryDelayMs = Math.max(0, command.retryDelayMs ?? 0);
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
      if (!this.opened) {
        throw new SessionDetachedError("not_connected");
      }
      try {
        const raw = await this.request(
          command.cmd,
          command.expectedResponse,
          command.timeoutMs,
          command.payload ?? new Uint8Array(0),
          options,
        );
        const decoded = command.decode(raw);
        const validationError = command.validate?.(decoded) ?? null;
        if (!validationError) {
          return decoded;
        }
        lastError = validationError;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
      }
      if (attempt < maxRetries && this.opened && retryDelayMs > 0) {
        await sleep(retryDelayMs);
      }
    }

    throw lastError || new Error(`HID command 0x${command.cmd.toString(16).toUpperCase()} failed`);
  }

  async executeUnlocked<T>(command: HidCommand<T>, options: HidRequestOptions = {}): Promise<T> {
    const raw = await this.requestUnlocked(
      command.cmd,
      command.expectedResponse,
      command.timeoutMs,
      command.payload ?? new Uint8Array(0),
      options,
    );
    const decoded = command.decode(raw);
    const validationError = command.validate?.(decoded) ?? null;
    if (validationError) throw validationError;
    return decoded;
  }

  async getBatteryInfo(options: HidRequestOptions = {}): Promise<BatteryInfo> {
    const info = await this.execute(createBatteryInfoCommand(), options);
    this.recordBatteryInfo(info);
    return info;
  }

  async getCellStatus(cellCount: number): Promise<CellStatus[]> {
    if (cellCount <= 0) return [];
    const maxCells = this.session.resolveCapabilities().maxCells;
    return this.execute(createCellStatusCommand(cellCount, Math.max(maxCells, cellCount)));
  }

  async getBatteryId(cellIndex: number, options: BatteryIdQueryOptions = {}): Promise<BatteryIdInfo> {
    return this.execute(createBatteryIdCommand(cellIndex, options));
  }

  async getTempModel(): Promise<TempModelInfo> {
    return this.execute(createTempModelCommand());
  }

  async getHistory(start: number, end: number, historyMinTimestamp = 0): Promise<HistoryEntry[]> {
    return this.execute(createHistoryBatchCommand(start, end, historyMinTimestamp));
  }

  async getQi2Status(): Promise<Qi2Status> {
    return this.qi2Service.getStatus(this);
  }

  async setQi2(
    targetEnabled: boolean,
    protocolChain: Qi2ProtocolId[] = ["encrypted", "legacy"],
    options: Qi2ExecuteOptions = {},
  ): Promise<Qi2SetResult> {
    return this.qi2Service.setEnabled(this, targetEnabled, protocolChain, options);
  }

  enqueue<T>(operation: () => Promise<T>): Promise<T> {
    return this.queue.enqueue(operation, () => this.opened);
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
    if (!this.opened) throw new SessionDetachedError("not_connected");
    const expectedList = Array.isArray(expectedResp) ? expectedResp : [expectedResp];
    const silent = Boolean(options.silent);

    for (const key of expectedList) {
      const prior = this.pending.get(key);
      if (prior) {
        clearTimeout(prior.timer);
        for (const priorKey of prior.expectedList) this.pending.delete(priorKey);
        prior.reject(new SessionDetachedError("superseded"));
      }
    }

    let currentEntry!: PendingEntry;
    const responsePromise = new Promise<TaggedPayload>((resolve, reject) => {
      const timer = setTimeout(() => {
        for (const key of expectedList) {
          if (this.pending.get(key) === currentEntry) this.pending.delete(key);
        }
        reject(new HidTimeoutError(command, timeoutMs));
      }, timeoutMs);

      currentEntry = { expectedList, resolve, reject, timer, silent };
      for (const key of expectedList) this.pending.set(key, currentEntry);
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
      if (this.pending.get(expectedList[0]) === currentEntry) {
        clearTimeout(currentEntry.timer);
        for (const key of currentEntry.expectedList) {
          if (this.pending.get(key) === currentEntry) this.pending.delete(key);
        }
        currentEntry.reject(error instanceof Error ? error : new Error(String(error)));
      }
      throw error;
    }
    return responsePromise;
  }

  handleInputReport(chunk: Uint8Array): void {
    if (!this.opened || chunk.length === 0) return;
    let merged: Uint8Array;
    if (this.inputBuffer.length === 0) {
      merged = chunk;
    } else {
      merged = new Uint8Array(this.inputBuffer.length + chunk.length);
      merged.set(this.inputBuffer);
      merged.set(chunk, this.inputBuffer.length);
    }
    const { frames, frameErrors, remaining } = extractFrames(merged, {
      ignoreCrc: this.faultIgnoreCrc,
    });
    if (remaining.length === 0 || remaining.length > 1024) {
      this.inputBuffer = new Uint8Array(0);
    } else {
      this.inputBuffer = remaining === chunk ? remaining.slice() : remaining;
    }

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
        waiter.reject(new HidCrcError(frame.command));
      } else {
        const result = frame.payload as TaggedPayload;
        result.__command = frame.command;
        result.__crcValid = frame.crcValid;
        waiter.resolve(result);
      }
    }
  }

  handleUnexpectedDisconnect(): void {
    this.session.releaseDeviceLatch(this.transport, this);
    if (!this.opened) return;
    this.opened = false;
    this.session.resetForClose();
    this.qi2InFlight = false;
    this.queue.advanceEpoch();
    this.rejectAll(new SessionDetachedError("disconnected"));
    this.callbacks.onDisconnect?.();
  }

  rejectAll(error: Error): void {
    const visited = new Set<PendingEntry>();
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
