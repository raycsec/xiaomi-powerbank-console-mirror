import type {
  BatteryIdInfo,
  BatteryInfo,
  CellStatus,
  DisconnectResponse,
  HistoryEntry,
  Qi2Status,
  Qi2WriteResponse,
  TempModelInfo,
} from "../types/domain.js";
import { CMD, RESP, TIMEOUT_MS } from "./constants.js";
import {
  decodeBatteryId,
  decodeBatteryInfo,
  decodeCellStatus,
  decodeDisconnectResponse,
  decodeHistoryBatch,
  decodeQi2Status,
  decodeQi2WriteResponse,
  decodeTempModel,
} from "./decoders.js";

export interface HidCommand<T> {
  readonly cmd: number;
  readonly expectedResponse: number | number[];
  readonly payload?: Uint8Array;
  readonly timeoutMs: number;
  readonly label?: string;
  readonly maxRetries?: number;
  readonly retryDelayMs?: number;
  readonly validate?: (decoded: T) => Error | null;
  decode(payload: Uint8Array): T;
}

export interface BatteryIdCommandOptions {
  maxRetries?: number;
  retryDelayMs?: number;
}

export function createBatteryInfoCommand(): HidCommand<BatteryInfo> {
  return {
    cmd: CMD.GET_BATTERY_INFO,
    expectedResponse: RESP.BATTERY_INFO,
    payload: new Uint8Array(0),
    timeoutMs: TIMEOUT_MS.COMMAND,
    decode: decodeBatteryInfo,
  };
}

export function createCellStatusCommand(cellCount: number, maxCells = 255): HidCommand<CellStatus[]> {
  const clamped = Math.max(1, Math.min(255, maxCells, cellCount));
  return {
    cmd: CMD.GET_CELL_STATUS,
    expectedResponse: RESP.CELL_STATUS,
    payload: new Uint8Array([1, clamped]),
    timeoutMs: TIMEOUT_MS.COMMAND,
    decode: decodeCellStatus,
  };
}

export function createBatteryIdCommand(
  cellIndex: number,
  options: BatteryIdCommandOptions = {},
): HidCommand<BatteryIdInfo> {
  return {
    cmd: CMD.GET_BATTERY_ID,
    expectedResponse: RESP.BATTERY_ID,
    payload: new Uint8Array([cellIndex & 0xff]),
    timeoutMs: TIMEOUT_MS.BATTERY_ID,
    maxRetries: Math.max(1, options.maxRetries ?? 3),
    retryDelayMs: Math.max(0, options.retryDelayMs ?? 80),
    decode: decodeBatteryId,
    validate(decoded) {
      if (decoded.success && decoded.raw) return null;
      return new Error(`Cell #${cellIndex} SN reply invalid (status=${decoded.statusCode})`);
    },
  };
}

export function createTempModelCommand(): HidCommand<TempModelInfo> {
  return {
    cmd: CMD.GET_CELL_TEMP_MODEL,
    expectedResponse: RESP.CELL_TEMP_MODEL,
    timeoutMs: TIMEOUT_MS.COMMAND,
    decode: decodeTempModel,
  };
}

export function createHistoryBatchCommand(
  start: number,
  end: number,
  historyMinTimestamp = 0,
): HidCommand<HistoryEntry[]> {
  return {
    cmd: CMD.GET_HISTORY,
    expectedResponse: RESP.HISTORY,
    payload: new Uint8Array([
      start & 0xff,
      (start >>> 8) & 0xff,
      end & 0xff,
      (end >>> 8) & 0xff,
    ]),
    timeoutMs: TIMEOUT_MS.HISTORY,
    decode: (payload) => decodeHistoryBatch(payload, historyMinTimestamp),
  };
}

export function createQi2StatusCommand(): HidCommand<Qi2Status> {
  return {
    cmd: CMD.GET_QI2_STATUS,
    expectedResponse: RESP.QI2_STATUS,
    timeoutMs: TIMEOUT_MS.COMMAND,
    decode: decodeQi2Status,
  };
}

export function createQi2LegacyWriteCommand(targetEnabled: boolean): HidCommand<Qi2WriteResponse> {
  return {
    cmd: CMD.SET_QI2_LEGACY,
    expectedResponse: RESP.SET_QI2_LEGACY,
    payload: new Uint8Array([targetEnabled ? 1 : 0]),
    timeoutMs: TIMEOUT_MS.QI2_LEGACY_WRITE,
    decode: decodeQi2WriteResponse,
  };
}

export function createQi2EncryptedWriteCommand(encryptedPayload: Uint8Array): HidCommand<Qi2WriteResponse> {
  return {
    cmd: CMD.SET_QI2_ENCRYPTED,
    expectedResponse: RESP.SET_QI2_ENCRYPTED,
    payload: encryptedPayload,
    timeoutMs: TIMEOUT_MS.QI2_ENCRYPTED_WRITE,
    decode: decodeQi2WriteResponse,
  };
}

export function createDisconnectCommand(): HidCommand<DisconnectResponse> {
  return {
    cmd: CMD.DISCONNECT,
    expectedResponse: RESP.DISCONNECT,
    timeoutMs: TIMEOUT_MS.DISCONNECT,
    decode: decodeDisconnectResponse,
  };
}
