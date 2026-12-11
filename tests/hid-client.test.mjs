import { webcrypto } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import test from "node:test";
import assert from "node:assert/strict";
import { HidClient } from "../src/hid/HidClient.js";
import { MockHidTransport } from "../src/hid/MockHidTransport.js";
import { WebHidTransport } from "../src/hid/WebHidTransport.js";
import { resolveModelConfig } from "../src/config/models.js";
import { buildCommandFrame, bytesToHex } from "../src/protocol/codec.js";
import { CMD } from "../src/protocol/constants.js";
import { buildEncryptedQi2Payload } from "../src/protocol/qi2Crypto.js";
import {
  classifyQi2ToggleError,
  evaluateWpb0525sReadiness,
  isFirstTimeWpb0525sDevice,
} from "../src/protocol/qi2Readiness.js";

test("Full HID read flow: handshake caches qi2Session, heartbeat preserves session timestamp, disconnect sends 0x05->0x15 and clears session", async () => {
  const transport = new MockHidTransport({ modelId: 16 });
  const client = new HidClient(transport, { consoleLog: false });
  await client.open();

  const hello = await client.handshake();
  assert.equal(hello.isEcho, false);
  assert.equal(hello.modelConfig.model, "WPB1026S");
  assert.ok(client.qi2Session);
  const initialTs = client.qi2Session.timestamp;
  assert.ok(client.lastHeartbeatAt > 0);

  const batt = await client.getBatteryInfo();
  assert.equal(batt.level, 86);
  assert.equal(batt.health, 97);

  const cells = await client.getCellStatus(batt.cellCount);
  assert.equal(cells.length, 2);
  assert.equal(cells[0].voltage, 3850);

  const id1 = await client.getBatteryId(1);
  assert.ok(id1.raw.startsWith("ATLN"));

  const tempModel = await client.getTempModel();
  assert.equal(tempModel.lowTemp, -20);
  assert.equal(tempModel.highTemp, 60);
  assert.equal(tempModel.batteryModel, "436678N");

  const history = await client.getHistory(1, 7);
  assert.equal(history.length, 2);

  await client.sendHeartbeat();
  assert.equal(transport.state.lastHelloTimestamp, initialTs);

  const discRes = await client.disconnect();
  assert.equal(discRes.success, true);
  assert.equal(discRes.statusCode, 0);
  assert.ok(transport.sentFrames.some((f) => f.command === CMD.DISCONNECT));
  assert.equal(transport.opened, false);
  assert.equal(client.qi2Session, null);
});

