# 小米移动电源控制台 · 镜像版（MPP 25W 开关）

[English](README.md) | [简体中文](README_ZH.md)

基于小米移动电源 WebHID 详情页构建的非官方镜像控制台，提供跨明文与加密协议的 MPP 25W 无线快充开启与关闭、电池与电芯状态检测，以及 WPB0525S 独立验证页。

- 在线站点：https://mirror-mieco.raycsec.com/
- 技术架构：React 18 + TypeScript + Vite 6 前端，模块化 Cloudflare Worker，R2 同源静态资源托管，可选 D1 会话存储
- 浏览器要求：支持 WebHID 的桌面端 Chromium 内核浏览器（Chrome、Edge、Opera、Brave、Vivaldi、Arc）

> 免责声明：本仓库不是小米官方项目，与小米公司无任何隶属或授权关系，仅供技术学习与研究。

## 核心特性

- **原生 MPP 25W 开关控制**：
  - `WPB0525S`、`WPB1026S` 与 `WPB1025` 统一复用会话级 AES-128-CCM 加密配置协议。
  - `WPB1025S` 与 `WPB1025` 同时支持明文协议与加密协议自动回退，兼容新旧固件批次。
  - 每次写入后执行设备状态校验，确认目标状态生效后返回结果。
- **Web HID暂停充电模式**：
  - 默认开启，完成初始设备快照读取后自动暂停后台定时轮询与周期心跳帧，保持 USB HID 总线静默并实时检测充放电状态（`0x10` / `0x11` `chargeState`）。
  - 无 USB 输入的设备可直连 C 转 C 数据线；在支持 USB 输入的端口若触发充放电，建议更换接口尝试或使用 A 转 C 线。
- **HID 协议与连接可靠性**：
  - 支持已授权且已打开 WebHID 设备的进入页面自动恢复，以及后台标签页切回前台超 30 秒的心跳保活（非暂停充电模式下）。
  - 断开连接前执行二次确认并等待 `0x05 -> 0x15` 固件退出通信应答后关闭句柄。
  - 针对 `WPB1007ZX`（`modelId = 11`）提供固件 CRC-8 缺陷豁免，并对超长帧（`payloadLength > 60`）与校验失败帧执行单字节滑窗重同步。
- **电池与电芯实时诊断**：
  - 支持全部 26 款小米 WebHID 移动电源型号与端口配置（覆盖 24 个固件 Model ID）的电量、健康度、循环次数、单节电芯电压与测温点解析。
  - `0x04 -> 0x14` 国标电芯编码支持单节失败自动重试、30 / 32 / 34 字节尾部冗余字节兼容，以及梯次利用 `-R-`、校验位与流水段解析。
  - `modelId > 15` 机型自动查询 `0x08 -> 0x18` 电芯型号及高低温保护阈值（`LTT` / `HTT`），并按 `modelId` 自动切换电芯型号主数据源。
  - 历史保护事件采用自动批量拉取与无边框可滚动列表展示。
- **独立验证与兼容测试工具**：
  - `/0525s-test`：基于可独立热更新的 `public/0525s-test-pack.js` 提供单次连接开启、关闭、仅读取状态与本地 JSON 诊断导出。
  - `/supportqi2`：展示支持机型分组，并提供加密与明文双协议自动轮询测试。
- **零设备数据上传**：
  - 所有 USB HID 通信均在浏览器本地通过 WebHID 完成，不上传任何设备序列号、电池参数或通信日志。

## 支持开启 MPP 25W 的机型列表

| 型号 | 产品名称 | 固件 Model ID | 指定 USB-C 口 | 支持状态 | 写入协议与注意事项 |
| --- | --- | --- | --- | --- | --- |
| `WPB0525S` | 小米金沙江充电宝 超薄磁吸 5000 27W | `10` | `C1` | 已支持 | 会话加密协议（`0xE6`）；首次开启需处于暂停充电状态并将充电宝磁吸到手机上开启无线充电（若检测到充放电建议更换接口尝试或使用 A 转 C 线），后续开关无需磁吸 |
| `WPB1026S` | 小米金沙江充电宝 超薄磁吸 10000 45W | `16` | `C1` | 已支持 | 会话加密协议（`0xE6`）；无 USB 输入的接口可直连 C 转 C；若检测到充放电建议更换接口尝试或使用 A 转 C 线 |
| `WPB1025S` | 小米金沙江充电宝 超薄磁吸 10000 45W | `9`、`19` | `C1` | 已支持 | 明文协议（`0x06`）优先，自动回退会话加密协议（`0xE6`），兼容新旧固件批次 |
| `WPB1025` | 小米充电宝 磁吸自带线 10000 45W | `12` | `C2` | 已支持 | 会话加密协议（`0xE6`）优先，自动回退明文协议（`0x06`），兼容不同固件批次 |

