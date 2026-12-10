import test from "node:test";
import assert from "node:assert/strict";
import { buildCommandFrame, buildHelloFrame, calculateCrc8, extractFrames, parseFrame } from "../src/protocol/codec.js";
import {
  decodeBatteryId,
  decodeBatteryInfo,
  decodeDisconnectResponse,
  decodeHelloResponse,
  decodeHistoryBatch,
} from "../src/protocol/decoders.js";
import {
  parseBatteryIdString,
  resolvePrimaryCellModel,
  shouldQueryTempModel,
  usesMiCodeForCellModel,
} from "../src/protocol/cellIdentity.js";
import { CMD } from "../src/protocol/constants.js";

test("Hello frame layout and CRC-8", () => {
  const { frame, timestamp } = buildHelloFrame(1700000000000);
  assert.equal(frame.length, 17);
  assert.equal(frame[0], 0xa5);
  assert.equal(frame[1], CMD.HELLO);
  assert.equal(frame[2], 13);
  assert.equal(timestamp, 1700000000 + 28800);
  const parsed = parseFrame(frame);
  assert.equal(parsed.crcValid, true);
});

test("extractFrames handles concatenated and partial packets", () => {
  const f1 = buildCommandFrame(CMD.GET_QI2_STATUS).subarray(0, 4);
  const f2 = buildCommandFrame(CMD.SET_QI2_LEGACY, new Uint8Array([1])).subarray(0, 5);
  const partial = new Uint8Array([0xa5, 0x17, 0x02, 0x00]);
  const combined = new Uint8Array(f1.length + f2.length + partial.length);
  combined.set(f1, 0);
  combined.set(f2, f1.length);
  combined.set(partial, f1.length + f2.length);

  const { frames, remaining } = extractFrames(combined);
  assert.equal(frames.length, 2);
  assert.equal(frames[0].crcValid, true);
  assert.equal(frames[1].crcValid, true);
  assert.deepEqual(remaining, partial);
});

test("extractFrames performs 1-byte sliding-window resync on payloadLength > 60 and CRC failure", () => {
  const valid = buildCommandFrame(0x17, new Uint8Array([0, 1])).subarray(0, 6);

  const oversizedPrefix = new Uint8Array([0xa5, 0x11, 0x64]);
  const bufOversized = new Uint8Array(oversizedPrefix.length + valid.length);
  bufOversized.set(oversizedPrefix, 0);
  bufOversized.set(valid, oversizedPrefix.length);

  const r1 = extractFrames(bufOversized);
  assert.equal(r1.frames.length, 1);
  assert.equal(r1.frames[0].command, 0x17);
  assert.deepEqual(r1.frames[0].payload, new Uint8Array([0, 1]));
  assert.ok(r1.frameErrors.some((e) => e.errorCode === "payload-too-large"));

  const strayA5Prefix = new Uint8Array([0xa5, 0x17, 0x01]);
  const bufBadCrc = new Uint8Array(strayA5Prefix.length + valid.length);
  bufBadCrc.set(strayA5Prefix, 0);
  bufBadCrc.set(valid, strayA5Prefix.length);

  const r2 = extractFrames(bufBadCrc, { ignoreCrc: false });
  assert.equal(r2.frames.length, 1);
  assert.equal(r2.frames[0].command, 0x17);
  assert.equal(r2.frames[0].crcValid, true);
  assert.ok(r2.frameErrors.some((e) => e.errorCode === "crc-mismatch"));
});

test("decodeHelloResponse handles 27-byte WPB0525S payload (24B SN & null-padded SN)", () => {
  const payload24 = new Uint8Array(27);
  payload24[0] = 10;
  payload24.set(new TextEncoder().encode("DMPB0525S202600000012345"), 2);
  payload24[26] = 1;
  const decoded24 = decodeHelloResponse(payload24);
  assert.equal(decoded24.modelId, 10);
  assert.equal(decoded24.modelConfig.model, "WPB0525S");
  assert.equal(decoded24.snBytes.length, 24);
  assert.equal(decoded24.serialNumber, "DMPB0525S202600000012345");
  assert.equal(decoded24.chargeState, 1);

  const payloadShort = new Uint8Array(27);
  payloadShort[0] = 10;
  payloadShort.set(new TextEncoder().encode("SN0525S12345"), 2);
  payloadShort[26] = 2;
  const decodedShort = decodeHelloResponse(payloadShort);
  assert.equal(decodedShort.snBytes.length, 24);
  assert.equal(decodedShort.serialNumber, "SN0525S12345");
  assert.equal(decodedShort.chargeState, 2);
});

