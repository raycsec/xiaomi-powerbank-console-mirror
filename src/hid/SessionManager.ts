import type {
  BatteryInfo,
  HelloResponse,
  HidTransport,
  ModelCapabilities,
  Qi2SessionMaterial,
} from "../types/domain.js";
import { getModelCapabilities } from "../config/models.js";

export interface DetachableSessionOwner {
  detachSessionWithoutClosing(): void;
}

const OPEN_DEVICE_SESSION_TS = new WeakMap<object, number>();
const ACTIVE_DEVICE_CLIENTS = new WeakMap<object, DetachableSessionOwner>();

export class SessionManager {
  qi2Session: Qi2SessionMaterial | null = null;
  initialHelloTimestamp: number | null = null;
  lastBatteryInfo: BatteryInfo | null = null;
  faultIgnoreCrc = true;

  getDeviceKey(transport: HidTransport): object {
    const raw = (transport as unknown as { device?: object })?.device;
    return raw && typeof raw === "object" ? raw : (transport as unknown as object);
  }

  claimDevice(transport: HidTransport, owner: DetachableSessionOwner): void {
    const key = this.getDeviceKey(transport);
    const prev = ACTIVE_DEVICE_CLIENTS.get(key);
    if (prev && prev !== owner) {
      prev.detachSessionWithoutClosing();
    }
    ACTIVE_DEVICE_CLIENTS.set(key, owner);
  }

  releaseOwnerOnly(transport: HidTransport, owner: DetachableSessionOwner): void {
    const key = this.getDeviceKey(transport);
    if (ACTIVE_DEVICE_CLIENTS.get(key) === owner) {
      ACTIVE_DEVICE_CLIENTS.delete(key);
    }
  }

  releaseDeviceLatch(transport: HidTransport, owner: DetachableSessionOwner): void {
    const key = this.getDeviceKey(transport);
    OPEN_DEVICE_SESSION_TS.delete(key);
    if (ACTIVE_DEVICE_CLIENTS.get(key) === owner) {
      ACTIVE_DEVICE_CLIENTS.delete(key);
    }
    this.resetForClose();
  }

  resetForOpen(): void {
    this.qi2Session = null;
    this.initialHelloTimestamp = null;
    this.lastBatteryInfo = null;
    this.faultIgnoreCrc = true;
  }

  resetForClose(): void {
    this.qi2Session = null;
    this.initialHelloTimestamp = null;
    this.lastBatteryInfo = null;
    this.faultIgnoreCrc = true;
  }

  getLockedHelloTimestamp(transport: HidTransport): number | null {
    return this.initialHelloTimestamp ?? OPEN_DEVICE_SESSION_TS.get(this.getDeviceKey(transport)) ?? null;
  }

  resolveCapabilities(modelId?: number | null): ModelCapabilities {
    const id = modelId ?? this.qi2Session?.modelId ?? null;
    return getModelCapabilities(id);
  }

  latchHelloSession(
    transport: HidTransport,
    timestamp: number,
    decoded: Pick<HelloResponse, "snBytes" | "modelId" | "chargeState">,
  ): number {
    if (this.initialHelloTimestamp === null) {
      this.initialHelloTimestamp = timestamp;
    }
    const key = this.getDeviceKey(transport);
    OPEN_DEVICE_SESSION_TS.set(key, this.initialHelloTimestamp);
    const caps = getModelCapabilities(decoded.modelId);
    const effectiveTs = caps.locksInitialHelloTimestamp ? this.initialHelloTimestamp : timestamp;
    this.qi2Session = {
      timestamp: effectiveTs,
      snBytes: decoded.snBytes,
      modelId: decoded.modelId,
      chargeState: decoded.chargeState,
    };
    return effectiveTs;
  }

  updateHeartbeatChargeState(chargeState: number): void {
    if (!this.qi2Session) return;
    const caps = getModelCapabilities(this.qi2Session.modelId);
    this.qi2Session = {
      ...this.qi2Session,
      timestamp:
        caps.locksInitialHelloTimestamp && this.initialHelloTimestamp !== null
          ? this.initialHelloTimestamp
          : this.qi2Session.timestamp,
      chargeState,
    };
  }

  recordBatteryInfo(info: BatteryInfo): void {
    this.lastBatteryInfo = info;
    if (this.qi2Session) {
      this.qi2Session = {
        ...this.qi2Session,
        chargeState: info.chargeState,
      };
    }
  }
}
