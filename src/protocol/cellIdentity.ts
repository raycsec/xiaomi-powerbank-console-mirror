export const ENTERPRISE_NAMES_ZH: Record<string, string> = {
  ATLN: "宁德新能源科技有限公司",
  ATLD: "东莞新能源科技有限公司",
  BAKB: "郑州比克电池有限公司",
  BYDL: "上海比亚迪有限公司",
  LSDC: "天津力神电池股份有限公司",
  LSJY: "天津力神聚元新能源科技有限公司",
  LSSZ: "力神电池（苏州）有限公司",
  SSTB: "三星（天津）电池有限公司",
  EVE4: "荆门亿纬创能锂电池有限公司",
  EVE1: "惠州亿纬锂能股份有限公司",
  LWN3: "浙江锂威能源科技有限公司",
  LWN2: "惠州锂威新能源科技有限公司",
  LWN1: "东莞锂威能源科技有限公司",
  VKDG: "东莞维科电池有限公司",
  AMP1: "厦门新能安科技有限公司",
  GPHN: "河南省鹏辉电源有限公司",
  PHGZ: "广州鹏辉能源科技股份有限公司",
  GDHP: "广东省豪鹏新能源科技有限公司",
  HPTG: "深圳市豪鹏科技股份有限公司",
  HZHP: "惠州市豪鹏科技有限公司",
  GYZ1: "珠海冠宇电池股份有限公司",
  GYZ2: "珠海冠宇电源有限公司",
  GYC1: "重庆冠宇电池有限公司",
  GFC1: "惠州赣锋锂电科技有限公司",
  GFDZ: "新余赣锋电子有限公司",
};

export const ENTERPRISE_NAMES_EN: Record<string, string> = {
  ATLN: "Ningde Amperex Technology Limited",
  ATLD: "Dongguan Amperex Technology Limited",
  BAKB: "Zhengzhou BAK Battery Co., Ltd.",
  BYDL: "Shanghai BYD Co., Ltd.",
  LSDC: "Tianjin Lishen Battery Joint-Stock Co., Ltd.",
  LSJY: "Tianjin Lishen Juyuan New Energy Technology Co., Ltd.",
  LSSZ: "Lishen Battery (Suzhou) Co., Ltd.",
  SSTB: "Samsung SDI (Tianjin) Battery Co., Ltd.",
  EVE4: "Jingmen EVE Power Co., Ltd.",
  EVE1: "EVE Energy Co., Ltd.",
  LWN3: "Zhejiang Liwinon Energy Technology Co., Ltd.",
  LWN2: "Huizhou Liwinon New Energy Technology Co., Ltd.",
  LWN1: "Dongguan Liwinon Energy Technology Co., Ltd.",
  VKDG: "Dongguan Veken Battery Co., Ltd.",
  AMP1: "Xiamen Ampace Technology Limited",
  GPHN: "Henan Great Power Energy Co., Ltd.",
  PHGZ: "Guangzhou Great Power Energy & Technology Co., Ltd.",
  GDHP: "Guangdong Highpower New Energy Technology Co., Ltd.",
  HPTG: "Shenzhen Highpower Technology Co., Ltd.",
  HZHP: "Huizhou Highpower Technology Co., Ltd.",
  GYZ1: "Zhuhai CosMX Battery Co., Ltd.",
  GYZ2: "Zhuhai CosMX Power Co., Ltd.",
  GYC1: "Chongqing CosMX Battery Co., Ltd.",
  GFC1: "Huizhou Ganfeng LiEnergy Technology Co., Ltd.",
  GFDZ: "Xinyu Ganfeng Electronics Co., Ltd.",
};

export const PRODUCT_TYPE_MAP: Record<string, string> = {
  C: "单体电池",
  A: "消费型电池模块",
  B: "消费型电池包",
  D: "消费型电池系统",
  M: "大动力型电池模块",
  P: "大动力型电池包",
  S: "大动力型电池系统",
  E: "小动力型电池模块",
  F: "小动力型电池包",
  G: "小动力型电池系统",
  H: "储能型电池模块",
  J: "储能型电池簇",
  K: "储能型电池系统",
};

