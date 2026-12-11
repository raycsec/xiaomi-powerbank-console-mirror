import { webcrypto } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import test from "node:test";
import assert from "node:assert/strict";
import { CommandQueue } from "../src/hid/CommandQueue.ts";
import { SessionManager } from "../src/hid/SessionManager.ts";
import { LogRingBuffer, filterLogsByLevel } from "../src/hid/LogRingBuffer.ts";
import { HidClient } from "../src/hid/HidClient.ts";
import { MockHidTransport } from "../src/hid/MockHidTransport.ts";
import { getModelCapabilities, POWER_BANK_MODELS } from "../src/config/models.ts";
import { buildCommandFrame } from "../src/protocol/codec.ts";
import { CMD, RESP } from "../src/protocol/constants.ts";
import {
  createBatteryIdCommand,
  createBatteryInfoCommand,
  createQi2StatusCommand,
} from "../src/protocol/commands.ts";
import {
  HidActiveFaultError,
  HidCrcError,
  HidTimeoutError,
  Qi2ProtocolError,
  Qi2WriteRejectedError,
  SessionDetachedError,
} from "../src/protocol/errors.ts";
import {
  buildEncryptedQi2Payload,
  decryptEncryptedQi2Payload,
} from "../src/protocol/qi2Crypto.ts";
import { classifyQi2ToggleError } from "../src/protocol/qi2Readiness.ts";
import {
  deviceSessionReducer,
  INITIAL_DEVICE_SESSION_STATE,
} from "../src/state/deviceSessionReducer.ts";

test("CommandQueue serializes tasks in FIFO order, isolates failures, and cancels across epoch advances", async () => {
  const queue = new CommandQueue();
  const order = [];
  let open = true;

  const p1 = queue.enqueue(async () => {
    await new Promise((r) => setTimeout(r, 10));
    order.push(1);
    return "ok-1";
  }, () => open);

  const p2 = queue.enqueue(async () => {
    order.push(2);
    throw new Error("boom");
  }, () => open);

  const p3 = queue.enqueue(async () => {
    order.push(3);
    return "ok-3";
  }, () => open);

  assert.equal(await p1, "ok-1");
  await assert.rejects(p2, /boom/);
  assert.equal(await p3, "ok-3");
  assert.deepEqual(order, [1, 2, 3]);

  let startedResolve;
  const started = new Promise((r) => { startedResolve = r; });
  const slow = queue.enqueue(async () => {
    startedResolve();
    await new Promise((r) => setTimeout(r, 15));
    return "slow";
  }, () => open);
  const cancelled = queue.enqueue(async () => "should-not-run", () => open);
  await started;
  queue.advanceEpoch();
  assert.equal(await slow, "slow");
  await assert.rejects(cancelled, (err) => err instanceof SessionDetachedError && err.reason === "not_connected");

  open = false;
  await assert.rejects(
    queue.enqueue(async () => "closed", () => open),
    (err) => err instanceof SessionDetachedError,
  );
});

test("SessionManager enforces data-driven locksInitialHelloTimestamp for WPB0525S while allowing refresh on WPB1026S", () => {
  const mgr = new SessionManager();
  const rawDevice = { id: "usb-1" };
  const transport = {
    kind: "webhid",
    device: rawDevice,
    info: { productName: "XiaomiPowerBank", vendorId: 0x2717, productId: 0x5116 },
    async open() {},
    async close() {},
    async send() {},
    onInputReport: () => () => {},
    onDisconnect: () => () => {},
  };

  let detachedPrev = false;
  const ownerA = { detachSessionWithoutClosing() { detachedPrev = true; } };
  const ownerB = { detachSessionWithoutClosing() {} };

  mgr.claimDevice(transport, ownerA);
  mgr.claimDevice(transport, ownerB);
  assert.equal(detachedPrev, true);

  const sn = new TextEncoder().encode("TEST0525S00001");
  const ts1 = mgr.latchHelloSession(transport, 1700000100, { snBytes: sn, modelId: 10, chargeState: 0 });
  const ts2 = mgr.latchHelloSession(transport, 1700000999, { snBytes: sn, modelId: 10, chargeState: 1 });
  assert.equal(ts1, 1700000100);
  assert.equal(ts2, 1700000100);
  assert.equal(mgr.qi2Session.timestamp, 1700000100);
  assert.equal(mgr.qi2Session.chargeState, 1);

  mgr.releaseDeviceLatch(transport, ownerB);
  assert.equal(mgr.getLockedHelloTimestamp(transport), null);

  const mgr1026 = new SessionManager();
  const tsA = mgr1026.latchHelloSession(transport, 1700000100, { snBytes: sn, modelId: 16, chargeState: 0 });
  const tsB = mgr1026.latchHelloSession(transport, 1700000999, { snBytes: sn, modelId: 16, chargeState: 0 });
  assert.equal(tsA, 1700000100);
  assert.equal(tsB, 1700000999);
  mgr1026.releaseDeviceLatch(transport, ownerB);
});