test("decodeBatteryInfo matches official 18-byte layout (2B faultValue, series/parallel, signed current)", () => {
  const p = new Uint8Array(18);
  p[0] = 0;
  p[1] = 1;
  p[2] = 37;
  p[4] = 97;
  p[6] = (1 << 6) | 0;
  p[7] = 0x34; p[8] = 0x12;
  p[9] = 5; p[10] = 0;
  p[11] = 0x22;
  p[12] = 86;
  p[13] = 251;
  p[14] = 0x14; p[15] = 0x1e;
  p[16] = 0x24; p[17] = 0xfa;

  const info = decodeBatteryInfo(p);
  assert.equal(info.chargeState, 1);
  assert.equal(info.faultType, 0);
  assert.equal(info.errorValue, 0x1234);
  assert.equal(info.historyErrorCount, 5);
  assert.equal(info.series, 2);
  assert.equal(info.parallel, 2);
  assert.equal(info.cellCount, 4);
  assert.equal(info.level, 86);
  assert.equal(info.temperature, -5);
  assert.equal(info.voltage, 7700);
  assert.equal(info.current, -1500);
});

test("decodeHistoryBatch decodes official 1+8*N layout with UTC+8 correction & unit conversion", () => {
  const payload = new Uint8Array(1 + 16);
  payload[0] = 0;
  const dv = new DataView(payload.buffer);
  dv.setUint32(1, 1770000000 + 28800, true);
  payload[5] = 1;
  payload[6] = 0 | 1;
  dv.setUint16(7, 4450, true);

  dv.setUint32(9, 1775000000 + 28800, true);
  payload[13] = 2;
  payload[14] = 64 | 3;
  dv.setUint16(15, 56, true);

  const filtered = decodeHistoryBatch(payload, 1772323200);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].timestamp, 1775000000);
  assert.equal(filtered[0].nationalStandardFault, "充电高温");
  assert.equal(filtered[0].formattedValue, "56 °C");

  const all = decodeHistoryBatch(payload, 0);
  assert.equal(all.length, 2);
  assert.equal(all[0].nationalStandardFault, "1号电芯过压");
  assert.equal(all[0].formattedValue, "4.45 V");
});

test("decodeBatteryId tolerates 30/32/34-byte payloads and parseBatteryIdString handles -R- repurposing, checksum, and customCode", () => {
  const codeRepurpose = "ATLNCDF3M-R-9HJQABC1234";

  for (const extra of [0, 2, 4]) {
    const p = new Uint8Array(30 + extra);
    p[0] = 0;
    p[1] = 2;
    p.set(new TextEncoder().encode(codeRepurpose), 2);
    if (extra > 0) p.fill(0xee, 30);

    const decoded = decodeBatteryId(p);
    assert.equal(decoded.success, true);
    assert.equal(decoded.statusCode, 0);
    assert.equal(decoded.index, 2);
    assert.equal(decoded.trailingBytes, extra);
    assert.equal(decoded.raw, codeRepurpose);
    assert.equal(decoded.parsed.fixed.productionDate, "2025-03-21");
    assert.equal(decoded.parsed.repurposing, true);
    assert.equal(decoded.parsed.checksum, "9");
    assert.equal(decoded.parsed.miCode, "HJQ");
    assert.equal(decoded.parsed.miCodeInfo.cellModel, "436678N");
    assert.equal(decoded.parsed.customCode, "ABC1234");
  }

  const failedPayload = new Uint8Array(30);
  failedPayload[0] = 1;
  failedPayload[1] = 1;
  failedPayload.set(new TextEncoder().encode(codeRepurpose), 2);
  const failedDecoded = decodeBatteryId(failedPayload);
  assert.equal(failedDecoded.success, false);
  assert.equal(failedDecoded.raw, "");
  assert.equal(failedDecoded.parsed, null);
});

test("0x18 modelId > 15 primary cell model switching and 0x15 disconnect acknowledgement decoding", () => {
  const parsed = parseBatteryIdString("ATLNCDF3M-1HJQ0000001");
  assert.equal(parsed.fixed.enterpriseCode, "ATLN");
  assert.equal(parsed.fixed.assemblyFactory, "宁德新能源科技有限公司");
  assert.equal(parsed.repurposing, false);
  assert.equal(parsed.checksum, "1");
  assert.equal(parsed.miCode, "HJQ");
  assert.equal(parsed.customCode, "0000001");
  assert.equal(parsed.miCodeInfo.cellModel, "436678N");
  assert.equal(calculateCrc8(new Uint8Array([0xa5, 0x07, 0x00])), 0xe3);

  assert.equal(usesMiCodeForCellModel(10), true);
  assert.equal(usesMiCodeForCellModel(15), true);
  assert.equal(usesMiCodeForCellModel(16), false);
  assert.equal(shouldQueryTempModel(10, false), false);
  assert.equal(shouldQueryTempModel(16, false), true);
  assert.equal(shouldQueryTempModel(22, false), true);

  const tempModel = { statusCode: 0, success: true, lowTemp: -20, highTemp: 60, batteryModel: "NEWCELL99X" };
  assert.equal(resolvePrimaryCellModel(10, parsed, tempModel), "436678N");
  assert.equal(resolvePrimaryCellModel(16, parsed, tempModel), "NEWCELL99X");
  assert.equal(resolvePrimaryCellModel(22, null, tempModel), "NEWCELL99X");
  assert.equal(resolvePrimaryCellModel(16, parsed, null), "436678N");

  const discOk = decodeDisconnectResponse(new Uint8Array([0]));
  assert.equal(discOk.success, true);
  assert.equal(discOk.statusCode, 0);
});
