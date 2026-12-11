import type {
  ModelCapabilities,
  PowerBankModelConfig,
  Qi2Mode,
  Qi2ProtocolId,
} from "../types/domain.js";
import { CMD } from "../protocol/constants.js";

export const DEFAULT_TEMP_RANGE = "-20℃~60℃";
export const DEFAULT_MAX_CELLS = 8;

const BASE_COMMANDS: readonly number[] = [
  CMD.HELLO,
  CMD.GET_BATTERY_INFO,
  CMD.GET_CELL_STATUS,
  CMD.GET_HISTORY,
  CMD.GET_BATTERY_ID,
  CMD.DISCONNECT,
];

interface CapabilitySeed {
  qi2Mode?: Qi2Mode;
  qi2Protocols?: Qi2ProtocolId[];
  allowDisable?: boolean;
  supportsTempModelQuery?: boolean;
  historyMinTimestamp?: number;
  crcExempt?: boolean;
  locksInitialHelloTimestamp?: boolean;
  requiresFirstTimeWirelessWake?: boolean;
  supportsHistory?: boolean;
  maxCells?: number;
  hasCellSn?: boolean;
}

function buildCapabilities(seed: CapabilitySeed = {}): ModelCapabilities {
  const qi2Mode = seed.qi2Mode ?? "none";
  const qi2Protocols = seed.qi2Protocols ?? [];
  const allowDisable = seed.allowDisable ?? false;
  const supportsTempModelQuery = Boolean(seed.supportsTempModelQuery);
  const supportsHistory = seed.supportsHistory ?? true;
  const hasCellSn = seed.hasCellSn ?? true;

  const commands: number[] = [
    CMD.HELLO,
    CMD.GET_BATTERY_INFO,
    CMD.GET_CELL_STATUS,
    CMD.DISCONNECT,
  ];
  if (supportsHistory) commands.push(CMD.GET_HISTORY);
  if (hasCellSn) commands.push(CMD.GET_BATTERY_ID);
  if (supportsTempModelQuery) commands.push(CMD.GET_CELL_TEMP_MODEL);
  if (qi2Mode !== "none") {
    commands.push(CMD.GET_QI2_STATUS);
    if (qi2Protocols.includes("legacy")) commands.push(CMD.SET_QI2_LEGACY);
    if (qi2Protocols.includes("encrypted")) commands.push(CMD.SET_QI2_ENCRYPTED);
  }

  return {
    qi2: { mode: qi2Mode, protocols: [...qi2Protocols], allowDisable },
    supportsTempModelQuery,
    historyMinTimestamp: seed.historyMinTimestamp ?? 0,
    crcExempt: Boolean(seed.crcExempt),
    locksInitialHelloTimestamp: Boolean(seed.locksInitialHelloTimestamp),
    requiresFirstTimeWirelessWake: Boolean(seed.requiresFirstTimeWirelessWake),
    supportsHistory,
    maxCells: seed.maxCells ?? DEFAULT_MAX_CELLS,
    supportedCommands: commands,
  };
}

