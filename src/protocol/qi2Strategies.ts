import type { Qi2ProtocolId, Qi2Status, Qi2StrategyResult } from "../types/domain.js";
import type { HidClient } from "../hid/HidClient.js";
import { getModelCapabilities } from "../config/models.js";
import { CMD, RESP, TIMEOUT_MS } from "./constants.js";
import { buildHelloFrame, buildHelloFrameWithTimestamp } from "./codec.js";
import {
  createBatteryInfoCommand,
  createQi2EncryptedWriteCommand,
  createQi2LegacyWriteCommand,
  createQi2StatusCommand,
} from "./commands.js";
import { decodeHelloResponse } from "./decoders.js";
import {
  HidActiveFaultError,
  Qi2ReadbackMismatchError,
  Qi2WriteRejectedError,
} from "./errors.js";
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
  const statusCmd = createQi2StatusCommand();
  let lastStatus: Qi2Status | null = null;

  for (let attempt = 0; attempt < retries; attempt += 1) {
    if (!client.opened) break;
    if (attempt > 0 && intervalMs > 0) await sleep(intervalMs);
    try {
      lastStatus = await client.executeUnlocked(statusCmd);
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
    const before = await client.executeUnlocked(createQi2StatusCommand());
    if (!options.forceWrite && before.success && before.enabled === targetEnabled) {
      return { protocol: "legacy", skipped: true, status: before, attempts: 0 };
    }

    if (commandDelayMs > 0) await sleep(commandDelayMs);
    const writeResp = await client.executeUnlocked(createQi2LegacyWriteCommand(targetEnabled));
    if (!writeResp.success) {
      throw new Qi2WriteRejectedError("legacy", writeResp.statusCode);
    }

    const poll = await pollQi2Status(client, targetEnabled, options);
    if (!poll.settled || !poll.status) {
      throw new Qi2ReadbackMismatchError("legacy", poll.attempts);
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

    const lockedTs = client.getLockedHelloTimestamp() ?? client.qi2Session?.timestamp;
    if (client.qi2Session?.snBytes?.length && typeof lockedTs === "number" && Number.isInteger(lockedTs)) {
      snBytes = client.qi2Session.snBytes;
      modelId = client.qi2Session.modelId;
      const locksTs = getModelCapabilities(modelId).locksInitialHelloTimestamp;
      timestamp = locksTs && client.initialHelloTimestamp !== null ? client.initialHelloTimestamp : lockedTs;
    } else {
      const existingDeviceTs = client.getLockedHelloTimestamp();
      const built = existingDeviceTs !== null
        ? { frame: buildHelloFrameWithTimestamp(existingDeviceTs), timestamp: existingDeviceTs }
        : buildHelloFrame();
      const helloPayload = await client.requestRawUnlocked(
        CMD.HELLO,
        RESP.HELLO,
        TIMEOUT_MS.HELLO,
        built.frame,
        "Hello (MPP 25W session)",
      );
      const hello = decodeHelloResponse(helloPayload);
      snBytes = hello.snBytes;
      modelId = hello.modelId;
      timestamp = client.latchHelloSession(built.timestamp, hello);
    }

    if (!snBytes.length) {
      throw new Error("Device serial bytes unavailable");
    }

    if (commandDelayMs > 0) await sleep(commandDelayMs);
    const before = await client.executeUnlocked(createQi2StatusCommand());
    if (!options.forceWrite && before.success && before.enabled === targetEnabled) {
      return { protocol: "encrypted", skipped: true, status: before, attempts: 0 };
    }

    if (commandDelayMs > 0) await sleep(commandDelayMs);
    const battery = await client.executeUnlocked(createBatteryInfoCommand());
    client.recordBatteryInfo(battery);
    if (!battery.success) {
      throw new Error(`Battery info query failed (status=${battery.statusCode})`);
    }
    if (targetEnabled && !options.ignoreFault && battery.faultType !== 0) {
      throw new HidActiveFaultError(battery.faultType);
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
      return client.executeUnlocked(createQi2EncryptedWriteCommand(encrypted));
    };

    let writeResp = await sendEncryptedWrite(timestamp, snBytes);
    const locksInitialTs = getModelCapabilities(modelId).locksInitialHelloTimestamp;

    if (!writeResp.success && !locksInitialTs) {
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
      throw new Qi2WriteRejectedError("encrypted", writeResp.statusCode);
    }

    const poll = await pollQi2Status(client, targetEnabled, options);
    if (!poll.settled || !poll.status) {
      throw new Qi2ReadbackMismatchError("encrypted", poll.attempts);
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
