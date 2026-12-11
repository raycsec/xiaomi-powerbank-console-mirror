export const XIAOMI_VENDOR_ID = 0x2717;
export const WCH_VENDOR_ID = 0x1a86;
export const WCH_PRODUCT_ID = 0xfe0c;

export const HID_FILTERS: HIDDeviceFilter[] = [
  { vendorId: XIAOMI_VENDOR_ID, productId: 0x5116 },
  { vendorId: XIAOMI_VENDOR_ID, productId: 0x5118 },
  { vendorId: XIAOMI_VENDOR_ID, productId: 0x511b },
  { vendorId: XIAOMI_VENDOR_ID, productId: 0x511e },
  { vendorId: WCH_VENDOR_ID, productId: WCH_PRODUCT_ID },
];

export const REPORT_ID = 0;
export const FRAME_HEAD = 0xa5;
export const MAX_HID_FRAME_SIZE = 64;
export const MAX_HID_PAYLOAD_SIZE = 60;

export const CRC_EXEMPT_MODEL_IDS: readonly number[] = [11];
export const WIRELESS_WAKE_MIN_CURRENT_MA = 15;

export const CMD = {
  HELLO: 0x00,
  GET_BATTERY_INFO: 0x01,
  GET_CELL_STATUS: 0x02,
  GET_HISTORY: 0x03,
  GET_BATTERY_ID: 0x04,
  DISCONNECT: 0x05,
  SET_QI2_LEGACY: 0x06,
  GET_QI2_STATUS: 0x07,
  GET_CELL_TEMP_MODEL: 0x08,
  SET_QI2_ENCRYPTED: 0xe6,
} as const;

export const RESP = {
  HELLO: 0x10,
  BATTERY_INFO: 0x11,
  CELL_STATUS: 0x12,
  HISTORY: 0x13,
  BATTERY_ID: 0x14,
  DISCONNECT: 0x15,
  SET_QI2_LEGACY: 0x16,
  QI2_STATUS: 0x17,
  CELL_TEMP_MODEL: 0x18,
  SET_QI2_ENCRYPTED: 0xf6,
  ECHO: 0xfe,
} as const;

export const TIMEOUT_MS = {
  HELLO: 3000,
  COMMAND: 2500,
  HISTORY: 3500,
  BATTERY_ID: 2500,
  DISCONNECT: 1200,
  QI2_LEGACY_WRITE: 3000,
  QI2_ENCRYPTED_WRITE: 3000,
  QI2_READBACK_INTERVAL: 250,
  QI2_READBACK_RETRIES: 6,
  HEARTBEAT_INTERVAL: 15000,
  VISIBILITY_HEARTBEAT_STALE: 30000,
  READINESS_POLL: 2000,
} as const;

export const FAULT_KEYS: Record<number, string> = {
  0: "fault_normal",
  1: "fault_overvoltage",
  2: "fault_undervoltage",
  3: "fault_discharge_high_temp",
  4: "fault_discharge_low_temp",
  5: "fault_charge_high_temp",
  6: "fault_charge_low_temp",
  7: "fault_short_circuit",
  8: "fault_mos",
  9: "fault_afe",
};

export const HISTORY_STATE_NAMES: Record<number, string> = {
  0: "空闲",
  64: "充电",
  128: "放电",
  192: "边充边放",
};

export const HISTORY_FAULT_NAMES: Record<number, string> = {
  0: "正常",
  1: "过压",
  2: "欠压",
  3: "高温",
  4: "低温",
  5: "短路",
  6: "放电过流",
  7: "压差过大",
  8: "MOS损坏",
  9: "AFE错误",
};

export const CHARGE_STATE_KEYS: Record<number, string> = {
  0: "status_idle",
  1: "status_charging",
  2: "status_discharging",
  3: "status_passthrough",
};
