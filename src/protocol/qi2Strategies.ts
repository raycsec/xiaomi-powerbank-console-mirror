import type { Qi2ProtocolId, Qi2Status, Qi2StrategyResult } from "../types/domain.js";
import type { HidClient } from "../hid/HidClient.js";
import { CMD, RESP, TIMEOUT_MS } from "./constants.js";
import {
  decodeBatteryInfo,
  decodeHelloResponse,
  decodeQi2Status,
  decodeQi2WriteResponse,
} from "./decoders.js";
import { buildHelloFrame } from "./codec.js";
import { buildEncryptedQi2Payload } from "./qi2Crypto.js";

export interface Qi2ExecuteOptions {
  commandDelayMs?: number;
  readbackRetries?: number;
  readbackIntervalMs?: number;
  ignoreFault?: boolean;
  forceWrite?: boolean;
}

export interface Qi2Strategy {
  readonly id: Qi2ProtocolId;
  execute(client: HidClient, targetEnabled: boolean, options?: Qi2ExecuteOptions): Promise<Qi2StrategyResult>;
}

const SESSION_REFRESH_AGE_SECONDS = 15;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function pollQi2Status(
  client: HidClient,
  targetEnabled: boolean,
  options: Qi2ExecuteOptions = {},
): Promise<{ settled: boolean; attempts: number; status: Qi2Status | null }> {
  const retries = options.readbackRetries ?? TIMEOUT_MS.QI2_READBACK_RETRIES;
  const intervalMs = options.readbackIntervalMs ?? TIMEOUT_MS.QI2_READBACK_INTERVAL;
  let lastStatus: Qi2Status | null = null;

  for (let attempt = 0; attempt < retries; attempt += 1) {
    if (attempt > 0 && intervalMs > 0) await sleep(intervalMs);
    try {
      const payload = await client.requestUnlocked(CMD.GET_QI2_STATUS, RESP.QI2_STATUS, TIMEOUT_MS.COMMAND);
      lastStatus = decodeQi2Status(payload);
      if (lastStatus.success && lastStatus.enabled === targetEnabled) {
        return { settled: true, attempts: attempt + 1, status: lastStatus };
      }
    } catch {
      lastStatus = null;
    }
  }
  return { settled: false, attempts: retries, status: lastStatus };
}

export const legacyQi2Strategy: Qi2Strategy = {
  id: "legacy",
  async execute(client: HidClient, targetEnabled: boolean, options: Qi2ExecuteOptions = {}): Promise<Qi2StrategyResult> {
    const commandDelayMs = options.commandDelayMs ?? 150;
    const before = decodeQi2Status(
      await client.requestUnlocked(CMD.GET_QI2_STATUS, RESP.QI2_STATUS, TIMEOUT_MS.COMMAND),
    );
    if (!options.forceWrite && before.success && before.enabled === targetEnabled) {
      return { protocol: "legacy", skipped: true, status: before, attempts: 0 };
    }

    if (commandDelayMs > 0) await sleep(commandDelayMs);
    const writeResp = decodeQi2WriteResponse(
      await client.requestUnlocked(
        CMD.SET_QI2_LEGACY,
        RESP.SET_QI2_LEGACY,
        TIMEOUT_MS.QI2_LEGACY_WRITE,
        new Uint8Array([targetEnabled ? 1 : 0]),
      ),
    );
    if (!writeResp.success) {
      throw new Error(`Legacy MPP 25W write rejected (status=${writeResp.statusCode})`);
    }

    const poll = await pollQi2Status(client, targetEnabled, options);
    if (!poll.settled || !poll.status) {
      throw new Error("MPP 25W read-back mismatch after legacy write");
    }
    return {
      protocol: "legacy",
      skipped: false,
      writeStatus: writeResp.statusCode,
      status: poll.status,
      attempts: poll.attempts,
    };
  },
};

