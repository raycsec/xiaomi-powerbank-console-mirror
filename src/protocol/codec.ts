import type { ParsedFrame } from "../types/domain.js";
import { CMD, FRAME_HEAD, MAX_HID_FRAME_SIZE, MAX_HID_PAYLOAD_SIZE } from "./constants.js";

const HELLO_MAGIC = new TextEncoder().encode("xiaomi-pb");
const BEIJING_OFFSET_SECONDS = 8 * 60 * 60;

const CRC8_TABLE = (() => {
  const table = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let bit = 0; bit < 8; bit += 1) {
      c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff;
    }
    table[i] = c;
  }
  return table;
})();

const HEX_BYTE_TABLE: readonly string[] = Array.from({ length: 256 }, (_, i) =>
  i.toString(16).padStart(2, "0").toUpperCase(),
);

export function calculateCrc8(bytes: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC8_TABLE[crc ^ bytes[i]];
  }
  return crc;
}

export function bytesToHex(bytes: Uint8Array | number[], spaced = false): string {
  const len = bytes.length;
  if (len === 0) return "";
  const parts = new Array<string>(len);
  for (let i = 0; i < len; i += 1) {
    parts[i] = HEX_BYTE_TABLE[bytes[i] & 0xff];
  }
  return spaced ? parts.join(" ") : parts.join("");
}

export function buildCommandFrame(
  command: number,
  payload: Uint8Array = new Uint8Array(0),
): Uint8Array {
  if (payload.length > MAX_HID_FRAME_SIZE - 4) {
    throw new Error(`Payload exceeds max HID frame size: ${payload.length}`);
  }
  const frame = new Uint8Array(4 + payload.length);
  frame[0] = FRAME_HEAD;
  frame[1] = command;
  frame[2] = payload.length;
  frame.set(payload, 3);
  frame[3 + payload.length] = calculateCrc8(frame.subarray(0, 3 + payload.length));
  return frame;
}

export function buildHelloFrameWithTimestamp(timestamp: number): Uint8Array {
  const payload = new Uint8Array(13);
  new DataView(payload.buffer).setUint32(0, timestamp >>> 0, true);
  payload.set(HELLO_MAGIC, 4);
  return buildCommandFrame(CMD.HELLO, payload);
}

export function buildHelloFrame(
  nowMs = Date.now(),
): { frame: Uint8Array; timestamp: number } {
  const timestamp = (Math.floor(nowMs / 1000) + BEIJING_OFFSET_SECONDS) >>> 0;
  return { frame: buildHelloFrameWithTimestamp(timestamp), timestamp };
}

export function parseFrame(rawBytes: Uint8Array): ParsedFrame | null {
  if (rawBytes.length < 4 || rawBytes[0] !== FRAME_HEAD) return null;
  const payloadLength = rawBytes[2];
  if (payloadLength > MAX_HID_PAYLOAD_SIZE) return null;
  const totalLength = 4 + payloadLength;
  if (rawBytes.length < totalLength) return null;
  const payload = rawBytes.slice(3, 3 + payloadLength);
  const checksum = rawBytes[3 + payloadLength];
  const expectedChecksum = calculateCrc8(rawBytes.subarray(0, 3 + payloadLength));
  return {
    head: rawBytes[0],
    command: rawBytes[1],
    length: payloadLength,
    payload,
    checksum,
    expectedChecksum,
    crcValid: checksum === expectedChecksum,
    raw: rawBytes.slice(0, totalLength),
  };
}

export interface FrameDecodeError {
  errorCode: "payload-too-large" | "crc-mismatch";
  rawFrame: Uint8Array;
}

export interface ExtractFramesOptions {
  ignoreCrc?: boolean;
}

export function extractFrames(
  buffer: Uint8Array,
  options: ExtractFramesOptions = {},
): { frames: ParsedFrame[]; frameErrors: FrameDecodeError[]; remaining: Uint8Array } {
  const frames: ParsedFrame[] = [];
  const frameErrors: FrameDecodeError[] = [];
  const ignoreCrc = Boolean(options.ignoreCrc);
  let offset = 0;

  while (offset < buffer.length) {
    if (buffer[offset] !== FRAME_HEAD) {
      offset += 1;
      continue;
    }
    if (buffer.length - offset < 3) break;
    const payloadLength = buffer[offset + 2];
    if (payloadLength > MAX_HID_PAYLOAD_SIZE) {
      frameErrors.push({
        errorCode: "payload-too-large",
        rawFrame: buffer.slice(offset, Math.min(buffer.length, offset + 4)),
      });
      offset += 1;
      continue;
    }
    const totalLength = 4 + payloadLength;
    if (buffer.length - offset < totalLength) break;
    const parsed = parseFrame(buffer.subarray(offset, offset + totalLength));
    if (!parsed) {
      offset += 1;
      continue;
    }
    if (!parsed.crcValid && !ignoreCrc) {
      frameErrors.push({
        errorCode: "crc-mismatch",
        rawFrame: parsed.raw,
      });
      offset += 1;
      continue;
    }
    frames.push(parsed);
    offset += totalLength;
  }

  return { frames, frameErrors, remaining: offset === 0 ? buffer : buffer.slice(offset) };
}
