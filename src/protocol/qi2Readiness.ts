import { getModelCapabilities } from "../config/models.js";
import { WIRELESS_WAKE_MIN_CURRENT_MA } from "./constants.js";
import { Qi2ProtocolError, Qi2WriteRejectedError } from "./errors.js";

const ACTIVATED_STORAGE_KEY = "pb_qi2_activated_v1";

export interface Wpb0525sReadinessInput {
  noChargeMode?: boolean;
  chargeState: number;
  batteryCurrent: number | null | undefined;
}

export interface Wpb0525sReadinessState {
  chargeState: number;
  usbIdleReady: boolean;
  wirelessAwakeReady: boolean;
  absCurrentMa: number;
  passedCount: number;
  totalCount: 2;
  allReady: boolean;
}

function hashDeviceKey(serialNumber: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < serialNumber.length; i += 1) {
    h ^= serialNumber.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function readActivatedSet(): Set<string> {
  if (typeof localStorage === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(ACTIVATED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === "string")) : new Set();
  } catch {
    return new Set();
  }
}

export function hasDeviceEverEnabledQi2(serialNumber: string | null | undefined): boolean {
  if (!serialNumber) return false;
  return readActivatedSet().has(hashDeviceKey(serialNumber));
}

export function markDeviceQi2EverEnabled(serialNumber: string | null | undefined): void {
  if (!serialNumber || typeof localStorage === "undefined") return;
  try {
    const set = readActivatedSet();
    set.add(hashDeviceKey(serialNumber));
    localStorage.setItem(ACTIVATED_STORAGE_KEY, JSON.stringify([...set].slice(-64)));
  } catch {}
}

export function isFirstTimeWpb0525sDevice(params: {
  is0525s: boolean;
  qi2Enabled: boolean | null | undefined;
  serialNumber?: string | null;
  sessionEverEnabled?: boolean;
}): boolean {
  if (!params.is0525s) return false;
  if (params.qi2Enabled !== false) return false;
  if (params.sessionEverEnabled) return false;
  if (hasDeviceEverEnabledQi2(params.serialNumber)) return false;
  return true;
}

export function evaluateWpb0525sReadiness(input: Wpb0525sReadinessInput): Wpb0525sReadinessState {
  const usbIdleReady = input.chargeState === 0;
  const absCurrentMa = input.batteryCurrent != null ? Math.abs(Math.round(input.batteryCurrent)) : 0;
  const wirelessAwakeReady =
    usbIdleReady && input.batteryCurrent != null && absCurrentMa >= WIRELESS_WAKE_MIN_CURRENT_MA;
  const passedCount = Number(usbIdleReady) + Number(wirelessAwakeReady);
  return {
    chargeState: input.chargeState,
    usbIdleReady,
    wirelessAwakeReady,
    absCurrentMa,
    passedCount,
    totalCount: 2,
    allReady: passedCount === 2,
  };
}

function hasWriteRejectedStatusOne(error: unknown, rawMessage: string): boolean {
  if (error instanceof Qi2WriteRejectedError) {
    return error.statusCode === 1;
  }
  if (error instanceof Qi2ProtocolError) {
    if (error.causes.some((cause) => cause instanceof Qi2WriteRejectedError && cause.statusCode === 1)) {
      return true;
    }
  }
  return /status=1\b/i.test(rawMessage);
}

export function classifyQi2ToggleError(params: {
  rawMessage: string;
  error?: unknown;
  targetEnabled: boolean;
  modelId: number | null | undefined;
  noChargeMode?: boolean;
  chargeState: number;
  batteryCurrent: number | null | undefined;
}): string {
  if (params.chargeState !== 0) {
    return "qi2_err_usb_power_active";
  }
  const absCurrent = params.batteryCurrent != null ? Math.abs(params.batteryCurrent) : 0;
  const requiresWirelessWake = getModelCapabilities(params.modelId).requiresFirstTimeWirelessWake;
  if (
    params.targetEnabled &&
    requiresWirelessWake &&
    absCurrent < WIRELESS_WAKE_MIN_CURRENT_MA &&
    hasWriteRejectedStatusOne(params.error, params.rawMessage)
  ) {
    return "qi2_err_0525s_wireless_asleep";
  }
  return params.rawMessage;
}
