# 小米移动电源控制台 · 镜像版（Qi2.2 开关）

[English](README.md) | [简体中文](README_ZH.md)

基于小米移动电源 WebHID 详情页构建的非官方镜像控制台，提供跨明文与加密协议的 Qi2.2 无线快充开启与关闭、电池与电芯状态检测，以及 WPB0525S 独立验证页。

- 在线站点：https://mirror-mieco.raycsec.com/
- 技术架构：React 18 + TypeScript + Vite 6 前端，模块化 Cloudflare Worker，R2 同源静态资源托管，可选 D1 会话存储
- 浏览器要求：支持 WebHID 的桌面端 Chromium 内核浏览器（Chrome、Edge、Opera、Brave、Vivaldi、Arc）

> 免责声明：本仓库不是小米官方项目，与小米公司无任何隶属或授权关系，仅供技术学习与研究。

## 核心特性

- **原生 Qi2.2 开关控制**：
  - `WPB0525S` 与 `WPB1026S` 统一复用会话级 AES-128-CCM 加密配置协议。
  - `WPB1025S` 同时支持明文协议与加密协议自动回退，兼容新旧固件批次。
  - 每次写入后执行设备状态校验，确认目标状态生效后返回结果。
- **Web HID暂停充电模式**：
  - 默认开启，完成初始设备快照读取后自动暂停后台定时轮询与周期心跳帧，保持 USB HID 总线静默并实时检测充放电状态（`0x10` / `0x11` `chargeState`）。
  - 配合 USB-A 转 USB-C 数据线可避免 C 转 C 双角色端口触发反向供电。
- **独立验证与兼容测试工具**：
  - `/0525s-test`：基于可独立热更新的 `public/0525s-test-pack.js` 提供单次连接开启、关闭、仅读取状态与本地 JSON 诊断导出。
  - `/supportqi2`：展示支持机型分组，并提供加密与明文双协议自动轮询测试。
- **电池与电芯实时诊断**：
  - 支持电量、健康度、循环次数、单节电芯电压与测温点、国标电芯厂商与型号编码解析，以及历史保护事件解码。
- **零设备数据上传**：
  - 所有 USB HID 通信均在浏览器本地通过 WebHID 完成，不上传任何设备序列号、电池参数或通信日志。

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

## 致谢与声明

- 小米官方前端（`powerbank.mieco.net`）：原始页面布局、基础 USB HID 帧协议、界面视觉与机型参数来源。相关商标与版权归小米公司所有。
- `yunhaocloud-collab/xiaomi-powerbank-console-WPB1026S`：`WPB1026S` 加密设置帧格式公开参考实现。

若您是相关权利人并认为本仓库包含不宜公开的内容，请通过 Issue 联系处理。

## 开源许可

基于 [MIT License](LICENSE) 开源。