export const POWER_BANK_MODELS: PowerBankModelConfig[] = [
  {
    id: 9,
    model: "WPB1025S",
    name: "小米金沙江充电宝 超薄磁吸 10000 45W",
    nameEn: "Xiaomi UltraThin Magnetic Power Bank 10000 25W",
    connection: "C1",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({
      qi2Mode: "enabled",
      qi2Protocols: ["legacy", "encrypted"],
      allowDisable: true,
    }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 19,
    model: "WPB1025S",
    name: "小米金沙江充电宝 超薄磁吸 10000 45W",
    nameEn: "Xiaomi UltraThin Magnetic Power Bank 10000 25W",
    connection: "C1",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({
      qi2Mode: "enabled",
      qi2Protocols: ["legacy", "encrypted"],
      allowDisable: true,
      supportsTempModelQuery: true,
    }),
    display: { showInModelList: false, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 16,
    model: "WPB1026S",
    name: "小米金沙江充电宝 超薄磁吸 10000 45W",
    nameEn: "Xiaomi UltraThin Magnetic Power Bank 10000 25W",
    connection: "C1",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({
      qi2Mode: "enabled",
      qi2Protocols: ["encrypted"],
      allowDisable: true,
      supportsTempModelQuery: true,
    }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 10,
    model: "WPB0525S",
    name: "小米金沙江充电宝 超薄磁吸 5000 27W",
    nameEn: "Xiaomi UltraThin Magnetic Power Bank 5000 25W",
    connection: "C1",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({
      qi2Mode: "enabled",
      qi2Protocols: ["encrypted"],
      allowDisable: true,
      locksInitialHelloTimestamp: true,
      requiresFirstTimeWirelessWake: true,
    }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 12,
    model: "WPB1025",
    name: "小米充电宝 磁吸自带线 10000 45W",
    nameEn: "Xiaomi Magnetic Power Bank 10000 25W (Integrated Cable) 2027",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({
      qi2Mode: "enabled",
      qi2Protocols: ["encrypted", "legacy"],
      allowDisable: true,
    }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 11,
    model: "WPB1007ZX",
    name: "小米充电宝 磁吸支架 10000 7.5W 2026版",
    nameEn: "Xiaomi Magnetic Power Bank 10000 with Built-in Stand 2026",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({
      historyMinTimestamp: 1772323200,
      crcExempt: true,
      hasCellSn: false,
    }),
    display: { showInModelList: true, showSerialNumber: false, showCellSerialNumber: false, maxTemperatureSensors: 1 },
  },
  {
    id: 3,
    model: "PB2045MI",
    name: "小米充电宝 自带线 20000 45W",
    nameEn: "Xiaomi Power Bank 20000 45W Boost (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 5,
    model: "PB2067MI",
    name: "小米充电宝 自带线 20000 67W",
    nameEn: "Xiaomi 67W Power Bank 20000 (Integrated Cable) 2027",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 18,
    model: "PB2021",
    name: "小米充电宝 自带线 20000 22.5W",
    nameEn: "Xiaomi Power Bank 20000 (Integrated Cable) 2027",
    connection: "C1",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({ supportsTempModelQuery: true }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 14,
    model: "PB2020",
    name: "小米自带线充电宝 20000 22.5W 2026",
    nameEn: "Xiaomi Power Bank 20000 (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 14,
    model: "PB2021",
    name: "小米充电宝 自带线 20000 22.5W",
    nameEn: "Xiaomi Power Bank 20000 (Integrated Cable) 2027",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 13,
    model: "P15",
    name: "小米自带线充电宝 10000 口袋版 2026",
    nameEn: "Xiaomi Power Bank 10000 (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 13,
    model: "P17",
    name: "小米自带线充电宝 10000 口袋版",
    nameEn: "Xiaomi Power Bank 10000 (Integrated Cable) 2027",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 17,
    model: "P17",
    name: "小米自带线充电宝 10000 口袋版",
    nameEn: "Xiaomi Power Bank 10000 (Integrated Cable) 2027",
    connection: "C1",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({ supportsTempModelQuery: true }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 1,
    model: "PB1067MI",
    name: "小米自带线充电宝 10000 67W",
    nameEn: "Xiaomi 67W Power Bank 10000 (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 7,
    model: "NPB1055R",
    name: "小米充电宝 伸缩线 10000 55W",
    nameEn: "Xiaomi Power Bank 10000 55W (Retractable Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 2,
    model: "P15",
    name: "小米自带线充电宝 10000 口袋版",
    nameEn: "Xiaomi Power Bank 10000 (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 4,
    model: "PB2020",
    name: "小米自带线充电宝 20000 22.5W",
    nameEn: "Xiaomi Power Bank 20000 22.5W (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 6,
    model: "P25",
    name: "小米充电宝 Pro 25000 250W",
    nameEn: "Xiaomi Power Bank Pro 25000 250W",
    connection: "C2",
    tempRange: "-20℃~70℃",
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 8,
    model: "AC1067",
    name: "小米充电宝 三合一 10000 67W",
    nameEn: "Xiaomi 3-in-1 Power Bank 10000 67W",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities(),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 24,
    model: "X006",
    name: "小米充电宝 自带线 20000 100W",
    nameEn: "Xiaomi Power Bank 20000 100W (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({ supportsTempModelQuery: true }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 25,
    model: "X007",
    name: "小米充电宝 自带线 20000 60W",
    nameEn: "Xiaomi Power Bank 20000 60W (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({ supportsTempModelQuery: true }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 26,
    model: "X008",
    name: "小米充电宝 自带线 10000 55W",
    nameEn: "Xiaomi Power Bank 10000 55W (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({ supportsTempModelQuery: true }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 27,
    model: "X005",
    name: "小米充电宝 磁吸自带线 10000 27W",
    nameEn: "Xiaomi Magnetic Power Bank 10000 27W (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({ supportsTempModelQuery: true }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 28,
    model: "X009",
    name: "小米充电宝 自带线 20000 30W",
    nameEn: "Xiaomi Power Bank 20000 30W (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({ supportsTempModelQuery: true }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
  {
    id: 29,
    model: "X010",
    name: "小米充电宝 自带线 10000 30W",
    nameEn: "Xiaomi Power Bank 10000 30W (Integrated Cable)",
    connection: "C2",
    tempRange: DEFAULT_TEMP_RANGE,
    capabilities: buildCapabilities({ supportsTempModelQuery: true }),
    display: { showInModelList: true, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  },
];

const MODEL_BY_ID = new Map<number, PowerBankModelConfig>();
const MODEL_BY_CODE = new Map<string, PowerBankModelConfig>();

for (const entry of POWER_BANK_MODELS) {
  if (typeof entry.id === "number" && !MODEL_BY_ID.has(entry.id)) {
    MODEL_BY_ID.set(entry.id, entry);
  }
  if (entry.model && !MODEL_BY_CODE.has(entry.model)) {
    MODEL_BY_CODE.set(entry.model, entry);
  }
}

const VISIBLE_MODELS: PowerBankModelConfig[] = (() => {
  const seen = new Set<string>();
  return POWER_BANK_MODELS.filter((m) => {
    if (!m.display.showInModelList) return false;
    const key = `${m.model}|${m.name}|${m.connection}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
})();

const QI2_MODEL_GROUPS: {
  supported: PowerBankModelConfig[];
  experimental: PowerBankModelConfig[];
  unsupportedFirmware: PowerBankModelConfig[];
} = (() => {
  const seen = new Set<string>();
  const dedup = (predicate: (m: PowerBankModelConfig) => boolean): PowerBankModelConfig[] =>
    POWER_BANK_MODELS.filter((m) => {
      if (!predicate(m) || seen.has(m.model)) return false;
      seen.add(m.model);
      return true;
    });
  return {
    supported: dedup((m) => m.capabilities.qi2.mode === "enabled"),
    experimental: dedup((m) => m.capabilities.qi2.mode === "experimental"),
    unsupportedFirmware: dedup((m) => m.capabilities.qi2.mode === "unsupported_firmware"),
  };
})();

export function createUnknownModelConfig(
  modelId: number | null | undefined,
  modelCode = "",
): PowerBankModelConfig {
  const code = modelCode || (modelId != null ? `ID_${modelId}` : "UNKNOWN");
  return {
    id: modelId ?? null,
    model: code,
    name: modelId != null ? `小米充电宝（型号 ${modelId}）` : "小米充电宝",
    nameEn: modelId != null ? `Xiaomi Power Bank (Model ${modelId})` : "Xiaomi Power Bank",
    connection: "--",
    tempRange: DEFAULT_TEMP_RANGE,
    isUnknown: true,
    capabilities: buildCapabilities({
      qi2Mode: "experimental",
      qi2Protocols: ["encrypted", "legacy"],
      allowDisable: true,
      supportsTempModelQuery: (modelId ?? 0) > 15,
    }),
    display: { showInModelList: false, showSerialNumber: true, showCellSerialNumber: true, maxTemperatureSensors: null },
  };
}

export function findModelById(id: number | string | null | undefined): PowerBankModelConfig | null {
  let numId: number | null = null;
  if (typeof id === "string") {
    const parsed = parseInt(id.replace(/^0x/i, ""), 16);
    numId = Number.isNaN(parsed) ? null : parsed;
  } else if (typeof id === "number" && Number.isInteger(id)) {
    numId = id;
  }
  if (numId === null) return null;
  return MODEL_BY_ID.get(numId) || null;
}

export function findModelByCode(modelCode: string | null | undefined): PowerBankModelConfig | null {
  if (typeof modelCode !== "string" || !modelCode) return null;
  return MODEL_BY_CODE.get(modelCode) || null;
}

export function resolveModelConfig(
  modelId: number | string | null | undefined,
  modelCode = "",
): PowerBankModelConfig {
  const numId = typeof modelId === "number" ? modelId : null;
  return findModelById(modelId) || findModelByCode(modelCode) || createUnknownModelConfig(numId, modelCode);
}

export function getModelCapabilities(
  modelOrId: PowerBankModelConfig | number | null | undefined,
): ModelCapabilities {
  if (modelOrId && typeof modelOrId === "object") {
    return modelOrId.capabilities;
  }
  if (typeof modelOrId === "number") {
    return resolveModelConfig(modelOrId).capabilities;
  }
  return {
    qi2: { mode: "none", protocols: [], allowDisable: false },
    supportsTempModelQuery: false,
    historyMinTimestamp: 0,
    crcExempt: false,
    locksInitialHelloTimestamp: false,
    requiresFirstTimeWirelessWake: false,
    supportsHistory: true,
    maxCells: DEFAULT_MAX_CELLS,
    supportedCommands: BASE_COMMANDS,
  };
}

export function getVisibleModels(): PowerBankModelConfig[] {
  return VISIBLE_MODELS;
}

export function getQi2ModelGroups(): {
  supported: PowerBankModelConfig[];
  experimental: PowerBankModelConfig[];
  unsupportedFirmware: PowerBankModelConfig[];
} {
  return QI2_MODEL_GROUPS;
}