test("WPB0525S first-time readiness evaluator, error classifier, and silent getBatteryInfo non-interference", async () => {
  assert.equal(
    isFirstTimeWpb0525sDevice({ is0525s: true, qi2Enabled: false, serialNumber: "SN0525NEW", sessionEverEnabled: false }),
    true,
  );
  assert.equal(
    isFirstTimeWpb0525sDevice({ is0525s: false, qi2Enabled: false, serialNumber: "SN1026NEW", sessionEverEnabled: false }),
    false,
  );
  assert.equal(
    isFirstTimeWpb0525sDevice({ is0525s: true, qi2Enabled: true, serialNumber: "SN0525ON", sessionEverEnabled: false }),
    false,
  );
  assert.equal(
    isFirstTimeWpb0525sDevice({ is0525s: true, qi2Enabled: false, serialNumber: "SN0525PREV", sessionEverEnabled: true }),
    false,
  );

  const rWarn = evaluateWpb0525sReadiness({ noChargeMode: true, chargeState: 0, batteryCurrent: 0 });
  assert.equal(rWarn.chargeState, 0);
  assert.equal(rWarn.usbIdleReady, true);
  assert.equal(rWarn.wirelessAwakeReady, false);
  assert.equal(rWarn.passedCount, 1);
  assert.equal(rWarn.totalCount, 2);
  assert.equal(rWarn.allReady, false);

  const rUsbFail = evaluateWpb0525sReadiness({ noChargeMode: false, chargeState: 2, batteryCurrent: -600 });
  assert.equal(rUsbFail.chargeState, 2);
  assert.equal(rUsbFail.usbIdleReady, false);
  assert.equal(rUsbFail.wirelessAwakeReady, false);
  assert.equal(rUsbFail.passedCount, 0);

  const rPass = evaluateWpb0525sReadiness({ noChargeMode: false, chargeState: 0, batteryCurrent: 439 });
  assert.equal(rPass.allReady, true);
  assert.equal(rPass.passedCount, 2);
  assert.equal(rPass.absCurrentMa, 439);

  assert.equal(
    classifyQi2ToggleError({
      rawMessage: "encrypted: Encrypted MPP 25W write rejected (status=1)",
      targetEnabled: true,
      modelId: 10,
      noChargeMode: false,
      chargeState: 0,
      batteryCurrent: 400,
    }),
    "encrypted: Encrypted MPP 25W write rejected (status=1)",
  );
  assert.equal(
    classifyQi2ToggleError({
      rawMessage: "encrypted: Encrypted MPP 25W write rejected (status=1)",
      targetEnabled: true,
      modelId: 10,
      noChargeMode: true,
      chargeState: 2,
      batteryCurrent: -500,
    }),
    "qi2_err_usb_power_active",
  );
  assert.equal(
    classifyQi2ToggleError({
      rawMessage: "encrypted: Encrypted MPP 25W write rejected (status=1)",
      targetEnabled: true,
      modelId: 10,
      noChargeMode: true,
      chargeState: 0,
      batteryCurrent: 0,
    }),
    "qi2_err_0525s_wireless_asleep",
  );

  const logs = [];
  const transport = new MockHidTransport({ modelId: 10 });
  const client = new HidClient(transport, { consoleLog: false, onLog: (e) => logs.push(e) });
  await client.open();
  const hello = await client.handshake();
  const latchedTs = client.qi2Session.timestamp;
  const beforeLen = logs.length;

  const silentBatt = await client.getBatteryInfo({ silent: true });
  assert.equal(silentBatt.level, 86);
  assert.equal(logs.length, beforeLen);
  assert.equal(client.qi2Session.timestamp, latchedTs);

  const res = await client.setQi2(true, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 0,
  });
  assert.equal(res.status.enabled, true);
  assert.equal(transport.sentFrames.filter((f) => f.command === CMD.HELLO).length, 1);
  await client.close();
});

test("WPB1007ZX (modelId = 11) exempts broken firmware CRC-8 while non-11 models strictly reject corrupted CRC-8", async () => {
  const t11 = new MockHidTransport({ modelId: 11, corruptResponseCrc: true });
  const c11 = new HidClient(t11, { consoleLog: false });
  await c11.open();
  const h11 = await c11.handshake();
  assert.equal(h11.modelId, 11);
  assert.equal(h11.modelConfig.model, "WPB1007ZX");
  assert.equal(c11.faultIgnoreCrc, true);

  const b11 = await c11.getBatteryInfo();
  assert.equal(b11.level, 86);
  const disc11 = await c11.disconnect();
  assert.equal(disc11.success, true);

  const t10 = new MockHidTransport({ modelId: 10, corruptResponseCrc: true });
  const c10 = new HidClient(t10, { consoleLog: false });
  await c10.open();
  await assert.rejects(() => c10.handshake(), /CRC-8 mismatch/);
  await c10.close();
});

test("getBatteryId automatically retries transient per-cell 0x14 failures and supports 32/34-byte trailing payloads", async () => {
  const transport = new MockHidTransport({
    modelId: 16,
    batteryIdFailRemaining: { 1: 2, 2: 5 },
    batteryIdTrailingBytes: 4,
  });
  const client = new HidClient(transport, { consoleLog: false });
  await client.open();
  await client.handshake();

  const cell1 = await client.getBatteryId(1, { retryDelayMs: 1 });
  assert.equal(cell1.success, true);
  assert.equal(cell1.trailingBytes, 4);
  assert.ok(cell1.raw.startsWith("ATLN"));
  assert.equal(transport.sentFrames.filter((f) => f.command === CMD.GET_BATTERY_ID && f.payload[0] === 1).length, 3);

  await assert.rejects(() => client.getBatteryId(2, { retryDelayMs: 1 }), /status=1/);
  assert.equal(transport.sentFrames.filter((f) => f.command === CMD.GET_BATTERY_ID && f.payload[0] === 2).length, 3);
  await client.disconnect();
});