除上述支持 MPP 25W 无线快充开关的磁吸型号外，其余支持 WebHID 的小米移动电源（如 `PB1067MI`、`P15`、`P17`、`PB2020`、`PB2021`、`PB2045MI`、`PB2067MI`、`P25`、`NPB1055R`、`AC1067`、`WPB1007ZX`、`X005`–`X010` 等共 26 款型号与端口配置，覆盖 24 个固件 Model ID）均可正常连接读取电池信息、分电芯参数与历史异常记录。

## USB HID 协议指令一览

所有数据帧均采用 `0xA5` 帧头、1 字节指令码、1 字节载荷长度、变长载荷与末尾 CRC-8（多项式 `0x07`）校验：

| 请求指令 | 响应指令 | 功能说明 |
| --- | --- | --- |
| `0x00` | `0x10` / `0xFE` | 设备握手与周期心跳保活，读取 `modelId`、原始序列号与充放电状态 |
| `0x01` | `0x11` | 读取整包电量、健康度、循环次数、总电压、电流、温度、串并联拓扑与历史异常总数 |
| `0x02` | `0x12` | 按电芯节数批量读取单节电芯电压、电流与测温点温度 |
| `0x03` | `0x13` | 按起止序号批量读取历史保护事件记录（每批最多 7 条） |
| `0x04` | `0x14` | 按节读取国标 24/28 位电芯编码（兼容 30/32/34 字节回包与单节失败自动重试） |
| `0x05` | `0x15` | 通知固件退出 USB 数据传输模式并等待应答确认 |
| `0x06` | `0x16` | 明文协议开启或关闭 MPP 25W 无线快充 |
| `0x07` | `0x17` | 查询当前 MPP 25W 无线快充使能状态 |
| `0x08` | `0x18` | 读取固件电芯型号字符串与高低温保护阈值（`modelId > 15` 自动启用） |
| `0xE6` | `0xF6` | 会话级 AES-128-CCM 加密协议开启或关闭 MPP 25W 无线快充 |

## 目录结构

```text
src/
  config/
    models.ts
    version.ts
  protocol/
    constants.ts
    codec.ts
    decoders.ts
    aesCcm.ts
    qi2Crypto.ts
    qi2Strategies.ts
    cellIdentity.ts
  hid/
    HidClient.ts
    WebHidTransport.ts
    MockHidTransport.ts
    browserSupport.ts
  hooks/
    usePowerBank.ts
  services/
    wpb0525sPack.ts
  components/
    DevicePanel.tsx
    Qi2Card.tsx
    ModelsPage.tsx
    SupportQi2Page.tsx
    Wpb0525sTestPage.tsx
    ExceptionGuidePage.tsx
    BrowserGate.tsx
  i18n/
    index.ts
    locales/
  styles/
    mirror.css
worker/
  index.js
  api.js
  consentPage.js
  crypto.js
public/
  0525s-test-pack.js
deploy/
  deploy.mjs
  upload-assets.mjs
  upload-test-pack.mjs
  wrangler.toml
docs/
  assets/
    sponsor-qr.jpg
tests/
```

## 本地开发与校验

```bash
npm install
npm run typecheck
npm test
npm run build
```

## 部署说明

1. 准备 Cloudflare 账号、R2 存储桶（绑定名 `XIAOMI_MIRROR`），以及可选的 D1 数据库（绑定名 `DB`，用于跨边缘实例持久化同意书会话）。
2. 为 Worker 配置环境变量密钥 `SECRET_KEY` 与 `AGREE_SECRET_KEY`。
3. 构建并部署静态资源与 Worker：

```bash
CF_API_TOKEN=<token> node deploy/upload-assets.mjs <accountId>
CF_API_TOKEN=<token> node deploy/deploy.mjs <accountId> [d1DatabaseId]
```

4. 单独热更新 `public/0525s-test-pack.js`（无需重新构建前端）：

```bash
CF_API_TOKEN=<token> node deploy/upload-test-pack.mjs <accountId>
```

## 赞赏支持

如果这个项目对你有帮助，欢迎请作者喝杯咖啡。

![赞赏码](docs/assets/sponsor-qr.jpg)

## 致谢与声明

- 小米官方前端（`powerbank.mieco.net`）：原始页面布局、基础 USB HID 帧协议、界面视觉与机型参数来源。相关商标与版权归小米公司所有。

若您是相关权利人并认为本仓库包含不宜公开的内容，请通过 Issue 联系处理。

## 开源许可

基于 [MIT License](LICENSE) 开源。