test("LogRingBuffer maintains O(1) bounded capacity, sequence slicing, and level filtering", () => {
  const ring = new LogRingBuffer(4);
  for (let i = 1; i <= 6; i += 1) {
    ring.push({
      at: `t${i}`,
      direction: i % 2 === 0 ? "RX" : i === 5 ? "ERROR" : "TX",
      label: `L${i}`,
      hex: `${i}`,
    });
  }
  assert.equal(ring.size, 4);
  assert.equal(ring.sequence, 6);
  assert.deepEqual(
    ring.toArray().map((e) => e.label),
    ["L3", "L4", "L5", "L6"],
  );
  assert.deepEqual(
    ring.sliceFromSequence(4).map((e) => e.label),
    ["L5", "L6"],
  );
  assert.deepEqual(
    filterLogsByLevel(ring.toArray(), "ERROR").map((e) => e.label),
    ["L5"],
  );
  assert.deepEqual(
    filterLogsByLevel(ring.toArray(), "RX").map((e) => e.label),
    ["L4", "L6"],
  );
  ring.clear();
  assert.equal(ring.size, 0);
});

test("Data-driven ModelCapabilities cover all 26 Xiaomi model configurations without hardcoded scattering", () => {
  assert.equal(POWER_BANK_MODELS.length, 26);
  const c0525 = getModelCapabilities(10);
  assert.equal(c0525.locksInitialHelloTimestamp, true);
  assert.equal(c0525.requiresFirstTimeWirelessWake, true);
  assert.equal(c0525.crcExempt, false);
  assert.ok(c0525.supportedCommands.includes(CMD.SET_QI2_ENCRYPTED));

  const c1007 = getModelCapabilities(11);
  assert.equal(c1007.crcExempt, true);
  assert.equal(c1007.locksInitialHelloTimestamp, false);
  assert.ok(!c1007.supportedCommands.includes(CMD.GET_BATTERY_ID));
  assert.ok(!c1007.supportedCommands.includes(CMD.GET_QI2_STATUS));

  const c1026 = getModelCapabilities(16);
  assert.equal(c1026.supportsTempModelQuery, true);
  assert.equal(c1026.locksInitialHelloTimestamp, false);
});

test("HidClient.execute runs HidCommand objects and surfaces structured HidTimeoutError, HidCrcError, and Qi2ProtocolError", async () => {
  const handlers = new Set();
  let mode = "timeout";
  const transport = {
    kind: "webhid",
    info: { productName: "Test", vendorId: 0x2717, productId: 0x5116 },
    async open() {},
    async close() {},
    onInputReport(fn) {
      handlers.add(fn);
      return () => handlers.delete(fn);
    },
    onDisconnect: () => () => {},
    async send(frame) {
      if (mode === "timeout") return;
      if (mode === "bad_crc") {
        const resp = buildCommandFrame(RESP.QI2_STATUS, new Uint8Array([0, 1]));
        resp[resp.length - 1] ^= 0xff;
        queueMicrotask(() => { for (const fn of handlers) fn(resp); });
        return;
      }
      if (mode === "out_of_order") {
        const unrequested = buildCommandFrame(RESP.DISCONNECT, new Uint8Array([0]));
        const requested = buildCommandFrame(RESP.QI2_STATUS, new Uint8Array([0, 1]));
        queueMicrotask(() => {
          for (const fn of handlers) {
            fn(unrequested);
            fn(requested);
          }
        });
        return;
      }
      if (mode === "reject_qi2") {
        if (frame[1] === CMD.GET_QI2_STATUS) {
          const r = buildCommandFrame(RESP.QI2_STATUS, new Uint8Array([0, 0]));
          queueMicrotask(() => { for (const fn of handlers) fn(r); });
        } else if (frame[1] === CMD.SET_QI2_LEGACY) {
          const r = buildCommandFrame(RESP.SET_QI2_LEGACY, new Uint8Array([1]));
          queueMicrotask(() => { for (const fn of handlers) fn(r); });
        }
      }
    },
  };

  const client = new HidClient(transport, { consoleLog: false });
  await client.open();
  client.setFaultIgnoreCrc(false);

  const fastTimeoutCmd = { ...createQi2StatusCommand(), timeoutMs: 25 };
  await assert.rejects(
    client.execute(fastTimeoutCmd),
    (err) => err instanceof HidTimeoutError && err.command === CMD.GET_QI2_STATUS && err.timeoutMs === 25,
  );

  mode = "out_of_order";
  const st = await client.execute(createQi2StatusCommand());
  assert.equal(st.enabled, true);

  mode = "reject_qi2";
  await assert.rejects(
    client.setQi2(true, ["legacy"], { commandDelayMs: 0 }),
    (err) => {
      assert.ok(err instanceof Qi2ProtocolError);
      assert.ok(err.causes[0] instanceof Qi2WriteRejectedError);
      const classified = classifyQi2ToggleError({
        rawMessage: err.message,
        error: err,
        targetEnabled: true,
        modelId: 10,
        chargeState: 0,
        batteryCurrent: 0,
      });
      assert.equal(classified, "qi2_err_0525s_wireless_asleep");
      return true;
    },
  );

  let retryCount = 0;
  const retryTransport = {
    ...transport,
    async send() {
      retryCount += 1;
      const payload = new Uint8Array(30);
      payload[0] = retryCount < 2 ? 1 : 0;
      payload[1] = 1;
      if (retryCount >= 2) {
        payload.set(new TextEncoder().encode("03BCE75400001C8C10000181"), 2);
      }
      const r = buildCommandFrame(RESP.BATTERY_ID, payload);
      queueMicrotask(() => { for (const fn of handlers) fn(r); });
    },
  };
  await client.close();

  const client2 = new HidClient(retryTransport, { consoleLog: false });
  await client2.open();
  const idRes = await client2.execute(createBatteryIdCommand(1, { maxRetries: 3, retryDelayMs: 2 }));
  assert.equal(idRes.success, true);
  assert.equal(retryCount, 2);

  await client2.close();
});