test("WebHidTransport.findAuthorizedForRecovery prefers already-opened Xiaomi device and avoids ambiguous unopened lists", async () => {
  const origNav = globalThis.navigator;
  try {
    const devUnopened = { vendorId: 0x2717, productId: 0x5116, productName: "PB-A", opened: false };
    const devOpened = { vendorId: 0x1a86, productId: 0xfe0c, productName: "PB-B", opened: true };
    const devNonXiaomi = { vendorId: 0x1234, productId: 0x5678, productName: "Other", opened: true };

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        hid: {
          requestDevice: async () => [],
          getDevices: async () => [devNonXiaomi, devUnopened, devOpened],
        },
      },
    });
    const recoveredOpened = await WebHidTransport.findAuthorizedForRecovery();
    assert.ok(recoveredOpened);
    assert.equal(recoveredOpened.info.productName, "PB-B");

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        hid: {
          requestDevice: async () => [],
          getDevices: async () => [devUnopened],
        },
      },
    });
    const recoveredSingle = await WebHidTransport.findAuthorizedForRecovery();
    assert.ok(recoveredSingle);
    assert.equal(recoveredSingle.info.productName, "PB-A");

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        hid: {
          requestDevice: async () => [],
          getDevices: async () => [
            { vendorId: 0x2717, productId: 0x5116, productName: "PB-1", opened: false },
            { vendorId: 0x2717, productId: 0x5116, productName: "PB-2", opened: false },
          ],
        },
      },
    });
    const ambiguous = await WebHidTransport.findAuthorizedForRecovery();
    assert.equal(ambiguous, null);
  } finally {
    if (origNav === undefined) {
      delete globalThis.navigator;
    } else {
      Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNav });
    }
  }
});

test("Per-model protocol configuration: WPB0525S & WPB1026S reuse encrypted, WPB1025S keeps legacy + encrypted", () => {
  const m0525 = resolveModelConfig(10);
  assert.equal(m0525.capabilities.qi2.mode, "enabled");
  assert.deepEqual(m0525.capabilities.qi2.protocols, ["encrypted"]);

  const m1026 = resolveModelConfig(16);
  assert.equal(m1026.capabilities.qi2.mode, "enabled");
  assert.deepEqual(m1026.capabilities.qi2.protocols, ["encrypted"]);

  const m1025a = resolveModelConfig(9);
  assert.equal(m1025a.capabilities.qi2.mode, "enabled");
  assert.deepEqual(m1025a.capabilities.qi2.protocols, ["legacy", "encrypted"]);

  const m1025b = resolveModelConfig(19);
  assert.equal(m1025b.capabilities.qi2.mode, "enabled");
  assert.deepEqual(m1025b.capabilities.qi2.protocols, ["legacy", "encrypted"]);

  const m1025c = resolveModelConfig(12);
  assert.equal(m1025c.capabilities.qi2.mode, "experimental");
  assert.deepEqual(m1025c.capabilities.qi2.protocols, ["encrypted", "legacy"]);

  assert.equal(resolveModelConfig(17).connection, "C1");
  assert.equal(resolveModelConfig(18).connection, "C1");
});

test("Deterministic 0xE6 vectors verify WPB0525S, WPB1026S and WPB1025S share identical AES-128-CCM algorithm", async () => {
  const sn0525 = new Uint8Array(24);
  sn0525.set(new TextEncoder().encode("TEST0525S00000001234"), 0);
  const p0525 = await buildEncryptedQi2Payload({
    snBytes: sn0525,
    timestamp: 1796930513,
    health: 100,
    cycles: 5,
    enabled: true,
  });
  const frame0525 = buildCommandFrame(CMD.SET_QI2_ENCRYPTED, p0525);
  assert.equal(bytesToHex(frame0525, true), "A5 E6 09 26 44 C4 45 D8 41 27 11 73 7A");

  const sn1026 = new TextEncoder().encode("TEST1026S00000005678");
  const p1026 = await buildEncryptedQi2Payload({
    snBytes: sn1026,
    timestamp: 0x6b03fc13,
    health: 100,
    cycles: 0,
    enabled: true,
  });
  assert.equal(bytesToHex(p1026, true), "4A D8 FA 05 F5 B6 DC E9 DC");

  const sn1025 = new Uint8Array(20).fill(0xff);
  const p1025 = await buildEncryptedQi2Payload({
    snBytes: sn1025,
    timestamp: 0x6b038237,
    health: 100,
    cycles: 0,
    enabled: false,
  });
  assert.equal(bytesToHex(p1025, true), "35 53 00 46 17 B9 34 20 83");
});

