# Xiaomi Power Bank Console Mirror (Qi2.2 Control)

[English](README.md) | [简体中文](README_ZH.md)

An unofficial mirror of the Xiaomi Power Bank WebHID console providing Qi2.2 wireless fast-charging enable/disable control across encrypted and plaintext USB HID protocols, live battery diagnostics, and a standalone verification page for WPB0525S.

- Live Site: https://mirror-mieco.raycsec.com/
- Architecture: React 18 + TypeScript + Vite 6 frontend, modular Cloudflare Worker, R2 static asset hosting, optional D1 session persistence
- Browser Requirement: Desktop Chromium browsers with WebHID support (Chrome, Edge, Opera, Brave, Vivaldi, Arc)

> Disclaimer: This repository is not an official Xiaomi project and has no affiliation with or authorization from Xiaomi Corporation. Provided strictly for learning and technical research.

## Core Capabilities

- **Native Qi2.2 Control**:
  - Unified session-latched AES-128-CCM encrypted configuration for `WPB0525S` and `WPB1026S`.
  - Dual plaintext and encrypted protocol fallback chain for `WPB1025S` hardware batches.
  - Device status verification ensuring state consistency before reporting completion.
- **Web HID Pause-Charge Mode**:
  - Enabled by default to pause background polling and periodic heartbeats after initial device snapshot, keeping the USB HID bus idle while monitoring USB power state (`0x10` / `0x11` `chargeState`).
  - Recommends a USB-A to USB-C data cable to avoid USB-C DRP reverse power delivery during configuration.
- **Standalone Verification & Compatibility Tools**:
  - `/0525s-test`: One-shot enable, disable, status check, and local JSON diagnostic export driven by hot-updatable `public/0525s-test-pack.js`.
  - `/supportqi2`: Supported model matrix and dual-protocol compatibility polling tool.
- **Live Battery & Cell Diagnostics**:
  - Real-time state-of-charge, battery health, cycle count, per-cell voltages and temperatures, GB cell manufacturer/model decoding, and historical protection event decoding.
- **Zero Device Telemetry**:
  - All USB HID communication runs locally inside the browser via WebHID. No device serial numbers, battery metrics, or communication logs are uploaded.

## Project Layout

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

## Development & Verification

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Deployment

1. Prepare a Cloudflare account with an R2 bucket (`XIAOMI_MIRROR`) and optionally a D1 database (`DB`) for multi-isolate consent session persistence.
2. Configure Worker secrets `SECRET_KEY` and `AGREE_SECRET_KEY`.
3. Upload static assets and deploy the Worker:

```bash
CF_API_TOKEN=<token> node deploy/upload-assets.mjs <accountId>
CF_API_TOKEN=<token> node deploy/deploy.mjs <accountId> [d1DatabaseId]
```

4. Hot-update `public/0525s-test-pack.js` independently without rebuilding the frontend:

```bash
CF_API_TOKEN=<token> node deploy/upload-test-pack.mjs <accountId>
```

## Credits

- Xiaomi official frontend (`powerbank.mieco.net`): original page layout, base USB HID protocol framing, visual style, and model specifications. All trademarks and copyrights belong to Xiaomi Corporation.
- `yunhaocloud-collab/xiaomi-powerbank-console-WPB1026S`: public reference for `WPB1026S` encrypted configuration framing.

If you are a rights holder and believe any material in this repository should be removed or adjusted, please open an issue.

## License

Released under the [MIT License](LICENSE).
