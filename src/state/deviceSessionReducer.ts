import type {
  BatteryIdInfo,
  BatteryInfo,
  CellStatus,
  DeviceConnectionStatus,
  HandshakeResult,
  HistoryEntry,
  Qi2Status,
  SessionAlert,
  TempModelInfo,
} from "../types/domain.js";

export interface Qi2OperationState {
  status: Qi2Status | null;
  everEnabled: boolean;
  busy: boolean;
  stage: string;
  error: string;
}

export interface DeviceSessionState {
  status: DeviceConnectionStatus;
  noChargeMode: boolean;
  readinessWatchActive: boolean;
  sessionAlert: SessionAlert | null;
  hello: HandshakeResult | null;
  battery: BatteryInfo | null;
  cells: CellStatus[];
  cellIds: Record<number, BatteryIdInfo>;
  tempModel: TempModelInfo | null;
  history: HistoryEntry[];
  qi2: Qi2OperationState;
}

export const INITIAL_DEVICE_SESSION_STATE: DeviceSessionState = {
  status: "idle",
  noChargeMode: true,
  readinessWatchActive: false,
  sessionAlert: null,
  hello: null,
  battery: null,
  cells: [],
  cellIds: {},
  tempModel: null,
  history: [],
  qi2: {
    status: null,
    everEnabled: false,
    busy: false,
    stage: "",
    error: "",
  },
};

export type DeviceSessionAction =
  | { type: "CONNECT_START"; clearAlert: boolean }
  | { type: "HANDSHAKE_RESOLVED"; hello: HandshakeResult; everEnabled: boolean }
  | { type: "CONNECT_READY" }
  | { type: "CONNECT_FAILED"; alert: SessionAlert | null }
  | { type: "SESSION_RESET" }
  | { type: "SET_NO_CHARGE_MODE"; enabled: boolean }
  | { type: "SET_READINESS_WATCH"; active: boolean }
  | { type: "SET_SESSION_ALERT"; alert: SessionAlert | null }
  | { type: "BATTERY_UPDATED"; battery: BatteryInfo | null }
  | { type: "CELLS_UPDATED"; cells: CellStatus[] }
  | { type: "CELL_IDS_UPDATED"; cellIds: Record<number, BatteryIdInfo> }
  | { type: "TEMP_MODEL_UPDATED"; tempModel: TempModelInfo | null }
  | { type: "HISTORY_UPDATED"; history: HistoryEntry[] }
  | { type: "QI2_STATUS_UPDATED"; status: Qi2Status | null }
  | { type: "QI2_TOGGLE_START" }
  | { type: "QI2_STAGE_CHANGED"; stage: string }
  | { type: "QI2_TOGGLE_SUCCESS"; status: Qi2Status }
  | { type: "QI2_TOGGLE_ERROR"; error: string }
  | { type: "QI2_TOGGLE_FINISH" }
  | { type: "QI2_CLEAR_ERROR" };

function syncSingleCellWithBattery(cells: CellStatus[], battery: BatteryInfo | null): CellStatus[] {
  if (!battery || battery.cellCount !== 1 || cells.length !== 1) return cells;
  return [
    {
      ...cells[0],
      voltage: battery.voltage,
      current: battery.current,
      temperature: cells[0].hasTemperatureSensor ? battery.temperature : null,
    },
  ];
}

export function deviceSessionReducer(
  state: DeviceSessionState,
  action: DeviceSessionAction,
): DeviceSessionState {
  switch (action.type) {
    case "CONNECT_START":
      return {
        ...state,
        status: "connecting",
        sessionAlert: action.clearAlert ? null : state.sessionAlert,
        qi2: { ...state.qi2, error: "" },
      };

    case "HANDSHAKE_RESOLVED":
      return {
        ...state,
        hello: action.hello,
        qi2: { ...state.qi2, everEnabled: action.everEnabled },
      };

    case "CONNECT_READY":
      return {
        ...state,
        status: "connected",
      };

    case "CONNECT_FAILED":
      return {
        ...INITIAL_DEVICE_SESSION_STATE,
        status: action.alert ? "error" : "idle",
        sessionAlert: action.alert,
      };

    case "SESSION_RESET":
      return {
        ...INITIAL_DEVICE_SESSION_STATE,
        sessionAlert: state.sessionAlert,
      };

    case "SET_NO_CHARGE_MODE":
      return {
        ...state,
        noChargeMode: action.enabled,
        qi2: {
          ...state.qi2,
          error: action.enabled && state.qi2.error === "qi2_err_pause_mode_off" ? "" : state.qi2.error,
        },
      };

    case "SET_READINESS_WATCH":
      if (state.readinessWatchActive === action.active) return state;
      return { ...state, readinessWatchActive: action.active };

    case "SET_SESSION_ALERT":
      return { ...state, sessionAlert: action.alert };

    case "BATTERY_UPDATED":
      return {
        ...state,
        battery: action.battery,
        cells: syncSingleCellWithBattery(state.cells, action.battery),
      };

    case "CELLS_UPDATED":
      return { ...state, cells: action.cells };

    case "CELL_IDS_UPDATED":
      return { ...state, cellIds: action.cellIds };

    case "TEMP_MODEL_UPDATED":
      return { ...state, tempModel: action.tempModel };

    case "HISTORY_UPDATED":
      return { ...state, history: action.history };

    case "QI2_STATUS_UPDATED":
      return {
        ...state,
        qi2: {
          ...state.qi2,
          status: action.status,
          everEnabled: state.qi2.everEnabled || Boolean(action.status?.enabled),
        },
      };

    case "QI2_TOGGLE_START":
      return {
        ...state,
        qi2: {
          ...state.qi2,
          busy: true,
          stage: "handshake",
          error: "",
        },
      };

    case "QI2_STAGE_CHANGED":
      return {
        ...state,
        qi2: { ...state.qi2, stage: action.stage },
      };

    case "QI2_TOGGLE_SUCCESS":
      return {
        ...state,
        qi2: {
          ...state.qi2,
          status: action.status,
          everEnabled: state.qi2.everEnabled || Boolean(action.status?.enabled),
          error: "",
        },
      };

    case "QI2_TOGGLE_ERROR":
      return {
        ...state,
        qi2: { ...state.qi2, error: action.error },
      };

    case "QI2_TOGGLE_FINISH":
      return {
        ...state,
        qi2: { ...state.qi2, busy: false, stage: "" },
      };

    case "QI2_CLEAR_ERROR":
      if (!state.qi2.error) return state;
      return {
        ...state,
        qi2: { ...state.qi2, error: "" },
      };

    default:
      return state;
  }
}