test("WPB0525S firmware locking session key to initial Hello timestamp succeeds across enable & disable with zero extra Hellos", async () => {
  let qi2Enabled = false;
  let firstHelloTs = null;
  let helloCount = 0;
  const sn24 = new Uint8Array(24);
  sn24.set(new TextEncoder().encode("TEST0525S00000001234"), 0);
  const handlers = new Set();

  const strictWpb0525sTransport = {
    kind: "demo",
    info: { productName: "XiaomiPowerBank", vendorId: 0x2717, productId: 0x5116 },
    async open() {},
    async close() {},
    onInputReport(fn) {
      handlers.add(fn);
      return () => handlers.delete(fn);
    },
    onDisconnect() {
      return () => {};
    },
    async send(frame) {
      const cmd = frame[1];
      const emit = (respCmd, payload) => {
        const resp = buildCommandFrame(respCmd, payload);
        for (const fn of handlers) fn(resp);
      };
      if (cmd === CMD.HELLO) {
        helloCount += 1;
        const rxTs = new DataView(frame.buffer, frame.byteOffset + 3, 4).getUint32(0, true);
        if (firstHelloTs === null) {
          firstHelloTs = rxTs;
        }
        const p = new Uint8Array(27);
        p[0] = 10;
        p[1] = 0;
        p.set(sn24, 2);
        p[26] = 0;
        emit(0x10, p);
      } else if (cmd === CMD.GET_QI2_STATUS) {
        emit(0x17, new Uint8Array([0, qi2Enabled ? 1 : 0]));
      } else if (cmd === CMD.GET_BATTERY_INFO) {
        const p = new Uint8Array(18);
        p[0] = 0;
        p[1] = 1;
        p[2] = 5;
        p[3] = 0;
        p[4] = 100;
        p[5] = 0;
        p[11] = 0x11;
        p[12] = 85;
        p[13] = 24;
        p[14] = 0x6d;
        p[15] = 0x0f;
        emit(0x11, p);
      } else if (cmd === CMD.SET_QI2_LEGACY) {
        emit(0x16, new Uint8Array([1]));
      } else if (cmd === CMD.SET_QI2_ENCRYPTED) {
        const sent = frame.slice(3, 3 + frame[2]);
        for (const target of [true, false]) {
          const expected = await buildEncryptedQi2Payload({
            snBytes: sn24,
            timestamp: firstHelloTs,
            health: 100,
            cycles: 5,
            enabled: target,
          });
          if (sent.length === expected.length && sent.every((b, i) => b === expected[i])) {
            qi2Enabled = target;
            emit(0xf6, new Uint8Array([0]));
            return;
          }
        }
        emit(0xf6, new Uint8Array([1]));
      }
    },
  };

  const client = new HidClient(strictWpb0525sTransport, { consoleLog: false });
  await client.open();
  const hello = await client.handshake();
  assert.equal(helloCount, 1);
  assert.equal(hello.chargeState, 0);

  const onRes = await client.setQi2(true, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 0,
  });
  assert.equal(onRes.protocol, "encrypted");
  assert.equal(onRes.usedFallback, false);
  assert.equal(onRes.status.enabled, true);
  assert.equal(helloCount, 1);

  const offRes = await client.setQi2(false, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 0,
  });
  assert.equal(offRes.protocol, "encrypted");
  assert.equal(offRes.status.enabled, false);
  assert.equal(helloCount, 1);

  await client.close();
});