export const BATTERY_CHEMISTRY_MAP: Record<string, string> = {
  A: "磷酸锰铁锂电池",
  B: "磷酸亚铁锂电池",
  C: "锰酸锂电池",
  D: "钴酸锂电池",
  E: "镍钴锰三元电池",
  F: "镍钴铝三元电池",
  G: "钛酸锂电池",
  Z: "其他类电池",
};

export const MI_CODE_TABLE: Record<string, { supplier: string; cellModel: string; projects: string[] }> = {
  ADA: { supplier: "ATL", cellModel: "995662B", projects: ["P15"] },
  DAA: { supplier: "ATL", cellModel: "995662B", projects: ["P15"] },
  HDA: { supplier: "ATL", cellModel: "995662B", projects: ["P15"] },
  HAD: { supplier: "ATL", cellModel: "995662N", projects: ["P17"] },
  HJP: { supplier: "ATL", cellModel: "995662N", projects: ["P17"] },
  HJQ: { supplier: "ATL", cellModel: "436678N", projects: ["WPB0525S", "WPB1026S"] },
  D9A: { supplier: "ATL", cellModel: "436678B", projects: ["WPB0525S", "WPB1026S"] },
  HD9: { supplier: "ATL", cellModel: "436678B", projects: ["WPB0525S", "WPB1026S"] },
  GWS: { supplier: "ATL", cellModel: "606072G", projects: ["WPB1007ZX"] },
  WSA: { supplier: "ATL", cellModel: "606072G", projects: ["WPB1007ZX"] },
  E7A: { supplier: "ATL", cellModel: "605463", projects: ["PB1067MI"] },
  HE7: { supplier: "ATL", cellModel: "605463", projects: ["PB1067MI"] },
  DLA: { supplier: "ATL", cellModel: "636078", projects: ["WPB1025"] },
  HDL: { supplier: "ATL", cellModel: "636078", projects: ["WPB1025"] },
  T01: { supplier: "力神", cellModel: "SP626078SF", projects: ["WPB1025"] },
  T03: { supplier: "力神", cellModel: "SP786288SF", projects: ["PB2067MI"] },
  T04: { supplier: "力神", cellModel: "SP995662SF", projects: ["P15"] },
  T07: { supplier: "力神", cellModel: "SP126280SX", projects: ["PB2020", "PB2045MI"] },
  T11: { supplier: "力神", cellModel: "SP753968SI", projects: ["AC1067", "NPB1055R"] },
  T12: { supplier: "力神", cellModel: "SP605463SC", projects: ["PB1067MI"] },
  T21: { supplier: "力神", cellModel: "SP436678SQ", projects: ["WPB1026S"] },
  T22: { supplier: "力神", cellModel: "SP446578SQ", projects: ["WPB1026S"] },
  AA9: { supplier: "锂威", cellModel: "C16280B", projects: ["PB2020", "PB2045MI"] },
  AF7: { supplier: "锂威", cellModel: "C16280BA", projects: ["PB2021", "PB2045MI"] },
  AB1: { supplier: "锂威", cellModel: "786288", projects: ["PB2067MI"] },
  AC9: { supplier: "锂威", cellModel: "584592", projects: ["P25"] },
  MIF: { supplier: "锂威", cellModel: "C16280B", projects: ["PB2020", "PB2045MI"] },
  MLE: { supplier: "锂威", cellModel: "786288", projects: ["PB2067MI"] },
  LVD: { supplier: "锂威", cellModel: "786288", projects: ["PB2067MI"] },
  LVE: { supplier: "锂威", cellModel: "786288", projects: ["PB2067MI"] },
  MFH: { supplier: "锂威", cellModel: "584592", projects: ["P25"] },
  HEC: { supplier: "锂威", cellModel: "584592", projects: ["P25"] },
  MAI: { supplier: "锂威", cellModel: "753968", projects: ["AC1067", "NPB1055R"] },
  AC8: { supplier: "锂威", cellModel: "753968", projects: ["AC1067", "NPB1055R"] },
  MAG: { supplier: "锂威", cellModel: "753968", projects: ["AC1067"] },
};

const YEAR_SEQ = "FGHJKLMNPRSTVWXY123456789ABCDE";
const MONTH_SEQ = "123456789ABC";
const DAY_SEQ = "123456789ABCDEFGHJKLMNPRSTVWXY0";

