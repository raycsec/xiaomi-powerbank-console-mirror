(function () {
  "use strict";

  var pack = {
    testSiteVersion: "v44-0525s-test.1",
    protocolVersion: "0525s-proto-2026.12.12-v44",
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
    formatDebugEntry: function (entry) {
      return {
        at: String(entry.at || new Date().toISOString()),
        direction: String(entry.direction || "INFO"),
        label: String(entry.label || ""),
        hex: String(entry.hex || ""),
        meta: entry.meta || null,
      };
    },
    formatGroupResult: function (input) {
      return {
        algorithmId: String(input.algorithmId || "encrypted-session"),
        group: String(input.group || "encrypted"),
        name: String(input.name || ""),
        ok: Boolean(input.ok),
        skipped: Boolean(input.skipped),
        writeStatus: typeof input.writeStatus === "number" ? input.writeStatus : undefined,
        settled: Boolean(input.settled),
        attempts: Number(input.attempts || 0),
        durationMs: Number(input.durationMs || 0),
        detail: String(input.detail || ""),
        status: input.status || null,
        params: input.params || {},
      };
    },
    formatSummary: function (input) {
      var list = Array.isArray(input.results) ? input.results : [];
      var passed = list.filter(function (r) { return Boolean(r && r.ok); });
      var winner = passed.length > 0 ? passed[0].algorithmId : null;
      return {
        testSiteVersion: pack.testSiteVersion,
        protocolVersion: pack.protocolVersion,
        targetEnabled: Boolean(input.targetEnabled),
        startedAt: String(input.startedAt || new Date().toISOString()),
        finishedAt: String(input.finishedAt || new Date().toISOString()),
        durationMs: Number(input.durationMs || 0),
        totalGroups: list.length,
        passedCount: passed.length,
        failedCount: Math.max(0, list.length - passed.length),
        winningAlgorithmId: winner,
        overallOk: passed.length > 0,
        results: list,
      };
    },
    formatApiOutput: function (endpoint, payload) {
      return Object.assign(
        {
          endpoint: String(endpoint || ""),
          testSiteVersion: pack.testSiteVersion,
          protocolVersion: pack.protocolVersion,
          exportedAt: new Date().toISOString(),
        },
        payload || {},
      );
    },
  };

  globalThis.__WPB0525S_TEST_PACK__ = pack;
})();