test("WPB1026S MPP 25W encrypted enable & disable with delayed read-back polling", async () => {
  const transport = new MockHidTransport({ modelId: 16, readbackDelayReads: 2 });
  const client = new HidClient(transport, { consoleLog: false });
  await client.open();
  const hello = await client.handshake();
  assert.deepEqual(hello.modelConfig.capabilities.qi2.protocols, ["encrypted"]);

  const onRes = await client.setQi2(true, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 5,
  });
  assert.equal(onRes.protocol, "encrypted");
  assert.equal(onRes.usedFallback, false);
  assert.equal(onRes.attempts, 3);
  assert.equal(onRes.status.enabled, true);

  const offRes = await client.setQi2(false, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 5,
  });
  assert.equal(offRes.status.enabled, false);
  await client.close();
});

test("WPB1025S supports both legacy 0x06 and automatic fallback to shared encrypted 0xE6 (including 0xFF raw SN)", async () => {
  const tLegacy = new MockHidTransport({
    modelId: 9,
    acceptLegacyQi2: true,
    acceptEncryptedQi2: false,
  });
  const cLegacy = new HidClient(tLegacy, { consoleLog: false });
  await cLegacy.open();
  const hLegacy = await cLegacy.handshake();
  const rLegacy = await cLegacy.setQi2(true, hLegacy.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 2,
  });
  assert.equal(rLegacy.protocol, "legacy");
  assert.equal(rLegacy.usedFallback, false);
  assert.equal(rLegacy.status.enabled, true);
  await cLegacy.close();

  const tEnc = new MockHidTransport({
    modelId: 19,
    snBytes: new Uint8Array(20).fill(0xff),
    acceptLegacyQi2: false,
    acceptEncryptedQi2: true,
  });
  const cEnc = new HidClient(tEnc, { consoleLog: false });
  await cEnc.open();
  const hEnc = await cEnc.handshake();
  const rEnc = await cEnc.setQi2(true, hEnc.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 2,
  });
  assert.equal(rEnc.protocol, "encrypted");
  assert.equal(rEnc.usedFallback, true);
  assert.equal(rEnc.status.enabled, true);
  assert.equal(tEnc.sentFrames.filter((f) => f.command === CMD.HELLO).length, 1);
  await cEnc.close();
});

test("WPB0525S rejects cleanly when device refuses 0xE6 and active fault blocks encrypted enable", async () => {
  const tFault = new MockHidTransport({ modelId: 16, faultType: 5 });
  const cFault = new HidClient(tFault, { consoleLog: false });
  await cFault.open();
  await assert.rejects(() => cFault.setQi2(true, ["encrypted"], { commandDelayMs: 0, readbackIntervalMs: 2 }), /active fault/);
  await cFault.close();

  const t0525 = new MockHidTransport({ modelId: 10, acceptLegacyQi2: false, acceptEncryptedQi2: false });
  const c0525 = new HidClient(t0525, { consoleLog: false });
  await c0525.open();
  await c0525.handshake();
  await assert.rejects(
    () => c0525.setQi2(true, resolveModelConfig(10).capabilities.qi2.protocols, { readbackIntervalMs: 2, commandDelayMs: 0 }),
    /rejected/,
  );
  assert.equal(t0525.sentFrames.filter((f) => f.command === CMD.HELLO).length, 1);
  assert.equal(t0525.sentFrames.filter((f) => f.command === CMD.SET_QI2_LEGACY).length, 0);
  await c0525.close();
});

test("0xFE echo handshake is handled gracefully without throwing", async () => {
  const transport = new MockHidTransport({ echoOnHello: true });
  const client = new HidClient(transport, { consoleLog: false });
  await client.open();
  const res = await client.handshake();
  assert.equal(res.isEcho, true);
  assert.equal(client.qi2Session, null);
  await client.close();
});