export interface ParsedBatteryId {
  raw: string;
  fixed: {
    enterpriseCode: string;
    assemblyFactory: string;
    assemblyFactoryEn: string;
    productType: string;
    batteryType: string;
    productionDate: string;
  };
  repurposing: boolean;
  ladderCode: string;
  checksum: string;
  miCode: string;
  customCode: string;
  compositeKey: string;
  miCodeInfo: {
    project: string;
    supplier: string;
    cellModel: string;
  };
}

export function usesMiCodeForCellModel(modelId: number | null | undefined): boolean {
  return typeof modelId === "number" && modelId >= 1 && modelId <= 15;
}

export function shouldQueryTempModel(
  modelId: number | null | undefined,
  supportsFlag = false,
): boolean {
  return (typeof modelId === "number" && modelId > 15) || Boolean(supportsFlag);
}

export function resolvePrimaryCellModel(
  modelId: number | null | undefined,
  parsed: ParsedBatteryId | null | undefined,
  tempModel: { success?: boolean; batteryModel?: string } | null | undefined,
): string {
  const fromMiCode =
    parsed?.miCodeInfo?.cellModel && parsed.miCodeInfo.cellModel !== "--"
      ? parsed.miCodeInfo.cellModel
      : "";
  const fromTempCmd =
    tempModel?.success && tempModel.batteryModel ? tempModel.batteryModel.trim() : "";
  if (usesMiCodeForCellModel(modelId)) {
    return fromMiCode || fromTempCmd || "--";
  }
  return fromTempCmd || fromMiCode || "--";
}

export function parseBatteryIdString(rawId: string): ParsedBatteryId | null {
  if (!rawId || typeof rawId !== "string") return null;
  const cleaned = rawId.replace(/\s+/g, "");
  if (cleaned.length < 9) return null;

  const fixedPart = cleaned.slice(0, 9);
  const tailRaw = cleaned.slice(9);
  let repurposing = false;
  let ladderCode = "";
  let body = tailRaw;

  if (tailRaw.startsWith("-R-")) {
    repurposing = true;
    ladderCode = "-R";
    body = tailRaw.slice(3);
  } else if (tailRaw.startsWith("R-")) {
    repurposing = true;
    ladderCode = "-R";
    body = tailRaw.slice(2);
  } else if (tailRaw.startsWith("-")) {
    body = tailRaw.slice(1);
  } else if (tailRaw.length > 0) {
    body = tailRaw.slice(1);
  }

  const enterpriseCode = fixedPart.slice(0, 4);
  const productTypeCode = fixedPart[4];
  const chemistryCode = fixedPart[5];
  const yIdx = YEAR_SEQ.indexOf(fixedPart[6]);
  const mIdx = MONTH_SEQ.indexOf(fixedPart[7]);
  const dIdx = DAY_SEQ.indexOf(fixedPart[8]);
  const productionDate =
    yIdx >= 0 && mIdx >= 0 && dIdx >= 0
      ? `${2025 + yIdx}-${String(mIdx + 1).padStart(2, "0")}-${String(dIdx + 1).padStart(2, "0")}`
      : "--";

  const checksum = body.length >= 1 ? body[0] : "";
  const miCode = body.length >= 4 ? body.slice(1, 4) : "";
  const customCode = body.length > 4 ? body.slice(4) : "";
  const entry = MI_CODE_TABLE[miCode] || null;
  const miCodeInfo = entry
    ? { project: entry.projects.join("/"), supplier: entry.supplier, cellModel: entry.cellModel }
    : { project: "--", supplier: "--", cellModel: "--" };

  return {
    raw: rawId,
    fixed: {
      enterpriseCode,
      assemblyFactory: ENTERPRISE_NAMES_ZH[enterpriseCode] || enterpriseCode || "--",
      assemblyFactoryEn: ENTERPRISE_NAMES_EN[enterpriseCode] || enterpriseCode || "--",
      productType: PRODUCT_TYPE_MAP[productTypeCode] || "--",
      batteryType: BATTERY_CHEMISTRY_MAP[chemistryCode] || "--",
      productionDate,
    },
    repurposing,
    ladderCode: ladderCode || "--",
    checksum,
    miCode,
    customCode,
    compositeKey: `${enterpriseCode}${miCode}`,
    miCodeInfo,
  };
}
