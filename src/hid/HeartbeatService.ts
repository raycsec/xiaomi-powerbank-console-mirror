import { CMD, RESP, TIMEOUT_MS } from "../protocol/constants.js";
import { buildHelloFrame, buildHelloFrameWithTimestamp } from "../protocol/codec.js";
import { decodeHelloResponse } from "../protocol/decoders.js";

export interface HeartbeatHost {
  readonly opened: boolean;
  readonly qi2InFlight: boolean;
  readonly sessionVersion: number;
  getLockedHelloTimestamp(): number | null;
  getSessionTimestamp(): number | null;
  enqueue<T>(operation: () => Promise<T>): Promise<T>;
  requestRawUnlocked(
    command: number,
    expectedResp: number | number[],
    timeoutMs: number,
    frame: Uint8Array,
    label?: string,
  ): Promise<Uint8Array & { __command?: number; __crcValid?: boolean }>;
  onHeartbeatHelloDecoded(chargeState: number): void;
  onHeartbeatSuccess(timestampMs: number): void;
  onHeartbeatError(err: Error, scheduledVersion: number): void;
}

export class HeartbeatService {
  async send(host: HeartbeatHost): Promise<void> {
    if (!host.opened || host.qi2InFlight) return;
    const scheduledVersion = host.sessionVersion;
    try {
      const lockedTs = host.getLockedHelloTimestamp() ?? host.getSessionTimestamp();
      const frame = lockedTs !== null ? buildHelloFrameWithTimestamp(lockedTs) : buildHelloFrame().frame;
      const hbPayload = await host.enqueue(async () => {
        if (!host.opened || host.qi2InFlight) return null;
        return host.requestRawUnlocked(CMD.HELLO, [RESP.HELLO, RESP.ECHO], TIMEOUT_MS.HELLO, frame, "Heartbeat");
      });
      if (!hbPayload) return;
      if (hbPayload.__command === RESP.HELLO) {
        try {
          const hbDecoded = decodeHelloResponse(hbPayload);
          host.onHeartbeatHelloDecoded(hbDecoded.chargeState);
        } catch {}
      }
      host.onHeartbeatSuccess(Date.now());
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      host.onHeartbeatError(err, scheduledVersion);
    }
  }
}