test("DevTools consoleLog emits structured TX/RX raw & decoded payloads", async () => {
  const captured = [];
  const origLog = console.log;
  console.log = (...args) => captured.push(args);
  try {
    const t = new MockHidTransport({ modelId: 10, helloPayloadLength: 27, serial: "DMPB0525S202600000012345" });
    const c = new HidClient(t, { consoleLog: true });
    await c.open();
    await c.handshake();
    await c.getBatteryInfo();
    await c.close();
  } finally {
    console.log = origLog;
  }
  const txLogs = captured.filter((a) => a[0] === "[HID TX]");
  const rxLogs = captured.filter((a) => a[0] === "[HID RX]");
  assert.ok(txLogs.length >= 2);
  assert.ok(rxLogs.length >= 2);
  const helloRx = rxLogs.find((a) => a[1].cmd === "0x10");
  assert.equal(helloRx[1].decoded.modelId, 10);
  assert.equal(helloRx[1].decoded.snLen, 24);
  const battRx = rxLogs.find((a) => a[1].cmd === "0x11");
  assert.equal(battRx[1].decoded.health, 97);
});


test("WPB0525S active polling + heartbeats without pausing preserves initial timestamp across direct enable & disable", async () => {
  let qi2Enabled = false;
  let firstHelloTs = null;
  let mismatchedHelloSeen = false;
  const sn24 = new Uint8Array(24);
  sn24.set(new TextEncoder().encode("TEST0525S00000009999"), 0);
  const handlers = new Set();

  const strictTransport = {
    kind: "demo",
    info: { productName: "XiaomiPowerBank", vendorId: 0x2717, productId: 0x5116 },
    async open() {},
    async close() {},
    onInputReport(fn) {
      handlers.add(fn);
      return () => handlers.delete(fn);
    },
    onDisconnect() {
      return () => {};
    },
    async send(frame) {
      const cmd = frame[1];
      const emit = (respCmd, payload) => {
        const resp = buildCommandFrame(respCmd, payload);
        queueMicrotask(() => {
          for (const fn of handlers) fn(resp);
        });
      };
      if (cmd === CMD.HELLO) {
        const rxTs = new DataView(frame.buffer, frame.byteOffset + 3, 4).getUint32(0, true);
        if (firstHelloTs === null) {
          firstHelloTs = rxTs;
        } else if (rxTs !== firstHelloTs) {
          mismatchedHelloSeen = true;
        }
        const p = new Uint8Array(27);
        p[0] = 10;
        p.set(sn24, 2);
        p[26] = 0;
        emit(0x10, p);
      } else if (cmd === CMD.GET_QI2_STATUS) {
        emit(0x17, new Uint8Array([0, qi2Enabled ? 1 : 0]));
      } else if (cmd === CMD.GET_BATTERY_INFO) {
        const p = new Uint8Array(18);
        p[0] = 0;
        p[1] = 1;
        p[2] = 12;
        p[4] = 99;
        p[11] = 0x12;
        p[12] = 88;
        p[13] = 26;
        p[14] = 0x10;
        p[15] = 0x1e;
        emit(0x11, p);
      } else if (cmd === CMD.GET_CELL_STATUS) {
        const p = new Uint8Array(11);
        emit(0x12, p);
      } else if (cmd === CMD.SET_QI2_ENCRYPTED) {
        if (mismatchedHelloSeen) {
          emit(0xf6, new Uint8Array([1]));
          return;
        }
        const sent = frame.slice(3, 3 + frame[2]);
        for (const target of [true, false]) {
          const expected = await buildEncryptedQi2Payload({
            snBytes: sn24,
            timestamp: firstHelloTs,
            health: 99,
            cycles: 12,
            enabled: target,
          });
          if (sent.length === expected.length && sent.every((b, i) => b === expected[i])) {
            qi2Enabled = target;
            emit(0xf6, new Uint8Array([0]));
            return;
          }
        }
        emit(0xf6, new Uint8Array([1]));
      }
    },
  };

  const client = new HidClient(strictTransport, { consoleLog: false });
  await client.open();
  const hello = await client.handshake();
  assert.equal(client.initialHelloTimestamp, firstHelloTs);

  await client.getBatteryInfo();
  await client.getCellStatus(2);
  await client.sendHeartbeat();

  const pPoll1 = client.getBatteryInfo();
  const pHb1 = client.sendHeartbeat();
  const resOn = await client.setQi2(true, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 1,
  });
  await Promise.all([pPoll1, pHb1]);
  assert.equal(resOn.status.enabled, true);
  assert.equal(mismatchedHelloSeen, false);
  assert.equal(client.initialHelloTimestamp, firstHelloTs);

  await client.getBatteryInfo();
  await client.sendHeartbeat();

  const pPoll2 = client.getBatteryInfo();
  const resOff = await client.setQi2(false, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 1,
  });
  await pPoll2;
  assert.equal(resOff.status.enabled, false);
  assert.equal(mismatchedHelloSeen, false);
  assert.equal(client.initialHelloTimestamp, firstHelloTs);

  await client.close();
});


