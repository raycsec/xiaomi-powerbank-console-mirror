import type { CellStatus, HistoryEntry } from "../types/domain.js";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../context/I18nContext.js";
import { usePowerBank } from "../hooks/usePowerBank.js";
import { resolvePrimaryCellModel } from "../protocol/cellIdentity.js";
import { CHARGE_STATE_KEYS, FAULT_KEYS } from "../protocol/constants.js";
import { formatLocalDateTime } from "../utils/formatTime.js";
import CopyableText from "./CopyableText.js";
import Qi2Card from "./Qi2Card.js";

export default function DevicePanel() {
  const { t, lang } = useI18n();
  const pb = usePowerBank();
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const modelCfg = pb.hello?.modelConfig;
  const displayCfg = modelCfg?.display || { showSerialNumber: true, showCellSerialNumber: true };
  const qi2Cfg = modelCfg?.capabilities?.qi2;
  const hasTempThresholds =
    Boolean(pb.tempModel?.success) && pb.tempModel?.lowTemp != null && pb.tempModel?.highTemp != null;
  const tempRangeLabel = hasTempThresholds
    ? `${pb.tempModel!.lowTemp}℃~${pb.tempModel!.highTemp}℃`
    : modelCfg?.tempRange || "-20℃~60℃";

  const liveChargeState = pb.battery?.chargeState ?? pb.hello?.chargeState ?? 0;
  const isNoChargeUsbState = liveChargeState === 0;

  const handleConfirmDisconnect = async () => {
    setDisconnecting(true);
    try {
      await pb.disconnect();
    } finally {
      setDisconnecting(false);
      setConfirmDisconnectOpen(false);
    }
  };

  const sessionAlertModal = pb.sessionAlert ? (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) pb.dismissSessionAlert();
      }}
    >
      <div className="modal-card">
        <div className="modal-title">{t(pb.sessionAlert.titleKey)}</div>
        <p className="modal-body">{t(pb.sessionAlert.bodyKey)}</p>
        <div className="modal-actions">
          <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={pb.dismissSessionAlert}>
            {t("confirm")}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  if (!pb.isConnected) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="card">
          <div className="card-head-row" style={{ alignItems: "flex-start" }}>
            <div>
              <div className="card-title-base">{t("empty_title")}</div>
              <p className="card-subtitle" style={{ marginTop: 4 }}>{t("empty_desc")}</p>
            </div>
            <Link to="/models" className="ui-btn ui-btn--neutral ui-btn--sm">{t("how_models_link")}</Link>
          </div>
          <div className="steps-grid" style={{ marginTop: 16 }}>
            <div className="step-item">
              <div className="step-title">{t("how_step1_title")}</div>
              <div className="step-desc">{t("how_step1_desc")}</div>
            </div>
            <div className="step-item">
              <div className="step-title">{t("how_step2_title")}</div>
              <div className="step-desc">{t("how_step2_desc")}</div>
            </div>
            <div className="step-item">
              <div className="step-title">{t("how_step3_title")}</div>
              <div className="step-desc">{t("how_step3_desc")}</div>
            </div>
          </div>
          <div style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <button
              type="button"
              className="ui-btn ui-btn--primary"
              disabled={pb.status === "connecting"}
              onClick={pb.connectWebHid}
            >
              {pb.status === "connecting" ? t("loading") : t("connect_button")}
            </button>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13,
                color: "var(--text-secondary)",
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              <input
                type="checkbox"
                checked={pb.noChargeMode}
                onChange={(e) => pb.setNoChargeMode(e.target.checked)}
              />
              <span>
                {t("webhid_mode_label")}：{pb.noChargeMode ? t("webhid_mode_on") : t("webhid_mode_off")}
              </span>
            </label>
            {!pb.noChargeMode && <span className="pill pill--amber">{t("webhid_mode_off_warn")}</span>}
          </div>
        </div>
        {sessionAlertModal}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card">
        <div className="card-head-row">
          <div>
            <div className="card-title-lg">{lang === "en" ? modelCfg?.nameEn : modelCfg?.name}</div>
            <div className="card-subtitle" style={{ marginTop: 4 }}>
              {modelCfg?.model}
              {modelCfg?.connection && modelCfg.connection !== "--" ? ` · ${modelCfg.connection}` : ""}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button type="button" className="ui-btn ui-btn--neutral ui-btn--sm" onClick={() => { void pb.refresh(); }}>
              {t("refresh_button")}
            </button>
            <button
              type="button"
              className="ui-btn ui-btn--danger-outline ui-btn--sm"
              onClick={() => setConfirmDisconnectOpen(true)}
            >
              {t("disconnect_button")}
            </button>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-item">
            <div className="kpi-label">{t("field_battery_level")}</div>
            <div className="kpi-value">{pb.battery?.level ?? "--"}%</div>
          </div>
          <div className="kpi-item">
            <div className="kpi-label">{t("field_battery_health")}</div>
            <div className="kpi-value">{pb.battery?.health ?? "--"}%</div>
          </div>
          <div className="kpi-item">
            <div className="kpi-label">{t("field_cycle_count")}</div>
            <div className="kpi-value">{pb.battery?.cycleCount ?? "--"}</div>
          </div>
          <div className="kpi-item">
            <div className="kpi-label">{t("section_temperature")}</div>
            <div className="kpi-value">{pb.battery?.temperature ?? "--"} °C</div>
          </div>
        </div>

        <div className="inner-group">
          {displayCfg.showSerialNumber && (
            <div className="kv-row">
              <span className="kv-label">{t("field_device_sn")}</span>
              <span className="kv-value mono">
                <CopyableText value={pb.hello?.serialNumber} />
              </span>
            </div>
          )}
          <div className="kv-row">
            <span className="kv-label">{t("field_total_voltage")}</span>
            <span className="kv-value mono">
              {pb.battery ? `${(pb.battery.voltage / 1000).toFixed(2)} V / ${pb.battery.current} mA` : "--"}
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-label">{t("field_topology")}</span>
            <span className="kv-value">
              {pb.battery
                ? t("field_topology_value", {
                    series: pb.battery.series,
                    parallel: pb.battery.parallel,
                    count: pb.battery.cellCount,
                  })
                : "--"}
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-label">{t("field_charge_state")}</span>
            <span className="kv-value" style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {!isNoChargeUsbState && <span>{t(CHARGE_STATE_KEYS[liveChargeState] || "status_unknown")}</span>}
              <span className={`pill ${isNoChargeUsbState ? "pill--green" : "pill--amber"}`}>
                {isNoChargeUsbState ? t("webhid_usb_ok") : t("webhid_usb_warn")}
              </span>
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-label">{t("webhid_mode_label")}</span>
            <span className="kv-value" style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
              {!pb.noChargeMode && <span className="pill pill--amber">{t("webhid_mode_off_warn")}</span>}
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={pb.noChargeMode}
                  onChange={(e) => pb.setNoChargeMode(e.target.checked)}
                />
                <span>{pb.noChargeMode ? t("webhid_mode_on") : t("webhid_mode_off")}</span>
              </label>
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-label">{t("field_fault_status")}</span>
            <span className="kv-value">
              <span className={`pill ${pb.battery?.faultType ? "pill--red" : "pill--green"}`}>
                {t(FAULT_KEYS[pb.battery?.faultType ?? 0] || "fault_normal")}
              </span>
            </span>
          </div>
          <div className="kv-row">
            <span className="kv-label">{t("section_temperature")}</span>
            <span className="kv-value" style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
              {hasTempThresholds ? (
                <>
                  <span className="pill pill--blue">
                    {t("temp_low_threshold_badge", { value: pb.tempModel!.lowTemp! })}
                  </span>
                  <span className="pill pill--amber">
                    {t("temp_high_threshold_badge", { value: pb.tempModel!.highTemp! })}
                  </span>
                </>
              ) : (
                <span>{tempRangeLabel}</span>
              )}
            </span>
          </div>
        </div>
        <p className="card-subtitle" style={{ marginTop: 10 }}>
          {t("field_temp_range_tip", { range: tempRangeLabel })}
        </p>
      </div>

      {qi2Cfg && qi2Cfg.mode !== "none" && (
        <Qi2Card
          modelConfig={modelCfg}
          serialNumber={pb.hello?.serialNumber ?? null}
          qi2Status={pb.qi2Status}
          qi2EverEnabled={pb.qi2EverEnabled}
          chargeState={liveChargeState}
          batteryCurrent={pb.battery?.current ?? null}
          noChargeMode={pb.noChargeMode}
          busy={pb.qi2Busy}
          stage={pb.qi2Stage}
          error={pb.qi2Error}
          onEnableNoChargeMode={() => pb.setNoChargeMode(true)}
          onToggle={pb.toggleQi2}
        />
      )}

      <div className="card">
        <div className="card-head-row" style={{ marginBottom: 12 }}>
          <div className="card-title-base">{t("section_cells")}</div>
        </div>
        <div className="cell-grid">
          {pb.cells.map((cell: CellStatus) => {
            const idInfo = pb.cellIds[cell.index];
            const parsed = idInfo?.parsed;
            const resolvedCellModel = resolvePrimaryCellModel(pb.hello?.modelId, parsed, pb.tempModel);
            return (
              <div key={cell.index} className="cell-card">
                <div className="cell-card__head">
                  <strong>#{cell.index}</strong>
                  <span className="mono">{(cell.voltage / 1000).toFixed(2)} V</span>
                </div>
                <div className="cell-metrics-3">
                  <div>
                    <div className="cell-m-label">{t("col_voltage")}</div>
                    <div className="cell-m-val mono">{cell.voltage} mV</div>
                  </div>
                  <div>
                    <div className="cell-m-label">{t("field_current")}</div>
                    <div className="cell-m-val mono">{cell.current != null ? `${cell.current} mA` : "--"}</div>
                  </div>
                  <div>
                    <div className="cell-m-label">{t("section_temperature")}</div>
                    <div className="cell-m-val mono">{cell.hasTemperatureSensor ? `${cell.temperature} °C` : "--"}</div>
                  </div>
                </div>
                {displayCfg.showCellSerialNumber && (idInfo?.raw || resolvedCellModel !== "--") && (
                  <div className="cell-meta" style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 5 }}>
                    {idInfo?.raw && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>{t("col_cell_sn")}</span>
                        <span className="mono" style={{ fontWeight: 600, color: "var(--text-primary)", textAlign: "right" }}>
                          <CopyableText value={idInfo.raw} className="mono" />
                        </span>
                      </div>
                    )}
                    {parsed && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>{t("field_battery_manufacturer")}</span>
                        <span style={{ color: "var(--text-primary)", textAlign: "right" }}>
                          {lang === "en" ? parsed.fixed.assemblyFactoryEn : parsed.fixed.assemblyFactory}
                        </span>
                      </div>
                    )}
                    {resolvedCellModel !== "--" && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>{t("field_battery_model")}</span>
                        <span style={{ color: "var(--text-primary)", textAlign: "right" }}>
                          {resolvedCellModel}
                          {lang !== "en" && parsed?.fixed.batteryType && parsed.fixed.batteryType !== "--" ? ` · ${parsed.fixed.batteryType}` : ""}
                          {lang !== "en" && parsed?.fixed.productType && parsed.fixed.productType !== "--" ? `（${parsed.fixed.productType}）` : ""}
                        </span>
                      </div>
                    )}
                    {parsed && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>{t("field_production_date")}</span>
                        <span className="mono" style={{ color: "var(--text-primary)", textAlign: "right" }}>
                          {parsed.fixed.productionDate}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="card-head-row" style={{ marginBottom: 12 }}>
          <div className="card-title-base">{t("tab_history")}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="card-subtitle">
              {t("history_total_count", { count: pb.history.length })}
            </span>
            {pb.history.length > 0 && (
              <Link to="/exception-guide" className="ui-btn ui-btn--neutral ui-btn--sm">
                {t("nav_guide")}
              </Link>
            )}
          </div>
        </div>
        {pb.history.length === 0 ? (
          <div className="card-subtitle">{t("history_empty")}</div>
        ) : (
          <div className="history-scroll-borderless">
            <table className="mirror-table mirror-table--borderless">
              <thead>
                <tr>
                  <th>{t("col_history_time")}</th>
                  <th>{t("col_history_state")}</th>
                  <th>{t("col_history_type")}</th>
                  <th>{t("col_cell")}</th>
                  <th>{t("col_history_value")}</th>
                </tr>
              </thead>
              <tbody>
                {pb.history.map((item: HistoryEntry, idx: number) => (
                  <tr key={`${item.timestamp}-${item.cellIndex}-${idx}`}>
                    <td className="mono">{formatLocalDateTime(item.timestamp)}</td>
                    <td>{item.stateLabel || "--"}</td>
                    <td>
                      <span className={`pill ${item.errorType ? "pill--amber" : "pill--green"}`}>
                        {item.nationalStandardFault || item.faultLabel || "--"}
                      </span>
                    </td>
                    <td>#{item.cellIndex}</td>
                    <td className="mono">{item.formattedValue ?? item.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirmDisconnectOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (!disconnecting && e.target === e.currentTarget) setConfirmDisconnectOpen(false);
          }}
        >
          <div className="modal-card">
            <div className="modal-title">{t("qi2_modal_disconnect_title")}</div>
            <p className="modal-body">{t("qi2_modal_disconnect_body")}</p>
            <div className="modal-actions">
              <button
                type="button"
                className="ui-btn ui-btn--neutral ui-btn--sm"
                disabled={disconnecting}
                onClick={() => setConfirmDisconnectOpen(false)}
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--danger-outline ui-btn--sm"
                disabled={disconnecting}
                onClick={() => { void handleConfirmDisconnect(); }}
              >
                {disconnecting ? t("disconnecting_button") : t("confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {sessionAlertModal}
    </div>
  );
}