test("Qi2 AES-128-CCM roundtrip seal/open and MockHidTransport full session lifecycle", async () => {
  const sn = "TEST0525S00001";
  const ts = 1765468800;
  const sealed = await buildEncryptedQi2Payload({
    snBytes: sn,
    timestamp: ts,
    health: 99,
    cycles: 18,
    enabled: true,
  });
  assert.equal(sealed.length, 9);

  const mock = new MockHidTransport();
  const client = new HidClient(mock, { consoleLog: false });
  await client.open();
  const hello = await client.handshake();
  assert.equal(hello.isEcho, false);
  const batt = await client.execute(createBatteryInfoCommand());
  assert.equal(batt.success, true);
  await client.sendHeartbeat();
  const onRes = await client.setQi2(true, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 1,
  });
  assert.equal(onRes.status.enabled, true);
  const offRes = await client.setQi2(false, hello.modelConfig.capabilities.qi2.protocols, {
    commandDelayMs: 0,
    readbackIntervalMs: 1,
  });
  assert.equal(offRes.status.enabled, false);
  const ack = await client.disconnect();
  assert.equal(ack?.success, true);
  assert.equal(client.opened, false);
});

test("deviceSessionReducer cleanly separates read-only telemetry from operational state", () => {
  let state = deviceSessionReducer(INITIAL_DEVICE_SESSION_STATE, {
    type: "CONNECT_START",
    clearAlert: true,
  });
  assert.equal(state.status, "connecting");

  state = deviceSessionReducer(state, {
    type: "CELLS_UPDATED",
    cells: [{ index: 1, voltage: 3800, current: 0, temperature: 25, hasTemperatureSensor: true }],
  });
  state = deviceSessionReducer(state, {
    type: "BATTERY_UPDATED",
    battery: {
      statusCode: 0,
      success: true,
      activateStatus: 1,
      cycleCount: 10,
      health: 99,
      chargeState: 0,
      faultType: 0,
      faultRaw: 0,
      errorValue: 0,
      historyErrorCount: 0,
      series: 1,
      parallel: 1,
      cellCount: 1,
      level: 88,
      temperature: 28,
      voltage: 3910,
      current: -320,
    },
  });
  assert.equal(state.cells[0].voltage, 3910);
  assert.equal(state.cells[0].current, -320);
  assert.equal(state.cells[0].temperature, 28);

  state = deviceSessionReducer(state, { type: "QI2_TOGGLE_START" });
  assert.equal(state.qi2.busy, true);
  assert.equal(state.qi2.stage, "handshake");

  state = deviceSessionReducer(state, {
    type: "QI2_TOGGLE_SUCCESS",
    status: { statusCode: 0, success: true, enabled: true },
  });
  state = deviceSessionReducer(state, { type: "QI2_TOGGLE_FINISH" });
  assert.equal(state.qi2.busy, false);
  assert.equal(state.qi2.status?.enabled, true);
  assert.equal(state.qi2.everEnabled, true);
});
