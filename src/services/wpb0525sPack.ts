import { getModelCapabilities } from "../config/models.js";
import type { HidClient } from "../hid/HidClient.js";
import type { Qi2ProtocolId, Qi2Status } from "../types/domain.js";

export const MAIN_WPB0525S_PROTOCOL_VERSION = "0525s-proto-2026.12.12-v44";

export interface Wpb0525sAlgorithmSpec {
  id: string;
  group: string;
  name: string;
  description: string;
  enabled: boolean;
}

export interface Wpb0525sNoticeSpec {
  title: string;
  description: string;
  buttonText: string;
}

export interface Wpb0525sAlgorithmGroupResult {
  algorithmId: string;
  group: string;
  name: string;
  ok: boolean;
  skipped: boolean;
  writeStatus?: number;
  settled: boolean;
  attempts: number;
  durationMs: number;
  detail: string;
  status?: Qi2Status | null;
  params?: Record<string, unknown>;
}

export interface Wpb0525sExecutionSummary {
  testSiteVersion: string;
  protocolVersion: string;
  targetEnabled: boolean;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  totalGroups: number;
  passedCount: number;
  failedCount: number;
  winningAlgorithmId: string | null;
  overallOk: boolean;
  results: Wpb0525sAlgorithmGroupResult[];
}

export interface Wpb0525sTestPack {
  testSiteVersion: string;
  protocolVersion: string;
  testSitePath: string;
  targetModels: string[];
  targetModelIds: number[];
  notice: Wpb0525sNoticeSpec;
  algorithms: Wpb0525sAlgorithmSpec[];
  formatDebugEntry?: (entry: Record<string, unknown>) => Record<string, unknown>;
  formatGroupResult?: (input: Record<string, unknown>) => Wpb0525sAlgorithmGroupResult;
  formatSummary?: (input: {
    targetEnabled: boolean;
    startedAt: string;
    finishedAt: string;
    durationMs: number;
    results: Wpb0525sAlgorithmGroupResult[];
  }) => Wpb0525sExecutionSummary;
  formatTelemetryPayload?: (
    base: Record<string, unknown>,
    summary: Wpb0525sExecutionSummary,
  ) => Record<string, unknown>;
  formatApiOutput?: (endpoint: string, payload: Record<string, unknown>) => Record<string, unknown>;
}

export const FALLBACK_WPB0525S_TEST_PACK: Wpb0525sTestPack = {
  testSiteVersion: "v44-0525s-test.1",
  protocolVersion: MAIN_WPB0525S_PROTOCOL_VERSION,
  testSitePath: "/0525s-test",
  targetModels: ["WPB0525S"],
  targetModelIds: [10],
  notice: {
    title: "测试站存在新版 WPB0525S 协议",
    description: "测试站提供新版协议验证页。",
    buttonText: "打开测试页",
  },
  algorithms: [
    {
      id: "encrypted-session",
      group: "encrypted",
      name: "标准加密协议",
      description: "标准 MPP 25W 加密配置与状态校验",
      enabled: true,
    },
  ],
};

declare global {
  interface Window {
    __WPB0525S_TEST_PACK__?: Partial<Wpb0525sTestPack>;
  }
}

function getGlobalPack(): Partial<Wpb0525sTestPack> | null {
  const g = globalThis as unknown as { __WPB0525S_TEST_PACK__?: Partial<Wpb0525sTestPack> };
  return g.__WPB0525S_TEST_PACK__ && typeof g.__WPB0525S_TEST_PACK__ === "object"
    ? g.__WPB0525S_TEST_PACK__
    : null;
}

function normalizePack(raw: Partial<Wpb0525sTestPack> | null): Wpb0525sTestPack {
  if (!raw) return FALLBACK_WPB0525S_TEST_PACK;
  return {
    ...FALLBACK_WPB0525S_TEST_PACK,
    ...raw,
    testSiteVersion: String(raw.testSiteVersion || FALLBACK_WPB0525S_TEST_PACK.testSiteVersion),
    protocolVersion: String(raw.protocolVersion || FALLBACK_WPB0525S_TEST_PACK.protocolVersion),
    testSitePath: String(raw.testSitePath || FALLBACK_WPB0525S_TEST_PACK.testSitePath),
    targetModels: Array.isArray(raw.targetModels) && raw.targetModels.length
      ? raw.targetModels
      : FALLBACK_WPB0525S_TEST_PACK.targetModels,
    targetModelIds: Array.isArray(raw.targetModelIds) && raw.targetModelIds.length
      ? raw.targetModelIds
      : FALLBACK_WPB0525S_TEST_PACK.targetModelIds,
    notice: {
      ...FALLBACK_WPB0525S_TEST_PACK.notice,
      ...(raw.notice || {}),
    },
    algorithms: Array.isArray(raw.algorithms) && raw.algorithms.length
      ? raw.algorithms
      : FALLBACK_WPB0525S_TEST_PACK.algorithms,
  };
}