test("Cross-page detachSessionWithoutClosing avoids duplicate listeners and preserves WPB0525S initialHelloTimestamp on recovery", async () => {
  let qi2Enabled = false;
  let firstHelloTs = null;
  let mismatchedHelloSeen = false;
  const sn24 = new Uint8Array(24);
  sn24.set(new TextEncoder().encode("TEST0525S00000008888"), 0);
  const rawHidDevice = { vendorId: 0x2717, productId: 0x5116, opened: true };
  const handlers = new Set();

  const makeTransport = () => ({
    kind: "webhid",
    device: rawHidDevice,
    info: { productName: "XiaomiPowerBank", vendorId: 0x2717, productId: 0x5116 },
    async open() { rawHidDevice.opened = true; },
    async close() { rawHidDevice.opened = false; },
    onInputReport(fn) {
      handlers.add(fn);
      return () => handlers.delete(fn);
    },
    onDisconnect() {
      return () => {};
    },
    async send(frame) {
      const cmd = frame[1];
      const emit = (respCmd, payload) => {
        const resp = buildCommandFrame(respCmd, payload);
        queueMicrotask(() => {
          for (const fn of handlers) fn(resp);
        });
      };
      if (cmd === CMD.HELLO) {
        const rxTs = new DataView(frame.buffer, frame.byteOffset + 3, 4).getUint32(0, true);
        if (firstHelloTs === null) firstHelloTs = rxTs;
        else if (rxTs !== firstHelloTs) mismatchedHelloSeen = true;
        const p = new Uint8Array(27);
        p[0] = 10;
        p.set(sn24, 2);
        p[26] = 0;
        emit(0x10, p);
      } else if (cmd === CMD.GET_QI2_STATUS) {
        emit(0x17, new Uint8Array([0, qi2Enabled ? 1 : 0]));
      } else if (cmd === CMD.GET_BATTERY_INFO) {
        const p = new Uint8Array(18);
        p[0] = 0;
        p[1] = 1;
        p[2] = 9;
        p[4] = 98;
        p[11] = 0x12;
        p[12] = 80;
        emit(0x11, p);
      } else if (cmd === CMD.SET_QI2_ENCRYPTED) {
        if (mismatchedHelloSeen) {
          emit(0xf6, new Uint8Array([1]));
          return;
        }
        const sent = frame.slice(3, 3 + frame[2]);
        for (const target of [true, false]) {
          const expected = await buildEncryptedQi2Payload({
            snBytes: sn24,
            timestamp: firstHelloTs,
            health: 98,
            cycles: 9,
            enabled: target,
          });
          if (sent.length === expected.length && sent.every((b, i) => b === expected[i])) {
            qi2Enabled = target;
            emit(0xf6, new Uint8Array([0]));
            return;
          }
        }
        emit(0xf6, new Uint8Array([1]));
      }
    },
  });

  const page1Client = new HidClient(makeTransport(), { consoleLog: false });
  await page1Client.open();
  await page1Client.handshake();
  assert.equal(handlers.size, 1);

  page1Client.detachSessionWithoutClosing();
  assert.equal(handlers.size, 0);
  assert.equal(rawHidDevice.opened, true);

  const page2Client = new HidClient(makeTransport(), { consoleLog: false });
  await page2Client.open();
  const h2 = await page2Client.handshake();
  assert.equal(handlers.size, 1);
  assert.equal(mismatchedHelloSeen, false);
  assert.equal(page2Client.initialHelloTimestamp, firstHelloTs);

  const onRes = await page2Client.setQi2(true, h2.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 1,
  });
  assert.equal(onRes.status.enabled, true);

  await page2Client.close();
  assert.equal(handlers.size, 0);
});

