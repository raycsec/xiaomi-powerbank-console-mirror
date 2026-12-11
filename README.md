# Xiaomi Power Bank Console Mirror (MPP 25W Control)

[English](README.md) | [简体中文](README_ZH.md)

An unofficial mirror of the Xiaomi Power Bank WebHID console providing MPP 25W wireless fast-charging enable/disable control across encrypted and plaintext USB HID protocols, live battery diagnostics, and a standalone verification page for WPB0525S.

- Live Site: https://mirror-mieco.raycsec.com/
- Architecture: React 18 + TypeScript + Vite 6 frontend, modular Cloudflare Worker, R2 static asset hosting, optional D1 session persistence
- Browser Requirement: Desktop Chromium browsers with WebHID support (Chrome, Edge, Opera, Brave, Vivaldi, Arc)

> Disclaimer: This repository is not an official Xiaomi project and has no affiliation with or authorization from Xiaomi Corporation. Provided strictly for learning and technical research.

## Core Capabilities

- **Native MPP 25W Control**:
  - Unified session-latched AES-128-CCM encrypted configuration for `WPB0525S`, `WPB1026S`, and `WPB1025`.
  - Dual encrypted and plaintext protocol fallback chains for `WPB1025S` and `WPB1025` hardware batches.
  - Device status verification ensuring state consistency before reporting completion.
- **Web HID Pause-Charge Mode**:
  - Enabled by default to pause background polling and periodic heartbeats after initial device snapshot, keeping the USB HID bus idle while monitoring USB power state (`0x10` / `0x11` `chargeState`).
  - C-to-C cables work directly on ports without USB charging input; suggests trying another port or an A-to-C cable if USB power flow is active.
- **HID Protocol & Session Resilience**:
  - Automatic session recovery for authorized opened WebHID devices on page entry and visibility-based foreground heartbeat keepalive (>30s stale threshold when background polling is active).
  - Disconnect confirmation dialog awaiting firmware `0x05 -> 0x15` USB exit acknowledgement before closing the handle.
  - Firmware CRC-8 defect exemption for `WPB1007ZX` (`modelId = 11`) and 1-byte sliding-window frame resynchronization for oversized (`payloadLength > 60`) or corrupted frames.
- **Live Battery & Cell Diagnostics**:
  - Real-time state-of-charge, battery health, cycle count, and per-cell voltage/temperature telemetry across all 26 Xiaomi WebHID power bank configurations (24 firmware Model IDs).
  - Per-cell automatic retry on `0x04 -> 0x14` GB cell identity reads, 30 / 32 / 34-byte trailing-bytes compatibility, and `-R-` repurposing flag, checksum, and custom segment decoding.
  - Automatic `0x08 -> 0x18` cell model and temperature protection threshold (`LTT` / `HTT`) query for `modelId > 15` devices with dynamic primary cell-model source selection.
  - Auto-refreshing borderless scrollable protection event history without pagination.
- **Standalone Verification & Compatibility Tools**:
  - `/0525s-test`: One-shot enable, disable, status check, and local JSON diagnostic export driven by hot-updatable `public/0525s-test-pack.js`.
  - `/supportqi2`: Supported model matrix and dual-protocol compatibility polling tool.
- **Zero Device Telemetry**:
  - All USB HID communication runs locally inside the browser via WebHID. No device serial numbers, battery metrics, or communication logs are uploaded.

## MPP 25W Supported Models

| Model | Product Name | Firmware Model ID | USB-C Port | Status | Protocol & Notes |
| --- | --- | --- | --- | --- | --- |
| `WPB0525S` | Xiaomi UltraThin Magnetic Power Bank 5000 25W | `10` | `C1` | Supported | Session-encrypted (`0xE6`); first-time activation requires charging-paused state while magnetically attached to a phone with wireless charging active (try another port or an A-to-C cable if power flow is active); subsequent toggles work directly |
| `WPB1026S` | Xiaomi UltraThin Magnetic Power Bank 10000 25W | `16` | `C1` | Supported | Session-encrypted (`0xE6`); C-to-C works on ports without USB charging input; try another port or an A-to-C cable if power flow is active |
| `WPB1025S` | Xiaomi UltraThin Magnetic Power Bank 10000 25W | `9`, `19` | `C1` | Supported | Plaintext (`0x06`) primary with automatic fallback to session-encrypted (`0xE6`) across firmware batches |
| `WPB1025` | Xiaomi Magnetic Power Bank 10000 25W (Integrated Cable) 2027 | `12` | `C2` | Supported | Session-encrypted (`0xE6`) primary with automatic fallback to plaintext (`0x06`) across firmware batches |

All other WebHID-capable Xiaomi power bank models (`PB1067MI`, `P15`, `P17`, `PB2020`, `PB2021`, `PB2045MI`, `PB2067MI`, `P25`, `NPB1055R`, `AC1067`, `WPB1007ZX`, `X005`–`X010`, 26 configurations across 24 firmware Model IDs) are supported for battery telemetry, per-cell diagnostics, and protection fault history.

## USB HID Command Reference

All frames use header `0xA5`, 1-byte opcode, 1-byte payload length, variable payload, and trailing CRC-8 (polynomial `0x07`):

| Request | Response | Description |
| --- | --- | --- |
| `0x00` | `0x10` / `0xFE` | Handshake and heartbeat keepalive; reads `modelId`, raw serial bytes, and charge state |
| `0x01` | `0x11` | Pack SoC, health, cycle count, voltage, current, temperature, topology, and fault count |
| `0x02` | `0x12` | Per-cell voltage, current, and NTC sensor temperature telemetry |
| `0x03` | `0x13` | Historical protection event batches (up to 7 records per query) |
| `0x04` | `0x14` | Per-cell GB 24/28-character identity code (30/32/34-byte tolerance and auto-retry) |
| `0x05` | `0x15` | Exit USB communication mode with firmware status acknowledgement |
| `0x06` | `0x16` | Plaintext MPP 25W wireless fast-charging enable/disable |
| `0x07` | `0x17` | Read back current MPP 25W wireless fast-charging state |
| `0x08` | `0x18` | Firmware cell model string and `LTT` / `HTT` protection thresholds (`modelId > 15`) |
| `0xE6` | `0xF6` | Session-bound AES-128-CCM encrypted MPP 25W enable/disable |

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
docs/
  assets/
    sponsor-qr.jpg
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

## Sponsor

If this project has been helpful to you, feel free to buy me a coffee.

![Sponsor QR](docs/assets/sponsor-qr.jpg)

## Credits

- Xiaomi official frontend (`powerbank.mieco.net`): original page layout, base USB HID protocol framing, visual style, and model specifications. All trademarks and copyrights belong to Xiaomi Corporation.

If you are a rights holder and believe any material in this repository should be removed or adjusted, please open an issue.

## License

Released under the [MIT License](LICENSE).