export function getLoadedWpb0525sTestPack(): Wpb0525sTestPack {
  return normalizePack(getGlobalPack());
}

export async function loadWpb0525sTestPack(packUrl = "/0525s-test-pack.js"): Promise<Wpb0525sTestPack> {
  const existing = getGlobalPack();
  if (existing) return normalizePack(existing);
  if (typeof document === "undefined") return FALLBACK_WPB0525S_TEST_PACK;

  const pendingScript = document.querySelector<HTMLScriptElement>('script[data-wpb0525s-pack="1"]');
  if (pendingScript) {
    return new Promise((resolve) => {
      const done = () => resolve(getLoadedWpb0525sTestPack());
      pendingScript.addEventListener("load", done, { once: true });
      pendingScript.addEventListener("error", done, { once: true });
      setTimeout(done, 1500);
    });
  }

  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = packUrl;
    script.async = true;
    script.dataset.wpb0525sPack = "1";
    script.onload = () => resolve(getLoadedWpb0525sTestPack());
    script.onerror = () => resolve(FALLBACK_WPB0525S_TEST_PACK);
    document.head.appendChild(script);
  });
}

export function isWpb0525sDevice(
  modelCode: string | null | undefined,
  modelId: number | null | undefined,
  pack: Wpb0525sTestPack = FALLBACK_WPB0525S_TEST_PACK,
): boolean {
  if (modelCode && pack.targetModels.includes(modelCode)) return true;
  if (typeof modelId === "number" && pack.targetModelIds.includes(modelId)) return true;
  return false;
}

export function evaluateWpb0525sProtocolParity(pack: Wpb0525sTestPack = getLoadedWpb0525sTestPack()) {
  const matched = pack.protocolVersion === MAIN_WPB0525S_PROTOCOL_VERSION;
  return {
    matched,
    shouldShowTestSitePrompt: !matched,
    mainProtocolVersion: MAIN_WPB0525S_PROTOCOL_VERSION,
    testProtocolVersion: pack.protocolVersion,
    testSiteVersion: pack.testSiteVersion,
    testSitePath: pack.testSitePath,
    notice: pack.notice,
  };
}

export async function runWpb0525sSingleWrite(
  client: HidClient,
  targetEnabled: boolean,
  pack: Wpb0525sTestPack = getLoadedWpb0525sTestPack(),
): Promise<Wpb0525sExecutionSummary> {
  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const spec = pack.algorithms[0] || FALLBACK_WPB0525S_TEST_PACK.algorithms[0];
  let item: Wpb0525sAlgorithmGroupResult;

  try {
    const modelProtocols = getModelCapabilities(client.qi2Session?.modelId).qi2.protocols;
    const chain: Qi2ProtocolId[] = modelProtocols.length ? modelProtocols : ["encrypted", "legacy"];
    const res = await client.setQi2(targetEnabled, chain, { forceWrite: false });
    const durationMs = Date.now() - startedMs;
    item = {
      algorithmId: res.protocol === "legacy" ? "legacy" : spec.id,
      group: res.protocol,
      name: spec.name,
      ok: true,
      skipped: res.skipped,
      writeStatus: res.writeStatus ?? 0,
      settled: true,
      attempts: res.attempts,
      durationMs,
      detail: res.skipped ? "already-in-target-state" : "ok",
      status: res.status,
      params: {
        helloChgState: client.qi2Session?.chargeState ?? null,
        health: res.diagnostics?.health ?? null,
        cycles: res.diagnostics?.cycles ?? null,
      },
    };
  } catch (err) {
    const durationMs = Date.now() - startedMs;
    const message = err instanceof Error ? err.message : String(err);
    item = {
      algorithmId: spec.id,
      group: spec.group,
      name: spec.name,
      ok: false,
      skipped: false,
      settled: false,
      attempts: 0,
      durationMs,
      detail: message,
      status: null,
      params: {
        helloChgState: client.qi2Session?.chargeState ?? null,
      },
    };
  }

  const finishedMs = Date.now();
  const finishedAt = new Date(finishedMs).toISOString();
  const durationMs = finishedMs - startedMs;

  if (typeof pack.formatSummary === "function") {
    return pack.formatSummary({
      targetEnabled,
      startedAt,
      finishedAt,
      durationMs,
      results: [item],
    });
  }

  return {
    testSiteVersion: pack.testSiteVersion,
    protocolVersion: pack.protocolVersion,
    targetEnabled,
    startedAt,
    finishedAt,
    durationMs,
    totalGroups: 1,
    passedCount: item.ok ? 1 : 0,
    failedCount: item.ok ? 0 : 1,
    winningAlgorithmId: item.ok ? item.algorithmId : null,
    overallOk: item.ok,
    results: [item],
  };
}
