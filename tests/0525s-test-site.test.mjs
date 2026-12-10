import { webcrypto } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto;

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import worker from "../worker/index.js";
import { WORKER_MAIN_0525S_PROTOCOL_VERSION } from "../worker/api.js";
import { HidClient } from "../src/hid/HidClient.js";
import { MockHidTransport } from "../src/hid/MockHidTransport.js";
import { CMD } from "../src/protocol/constants.js";
import { resolveModelConfig } from "../src/config/models.js";
import { buildDualPollProtocols } from "../src/components/SupportQi2Page.js";
import {
  evaluateWpb0525sProtocolParity,
  MAIN_WPB0525S_PROTOCOL_VERSION,
  runWpb0525sSingleWrite,
} from "../src/services/wpb0525sPack.js";

const PACK_PATH = path.resolve("public/0525s-test-pack.js");
const PACK_SOURCE = fs.readFileSync(PACK_PATH, "utf8");

function loadPackInSandbox() {
  const ctx = { globalThis: {} };
  ctx.window = ctx.globalThis;
  vm.runInNewContext(PACK_SOURCE, ctx);
  return ctx.globalThis.__WPB0525S_TEST_PACK__;
}

function createMockR2(files) {
  return {
    async get(key) {
      if (!(key in files)) return null;
      const value = files[key];
      return {
        body: value,
        etag: `etag-${key}`,
        async text() {
          return value;
        },
      };
    },
  };
}

const SAMPLE_BUILT_HTML = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" /><title>小米移动电源详情</title><link rel="stylesheet" crossorigin href="/eco--usb-device-web/static/assets/index-abc123.css"><script defer src="/0525s-test-pack.js" data-wpb0525s-pack="1"></script><script type="module" crossorigin src="/eco--usb-device-web/static/assets/index-abc123.js"></script></head><body><div id="root"></div></body></html>`;

test("Slimmed 0525s-test-pack.js aligns with v43 main protocol version without internal timestamp jargon", () => {
  const pack = loadPackInSandbox();
  assert.ok(pack);
  assert.equal(pack.protocolVersion, WORKER_MAIN_0525S_PROTOCOL_VERSION);
  assert.equal(pack.protocolVersion, MAIN_WPB0525S_PROTOCOL_VERSION);
  assert.equal(pack.testSitePath, "/0525s-test");
  assert.equal(pack.algorithms.length, 1);
  assert.equal(pack.algorithms[0].id, "encrypted-session");

  const parity = evaluateWpb0525sProtocolParity(pack);
  assert.equal(parity.matched, true);
  assert.equal(parity.shouldShowTestSitePrompt, false);
});

test("SupportQi2Page buildDualPollProtocols always polls both encrypted and plaintext across models", () => {
  const baseHello = {
    isEcho: false,
    timestamp: 1796930513,
    snBytes: new Uint8Array(20),
    serialNumber: "TEST12345678",
    chargeState: 0,
  };

  assert.deepEqual(
    buildDualPollProtocols({ ...baseHello, modelId: 10, modelConfig: resolveModelConfig(10) }),
    ["encrypted", "legacy"],
  );
  assert.deepEqual(
    buildDualPollProtocols({ ...baseHello, modelId: 16, modelConfig: resolveModelConfig(16) }),
    ["encrypted", "legacy"],
  );
  assert.deepEqual(
    buildDualPollProtocols({ ...baseHello, modelId: 9, modelConfig: resolveModelConfig(9) }),
    ["legacy", "encrypted"],
  );
  assert.deepEqual(
    buildDualPollProtocols({ ...baseHello, modelId: 19, modelConfig: resolveModelConfig(19) }),
    ["legacy", "encrypted"],
  );
  assert.deepEqual(
    buildDualPollProtocols({ ...baseHello, modelId: 27, modelConfig: resolveModelConfig(27) }),
    ["encrypted", "legacy"],
  );
  assert.deepEqual(
    buildDualPollProtocols({ ...baseHello, isEcho: true, modelId: null, modelConfig: null }),
    ["legacy"],
  );
});

