import type { Qi2ProtocolId, Qi2StrategyError } from "../types/domain.js";

export class HidDomainError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class HidTimeoutError extends HidDomainError {
  readonly command: number;
  readonly timeoutMs: number;

  constructor(command: number, timeoutMs: number) {
    super(
      "HID_TIMEOUT",
      `HID command 0x${command.toString(16).toUpperCase()} timed out after ${timeoutMs}ms`,
    );
    this.command = command;
    this.timeoutMs = timeoutMs;
  }
}

export class HidCrcError extends HidDomainError {
  readonly command: number;

  constructor(command: number) {
    super(
      "HID_CRC_MISMATCH",
      `CRC-8 mismatch on 0x${command.toString(16).toUpperCase().padStart(2, "0")}`,
    );
    this.command = command;
  }
}

export type SessionDetachedReason = "detached" | "closed" | "disconnected" | "not_connected" | "superseded";

const DETACHED_MESSAGES: Record<SessionDetachedReason, string> = {
  detached: "Session detached",
  closed: "Session closed",
  disconnected: "Device disconnected",
  not_connected: "Device is not connected",
  superseded: "Superseded by newer HID request",
};

export class SessionDetachedError extends HidDomainError {
  readonly reason: SessionDetachedReason;

  constructor(reason: SessionDetachedReason = "not_connected", customMessage?: string) {
    super("HID_SESSION_DETACHED", customMessage || DETACHED_MESSAGES[reason]);
    this.reason = reason;
  }
}

export class HidActiveFaultError extends HidDomainError {
  readonly faultCode: number;

  constructor(faultCode: number) {
    super("HID_ACTIVE_FAULT", `Device reports active fault (code=${faultCode})`);
    this.faultCode = faultCode;
  }
}

export class Qi2WriteRejectedError extends HidDomainError {
  readonly protocol: Qi2ProtocolId;
  readonly statusCode: number;

  constructor(protocol: Qi2ProtocolId, statusCode: number) {
    const label = protocol === "encrypted" ? "Encrypted" : "Legacy";
    super("QI2_WRITE_REJECTED", `${label} MPP 25W write rejected (status=${statusCode})`);
    this.protocol = protocol;
    this.statusCode = statusCode;
  }
}

export class Qi2ReadbackMismatchError extends HidDomainError {
  readonly protocol: Qi2ProtocolId;
  readonly attempts: number;

  constructor(protocol: Qi2ProtocolId, attempts: number) {
    super("QI2_READBACK_MISMATCH", `MPP 25W read-back mismatch after ${protocol} write`);
    this.protocol = protocol;
    this.attempts = attempts;
  }
}

export class Qi2ProtocolError extends HidDomainError {
  readonly protocol: string;
  readonly strategyErrors: readonly Qi2StrategyError[];
  readonly causes: readonly unknown[];

  constructor(
    protocol: string,
    message: string,
    strategyErrors: readonly Qi2StrategyError[] = [],
    causes: readonly unknown[] = [],
  ) {
    super("QI2_PROTOCOL_FAILED", message);
    this.protocol = protocol;
    this.strategyErrors = strategyErrors;
    this.causes = causes;
  }
}