test("Opening second HidClient on same HIDDevice auto-detaches prior client and preserves WPB0525S timestamp even without explicit handshake", async () => {
  let qi2Enabled = false;
  let firstHelloTs = null;
  let mismatchedHelloSeen = false;
  const sn24 = new Uint8Array(24);
  sn24.set(new TextEncoder().encode("TEST0525S00000009999"), 0);
  const rawHidDevice = { vendorId: 0x2717, productId: 0x5116, opened: true };
  const handlers = new Set();

  const makeTransport = () => ({
    kind: "webhid",
    device: rawHidDevice,
    info: { productName: "XiaomiPowerBank", vendorId: 0x2717, productId: 0x5116 },
    async open() { rawHidDevice.opened = true; },
    async close() { rawHidDevice.opened = false; },
    onInputReport(fn) {
      handlers.add(fn);
      return () => handlers.delete(fn);
    },
    onDisconnect() {
      return () => {};
    },
    async send(frame) {
      const cmd = frame[1];
      const emit = (respCmd, payload) => {
        const resp = buildCommandFrame(respCmd, payload);
        queueMicrotask(() => {
          for (const fn of handlers) fn(resp);
        });
      };
      if (cmd === CMD.HELLO) {
        const rxTs = new DataView(frame.buffer, frame.byteOffset + 3, 4).getUint32(0, true);
        if (firstHelloTs === null) firstHelloTs = rxTs;
        else if (rxTs !== firstHelloTs) mismatchedHelloSeen = true;
        const p = new Uint8Array(27);
        p[0] = 10;
        p.set(sn24, 2);
        p[26] = 0;
        emit(0x10, p);
      } else if (cmd === CMD.GET_QI2_STATUS) {
        emit(0x17, new Uint8Array([0, qi2Enabled ? 1 : 0]));
      } else if (cmd === CMD.GET_BATTERY_INFO) {
        const p = new Uint8Array(18);
        p[0] = 0;
        p[1] = 1;
        p[2] = 12;
        p[4] = 99;
        p[6] = 0x00;
        p[11] = 0x12;
        p[12] = 85;
        p[14] = 0x14;
        p[15] = 0x1e;
        p[16] = 0x5c;
        p[17] = 0xfe;
        emit(0x11, p);
      } else if (cmd === CMD.SET_QI2_ENCRYPTED) {
        if (mismatchedHelloSeen) {
          emit(0xf6, new Uint8Array([1]));
          return;
        }
        const sent = frame.slice(3, 3 + frame[2]);
        for (const target of [true, false]) {
          const expected = await buildEncryptedQi2Payload({
            snBytes: sn24,
            timestamp: firstHelloTs,
            health: 99,
            cycles: 12,
            enabled: target,
          });
          if (sent.length === expected.length && sent.every((b, i) => b === expected[i])) {
            qi2Enabled = target;
            emit(0xf6, new Uint8Array([0]));
            return;
          }
        }
        emit(0xf6, new Uint8Array([1]));
      }
    },
  });

  const clientA = new HidClient(makeTransport(), { consoleLog: false });
  await clientA.open();
  await clientA.handshake();
  assert.equal(handlers.size, 1);

  const clientB = new HidClient(makeTransport(), { consoleLog: false });
  await clientB.open();
  assert.equal(clientA.opened, false);
  assert.equal(handlers.size, 1);

  const resOn = await clientB.setQi2(true, ["encrypted"], {
    commandDelayMs: 0,
    readbackIntervalMs: 1,
  });
  assert.equal(resOn.status.enabled, true);
  assert.equal(mismatchedHelloSeen, false);
  assert.equal(clientB.initialHelloTimestamp, firstHelloTs);
  assert.equal(clientB.lastBatteryInfo?.current, -420);
  assert.equal(clientB.lastBatteryInfo?.chargeState, 0);

  await clientB.close();
  assert.equal(handlers.size, 0);
});
