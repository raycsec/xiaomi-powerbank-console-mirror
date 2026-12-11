import type { BatteryInfo, HandshakeResult, HidLogEntry, Qi2Status } from "../types/domain.js";
import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { HidClient } from "../hid/HidClient.js";
import { WebHidTransport } from "../hid/WebHidTransport.js";
import {
  getLoadedWpb0525sTestPack,
  loadWpb0525sTestPack,
  runWpb0525sSingleWrite,
  type Wpb0525sExecutionSummary,
  type Wpb0525sTestPack,
} from "../services/wpb0525sPack.js";

export default function Wpb0525sTestPage() {
  const [pack, setPack] = useState<Wpb0525sTestPack>(() => getLoadedWpb0525sTestPack());
  const [busy, setBusy] = useState(false);
  const [hello, setHello] = useState<HandshakeResult | null>(null);
  const [battery, setBattery] = useState<BatteryInfo | null>(null);
  const [qi2Status, setQi2Status] = useState<Qi2Status | null>(null);
  const [summary, setSummary] = useState<Wpb0525sExecutionSummary | null>(null);
  const [logs, setLogs] = useState<HidLogEntry[]>([]);
  const [statusBadge, setStatusBadge] = useState<{ tone: string; text: string }>({
    tone: "gray",
    text: "就绪（Web HID暂停充电模式）",
  });
  const logBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    void loadWpb0525sTestPack().then((loaded) => {
      if (active) setPack(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = logBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  const executeSession = async (mode: "on" | "off" | "read") => {
    setBusy(true);
    setSummary(null);
    const collected: HidLogEntry[] = [];
    setLogs([]);
    setStatusBadge({
      tone: "blue",
      text: mode === "read" ? "读取中…" : mode === "on" ? "开启中…" : "关闭中…",
    });

    let client: HidClient | null = null;
    try {
      const transport = await WebHidTransport.request();
      if (!transport) {
        setStatusBadge({ tone: "gray", text: "已取消设备选择" });
        return;
      }

      client = new HidClient(transport, {
        onLog: (entry) => {
          collected.push(entry);
          setLogs([...collected]);
        },
      });
      await client.open();
      const h = await client.handshake();
      setHello(h);

      if (mode === "read") {
        const batt = await client.getBatteryInfo();
        const st = await client.getQi2Status();
        setBattery(batt);
        setQi2Status(st);
        setStatusBadge({
          tone: "green",
          text: `读取完成：MPP 25W ${st.enabled ? "已开启" : "未开启"}`,
        });
        return;
      }

      const targetEnabled = mode === "on";
      const execSummary = await runWpb0525sSingleWrite(client, targetEnabled, pack);
      setSummary(execSummary);

      try {
        setBattery(await client.getBatteryInfo());
      } catch {}
      const finalStatus = execSummary.results[0]?.status || (await client.getQi2Status().catch(() => null));
      if (finalStatus) setQi2Status(finalStatus);

      setStatusBadge({
        tone: execSummary.overallOk ? "green" : "red",
        text: execSummary.overallOk
          ? targetEnabled
            ? "MPP 25W 开启成功"
            : "MPP 25W 已关闭"
          : `失败：${execSummary.results[0]?.detail || "写入被拒绝"}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      collected.push({ at: new Date().toISOString(), direction: "ERROR", label: msg, hex: "" });
      setLogs([...collected]);
      setStatusBadge({ tone: "red", text: `错误：${msg}` });
    } finally {
      if (client) await client.close().catch(() => {});
      setBusy(false);
    }
  };

  const exportJson = () => {
    const raw = {
      hello: hello
        ? {
            modelId: hello.modelId,
            model: hello.modelConfig?.model,
            serialNumber: hello.serialNumber,
            chargeState: hello.chargeState,
          }
        : null,
      battery,
      qi2Status,
      summary,
      logs,
    };
    const payload =
      typeof pack.formatApiOutput === "function" ? pack.formatApiOutput("/0525s-test/export", raw) : raw;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wpb0525s-qi2-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const liveChgState = battery?.chargeState ?? hello?.chargeState ?? null;

  return (
    <div style={{ maxWidth: 820, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card">
        <div className="card-head-row">
          <div>
            <h1 className="card-title-lg" style={{ margin: 0 }}>WPB0525S MPP 25W 验证页</h1>
            <p className="card-subtitle" style={{ marginTop: 4 }}>
              协议版本：{pack.protocolVersion}
            </p>
          </div>
          <Link to="/" className="ui-btn ui-btn--neutral ui-btn--sm">返回主站</Link>
        </div>

        <div
          style={{
            marginTop: 12,
            padding: "10px 12px",
            borderRadius: 8,
            background: "var(--surface-subtle, rgba(0,0,0,0.03))",
            fontSize: 13,
            lineHeight: 1.6,
            color: "var(--text-secondary)",
          }}
        >
          1. 使用数据线连接充电宝指定 USB-C 口与电脑，4 秒内连按 8 次按键进入读取模式（无 USB 输入的设备可直连 C 转 C；若触发充放电建议更换接口尝试或使用 A 转 C 线）。
          <br />
          2. 本页默认启用 <strong>Web HID暂停充电模式</strong>；若首次开启被拒，请确认设备处于暂停充电状态并磁吸手机唤醒无线充电后重试，首次成功后后续开关无需磁吸。
        </div>

        <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="ui-btn ui-btn--primary" disabled={busy} onClick={() => executeSession("on")}>
            连接并开启 MPP 25W
          </button>
          <button type="button" className="ui-btn ui-btn--neutral" disabled={busy} onClick={() => executeSession("off")}>
            连接并关闭 MPP 25W
          </button>
          <button type="button" className="ui-btn ui-btn--neutral" disabled={busy} onClick={() => executeSession("read")}>
            仅读取状态
          </button>
          <button type="button" className="ui-btn ui-btn--neutral" disabled={!logs.length} onClick={exportJson}>
            导出 JSON
          </button>
          <span className={`pill pill--${statusBadge.tone}`}>{statusBadge.text}</span>
        </div>

        {hello && (
          <div className="inner-group" style={{ marginTop: 14 }}>
            <div className="kv-row">
              <span className="kv-label">型号 / SN</span>
              <span className="kv-value mono">
                {hello.modelConfig?.model || `ID_${hello.modelId}`} · {hello.serialNumber || "--"}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-label">USB 通讯态</span>
              <span className="kv-value">
                <span className={`pill ${liveChgState === 0 ? "pill--green" : "pill--amber"}`}>
                  {liveChgState === 0 ? "暂停充电" : liveChgState === 1 ? "正在充电 · 建议更换接口尝试或使用 A 转 C 线" : liveChgState === 2 ? "正在放电 · 建议更换接口尝试或使用 A 转 C 线" : "边充边放 · 建议更换接口尝试或使用 A 转 C 线"}
                </span>
              </span>
            </div>
            {battery && (
              <div className="kv-row">
                <span className="kv-label">电池状态</span>
                <span className="kv-value mono">
                  电量 {battery.level}% · 健康度 {battery.health}% · 循环 {battery.cycleCount} 次 · {battery.current} mA
                </span>
              </div>
            )}
            {qi2Status && (
              <div className="kv-row">
                <span className="kv-label">MPP 25W 状态</span>
                <span className="kv-value">
                  <span className={`pill ${qi2Status.enabled ? "pill--green" : "pill--gray"}`}>
                    {qi2Status.enabled ? "已开启" : "已关闭"}
                  </span>
                </span>
              </div>
            )}
          </div>
        )}

        {hello && (hello.modelId === 10 || hello.modelConfig?.model === "WPB0525S") && (!qi2Status?.enabled) && (
          <div
            style={{
              marginTop: 12,
              padding: "10px 12px",
              borderRadius: 10,
              background: "var(--amber-bg)",
              border: "1px solid var(--amber-border)",
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--amber-text)" }}>
              首次开启特别提示
            </div>
            <div style={{ fontSize: 12.5, lineHeight: 1.6, color: "var(--text-primary)", marginTop: 3 }}>
              首次开启请确保充放电状态为暂停充电（如检测到充放电建议更换接口尝试或使用 A 转 C 线），并将充电宝磁吸到手机上开启无线充电后再点击「连接并开启 MPP 25W」；首次开启成功后，后续开关无需再磁吸手机。
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head-row" style={{ marginBottom: 10 }}>
          <div className="card-title-base">通信日志</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="ui-btn ui-btn--neutral ui-btn--sm"
              disabled={!logs.length}
              onClick={() => navigator.clipboard?.writeText(logs.map((l) => `${l.direction} ${l.label} ${l.hex}`).join("\n"))}
            >
              复制日志
            </button>
            <button type="button" className="ui-btn ui-btn--neutral ui-btn--sm" onClick={() => setLogs([])}>
              清空
            </button>
          </div>
        </div>
        <div ref={logBoxRef} className="proto-log-box">
          {logs.length ? (
            logs.map((l, idx) => (
              <div key={idx} className="proto-log-row">
                <span className={`proto-dir ${l.direction === "TX" ? "proto-dir--tx" : l.direction === "RX" ? "proto-dir--rx" : l.direction === "INFO" ? "proto-dir--info" : "proto-dir--err"}`}>
                  {l.direction}
                </span>
                <span className="proto-label">{l.label}</span>
                <span className="proto-hex mono">{l.hex}</span>
              </div>
            ))
          ) : (
            <div className="card-subtitle">暂无通信记录</div>
          )}
        </div>
      </div>
    </div>
  );
}
