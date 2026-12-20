# AJAZZ AK650 Config

Unofficial WebHID tool for the **AJAZZ AK650** (SONiX `0x0C45:0x8009`).

## Features

- Connect over USB-C (wired mode)
- Sync date/time to the TFT clock
- Optional hourly auto-resync while the tab is open
- Sleep timeout: Never, 1, 5 or 30 minutes (the only values the AK820-family firmware defines)
- Key remapping editor (base + Fn layer, saved in the browser, JSON import/export). Experimental "Write to keyboard" using the AK820-family keymap commands (same SONiX chip and IDs); the keyboard has no keymap read-back, so the browser copy is the source of truth.

GIF / custom image upload is not implemented yet (needs Windows-app USB capture on the `0xFF68` data pipe).

## Requirements

- Chromium browser (Chrome, Edge, Brave)
- Keyboard in **wired USB** mode (not Bluetooth / 2.4 GHz)
- `http://localhost` or HTTPS

## Run

```sh
npm install
npm run dev
```

Open the printed localhost URL in Chrome, click **Connect**, pick the AK650, then **Sync time**. Switch the TFT to the clock face to verify.