export const encryptedQi2Strategy: Qi2Strategy = {
  id: "encrypted",
  async execute(client: HidClient, targetEnabled: boolean, options: Qi2ExecuteOptions = {}): Promise<Qi2StrategyResult> {
    const commandDelayMs = options.commandDelayMs ?? 150;

    let snBytes: Uint8Array;
    let timestamp: number;
    let modelId: number | null = null;

    const lockedTs = client.initialHelloTimestamp ?? client.qi2Session?.timestamp;
    if (client.qi2Session?.snBytes?.length && typeof lockedTs === "number" && Number.isInteger(lockedTs)) {
      snBytes = client.qi2Session.snBytes;
      modelId = client.qi2Session.modelId;
      timestamp = modelId === 10 && client.initialHelloTimestamp !== null ? client.initialHelloTimestamp : lockedTs;
    } else {
      const { frame: helloFrame, timestamp: freshTs } = buildHelloFrame();
      const helloPayload = await client.requestRawUnlocked(
        CMD.HELLO,
        RESP.HELLO,
        TIMEOUT_MS.HELLO,
        helloFrame,
        "Hello (MPP 25W session)",
      );
      const hello = decodeHelloResponse(helloPayload);
      snBytes = hello.snBytes;
      timestamp = freshTs;
      modelId = hello.modelId;
      client.qi2Session = {
        timestamp,
        snBytes: hello.snBytes,
        modelId: hello.modelId,
        chargeState: hello.chargeState,
      };
    }

    if (!snBytes.length) {
      throw new Error("Device serial bytes unavailable");
    }

    if (commandDelayMs > 0) await sleep(commandDelayMs);
    const before = decodeQi2Status(
      await client.requestUnlocked(CMD.GET_QI2_STATUS, RESP.QI2_STATUS, TIMEOUT_MS.COMMAND),
    );
    if (!options.forceWrite && before.success && before.enabled === targetEnabled) {
      return { protocol: "encrypted", skipped: true, status: before, attempts: 0 };
    }

    if (commandDelayMs > 0) await sleep(commandDelayMs);
    const battery = decodeBatteryInfo(
      await client.requestUnlocked(CMD.GET_BATTERY_INFO, RESP.BATTERY_INFO, TIMEOUT_MS.COMMAND),
    );
    if (!battery.success) {
      throw new Error(`Battery info query failed (status=${battery.statusCode})`);
    }
    if (targetEnabled && !options.ignoreFault && battery.faultType !== 0) {
      throw new Error(`Device reports active fault (code=${battery.faultType})`);
    }

    const sendEncryptedWrite = async (ts: number, sn: Uint8Array) => {
      const encrypted = await buildEncryptedQi2Payload({
        snBytes: sn,
        timestamp: ts,
        health: battery.health,
        cycles: battery.cycleCount,
        enabled: targetEnabled,
      });
      if (commandDelayMs > 0) await sleep(commandDelayMs);
      return decodeQi2WriteResponse(
        await client.requestUnlocked(
          CMD.SET_QI2_ENCRYPTED,
          RESP.SET_QI2_ENCRYPTED,
          TIMEOUT_MS.QI2_ENCRYPTED_WRITE,
          encrypted,
        ),
      );
    };

    let writeResp = await sendEncryptedWrite(timestamp, snBytes);

    if (!writeResp.success && modelId !== 10) {
      const { frame: refreshFrame, timestamp: refreshTs } = buildHelloFrame();
      if (refreshTs - timestamp >= SESSION_REFRESH_AGE_SECONDS) {
        const refreshPayload = await client.requestRawUnlocked(
          CMD.HELLO,
          RESP.HELLO,
          TIMEOUT_MS.HELLO,
          refreshFrame,
          "Hello (MPP 25W refresh)",
        );
        const refreshed = decodeHelloResponse(refreshPayload);
        if (refreshed.snBytes.length) {
          snBytes = refreshed.snBytes;
          timestamp = refreshTs;
          modelId = refreshed.modelId;
          client.qi2Session = {
            timestamp,
            snBytes: refreshed.snBytes,
            modelId: refreshed.modelId,
            chargeState: refreshed.chargeState,
          };
          writeResp = await sendEncryptedWrite(timestamp, snBytes);
        }
      }
    }

    if (!writeResp.success) {
      throw new Error(`Encrypted MPP 25W write rejected (status=${writeResp.statusCode})`);
    }

    const poll = await pollQi2Status(client, targetEnabled, options);
    if (!poll.settled || !poll.status) {
      throw new Error("MPP 25W read-back mismatch after encrypted write");
    }

    return {
      protocol: "encrypted",
      skipped: false,
      writeStatus: writeResp.statusCode,
      status: poll.status,
      attempts: poll.attempts,
      diagnostics: {
        modelId,
        timestamp,
        health: battery.health,
        cycles: battery.cycleCount,
        fault: battery.faultType,
      },
    };
  },
};

export const QI2_STRATEGIES: Record<Qi2ProtocolId, Qi2Strategy> = {
  legacy: legacyQi2Strategy,
  encrypted: encryptedQi2Strategy,
};