test("UI components and i18n locales use Web HID Pause-Charge Mode and zero forbidden phrases", () => {
  const checkFiles = [
    "src/i18n/locales/zh-CN.ts",
    "src/i18n/locales/en.ts",
    "src/components/DevicePanel.tsx",
    "src/components/Qi2Card.tsx",
    "src/components/SupportQi2Page.tsx",
    "src/components/Wpb0525sTestPage.tsx",
    "public/0525s-test-pack.js",
  ];
  const forbidden = [
    "锁定握手时间戳",
    "单次握手固定时间戳",
    "0xE6 加密写入",
    "0x07 回读校验",
    "严格锁定首次握手时间戳",
    "session timestamp locked",
    "不充电模式",
  ];
  for (const rel of checkFiles) {
    const text = fs.readFileSync(path.resolve(rel), "utf8");
    for (const phrase of forbidden) {
      assert.equal(text.includes(phrase), false, `${rel} should not contain "${phrase}"`);
    }
  }
  const zhText = fs.readFileSync(path.resolve("src/i18n/locales/zh-CN.ts"), "utf8");
  const enText = fs.readFileSync(path.resolve("src/i18n/locales/en.ts"), "utf8");
  assert.ok(zhText.includes("Web HID暂停充电模式"));
  assert.ok(enText.includes("Web HID Pause-Charge Mode"));
});

test("runWpb0525sSingleWrite executes one 0xE6 write reusing initial handshake with zero extra Hellos", async () => {
  const pack = loadPackInSandbox();
  const sn24 = new Uint8Array(24);
  sn24.set(new TextEncoder().encode("TEST0525S00000001234"), 0);
  const transport = new MockHidTransport({
    modelId: 10,
    snBytes: sn24,
    chargeState: 0,
    health: 100,
    cycleCount: 5,
    acceptEncryptedQi2: true,
    acceptLegacyQi2: false,
  });

  const client = new HidClient(transport, { consoleLog: false });
  await client.open();
  await client.handshake();
  const summary = await runWpb0525sSingleWrite(client, true, pack);

  assert.equal(summary.overallOk, true);
  assert.equal(summary.totalGroups, 1);
  assert.equal(summary.winningAlgorithmId, "encrypted-session");
  assert.equal(summary.results[0].params.helloChgState, 0);
  assert.equal(transport.sentFrames.filter((f) => f.command === CMD.HELLO).length, 1);
  assert.equal(transport.sentFrames.filter((f) => f.command === CMD.SET_QI2_ENCRYPTED).length, 1);
  await client.close();
});

test("Worker injects asset prefetch tags on CN consent page and serves /0525s-test with strict CSP", async () => {
  const mockR2 = createMockR2({
    "eco--usb-device-web/static/index.html": SAMPLE_BUILT_HTML,
    "eco--usb-device-web/static/0525s-test-pack.js": PACK_SOURCE,
  });

  const cnReq = new Request("https://example.com/");
  cnReq.cf = { country: "CN" };
  const consentRes = await worker.fetch(cnReq, { XIAOMI_MIRROR: mockR2 });
  assert.equal(consentRes.status, 200);
  const consentHtml = await consentRes.text();
  assert.ok(consentHtml.includes('<link rel="prefetch" href="/eco--usb-device-web/static/assets/index-abc123.js" as="script" />'));
  assert.ok(consentHtml.includes('<link rel="prefetch" href="/eco--usb-device-web/static/assets/index-abc123.css" as="style" />'));

  const env = { XIAOMI_MIRROR: mockR2, MIRROR_DEV_MODE: "1" };
  const pageRes = await worker.fetch(new Request("https://example.com/0525s-test"), env);
  assert.equal(pageRes.status, 200);
  const csp = pageRes.headers.get("content-security-policy") || "";
  assert.ok(csp.includes("connect-src 'self';"));
  assert.ok(!csp.includes("127.0.0.1:38525"));

  const packRes = await worker.fetch(new Request("https://example.com/0525s-test-pack.js"), env);
  assert.equal(packRes.status, 200);
  assert.equal(packRes.headers.get("cache-control"), "no-cache, must-revalidate");

  const metaRes = await worker.fetch(new Request("https://example.com/api/0525s-test/meta"), env);
  assert.equal(metaRes.status, 200);
  const metaJson = await metaRes.json();
  assert.equal(metaJson.ok, true);
  assert.equal(metaJson.mainProtocolVersion, WORKER_MAIN_0525S_PROTOCOL_VERSION);
});
