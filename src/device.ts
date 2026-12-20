import {
  CONTROL_USAGE,
  CONTROL_USAGE_PAGE,
  DATA_USAGE,
  DATA_USAGE_PAGE,
  PRODUCT_ID,
  VENDOR_ID,
  configureSleepPacket,
  configureTimePacket,
  resetStatePacket,
  savePacket,
  sleepDataPacket,
  timeDataPacket,
  KEYMAP_PROTOCOL_KNOWN,
  CMD_COMMIT,
  CMD_FINISH,
  CMD_KEYMAP_BASE,
  CMD_KEYMAP_FN,
  CMD_START,
  KEYMAP_BLOCKS,
  PACKET_LENGTH,
  controlPacket,
  hex,
  keymapBank,
  probeBank,
} from './protocol'
import type { SettingsLayout } from './protocol'
import type { Keymap } from './keymap'

const REPORT_ID = 0x00
const USB_PROCESSING_MS = 40

let device: HIDDevice | null = null

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const isWebHIDSupported = () =>
  typeof navigator !== 'undefined' && 'hid' in navigator

export const isConnected = () => !!device?.opened

export const getDevice = () => device

function hasControlCollection(d: HIDDevice): boolean {
  return d.collections.some(
    (c) => c.usagePage === CONTROL_USAGE_PAGE && c.usage === CONTROL_USAGE,
  )
}

function hasDataCollection(d: HIDDevice): boolean {
  return d.collections.some(
    (c) => c.usagePage === DATA_USAGE_PAGE && c.usage === DATA_USAGE,
  )
}

export function describeDevice(d: HIDDevice): string {
  const name = d.productName || 'AJAZZ AK650'
  const id = `${d.vendorId.toString(16).padStart(4, '0')}:${d.productId
    .toString(16)
    .padStart(4, '0')}`
  const pages = d.collections
    .map((c) => `0x${(c.usagePage ?? 0).toString(16)}:0x${(c.usage ?? 0).toString(16)}`)
    .join(', ')
  return `${name} (${id}) [${pages || 'no collections'}]`
}

export function summarizeDevices(devices: HIDDevice[]): string {
  if (!devices.length) return '(none)'
  return devices.map((d, i) => `${i + 1}. ${describeDevice(d)}`).join('\n')
}

/** Prefer the 0xFF13 control interface; fall back to any granted device. */
export function pickControlDevice(devices: HIDDevice[]): HIDDevice | null {
  return (
    devices.find(hasControlCollection) ??
    devices.find((d) => d.vendorId === VENDOR_ID && d.productId === PRODUCT_ID) ??
    devices[0] ??
    null
  )
}

export type ConnectOptions = {
  /** Empty Chrome filter list — shows every HID device Chrome will expose. */
  showAll?: boolean
}

export async function connect(options: ConnectOptions = {}): Promise<HIDDevice> {
  if (!isWebHIDSupported()) {
    throw new Error(
      'WebHID unavailable. Use Chrome/Edge/Brave on http://localhost or HTTPS.',
    )
  }

  // Narrow filters first: Chrome blocks keyboard/mouse collections, so asking
  // for the vendor pages avoids an empty-looking picker on macOS.
  const filters: HIDDeviceFilter[] = options.showAll
    ? []
    : [
        {
          vendorId: VENDOR_ID,
          productId: PRODUCT_ID,
          usagePage: CONTROL_USAGE_PAGE,
          usage: CONTROL_USAGE,
        },
        {
          vendorId: VENDOR_ID,
          productId: PRODUCT_ID,
          usagePage: DATA_USAGE_PAGE,
          usage: DATA_USAGE,
        },
        { vendorId: VENDOR_ID, productId: PRODUCT_ID },
        { vendorId: VENDOR_ID },
      ]

  const devices = await navigator.hid.requestDevice({ filters })

  if (!devices.length) {
    throw new Error(
      options.showAll
        ? 'Nothing selected (dialog cancelled or Chrome exposed no HID devices).'
        : 'Nothing selected. Try “Show all HID devices”, keep the board in wired USB mode, and pick the AJAZZ entry that is not the plain keyboard.',
    )
  }

  const chosen = pickControlDevice(devices)
  if (!chosen) {
    throw new Error(`Could not pick a device from:\n${summarizeDevices(devices)}`)
  }

  if (!hasControlCollection(chosen) && !hasDataCollection(chosen)) {
    // Still try — some firmwares report collections oddly after grant.
    console.warn('Selected device lacks 0xFF13/0xFF68 collections', chosen)
  }

  if (!chosen.opened) await chosen.open()
  device = chosen
  return device
}

export async function listGrantedDevices(): Promise<HIDDevice[]> {
  if (!isWebHIDSupported()) return []
  return navigator.hid.getDevices()
}

export async function reconnectGranted(): Promise<HIDDevice | null> {
  const granted = await listGrantedDevices()
  const chosen = pickControlDevice(
    granted.filter((d) => d.vendorId === VENDOR_ID),
  )
  if (!chosen) return null
  if (!chosen.opened) await chosen.open()
  device = chosen
  return device
}

export async function disconnect(): Promise<void> {
  if (device?.opened) await device.close()
  device = null
}

function requireDevice(): HIDDevice {
  if (!device?.opened) {
    throw new Error('Keyboard not connected.')
  }
  return device
}

async function send(d: HIDDevice, payload: Uint8Array): Promise<void> {
  const body = Uint8Array.from(payload)
  await d.sendFeatureReport(REPORT_ID, body as BufferSource)
  await wait(USB_PROCESSING_MS)
}

async function handshake(d: HIDDevice): Promise<void> {
  try {
    await d.receiveFeatureReport(REPORT_ID)
  } catch {
    // Some firmware revisions skip the read-back.
  }
  await wait(USB_PROCESSING_MS)
}

export async function syncTime(date: Date = new Date()): Promise<void> {
  const d = requireDevice()
  await send(d, resetStatePacket())
  await send(d, configureTimePacket())
  await handshake(d)
  await send(d, timeDataPacket(date))
  await send(d, savePacket())
  await handshake(d)
}

export async function setSleepTimer(
  timer: number,
  layout: SettingsLayout = 'legacy',
  keyResponse = 3,
  log: Logger = () => {},
): Promise<void> {
  const d = requireDevice()
  const data = sleepDataPacket(timer, layout, keyResponse)
  await send(d, resetStatePacket())
  await send(d, configureSleepPacket())
  await handshake(d)
  await send(d, data)
  log(`→ data ${hex(data.subarray(0, 10))} … aa 55`)
  await send(d, savePacket())
  await handshake(d)
}

/* ---------------- keymap write (START → bank → COMMIT → FINISH) ---------------- */

export type Logger = (message: string) => void

const CMD_DELAY_MS = 35
const READ_DELAY_MS = 50

/** Send one 64-byte feature report and read the 64-byte reply. */
async function exchange(d: HIDDevice, payload: Uint8Array): Promise<Uint8Array> {
  await wait(CMD_DELAY_MS)
  await d.sendFeatureReport(REPORT_ID, Uint8Array.from(payload) as BufferSource)
  await wait(READ_DELAY_MS)
  const view = await d.receiveFeatureReport(REPORT_ID)
  let bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength)
  // Some platforms prepend the report ID byte.
  if (bytes.length > PACKET_LENGTH && bytes[0] === REPORT_ID) bytes = bytes.slice(1)
  return bytes
}

const acked = (r: Uint8Array, cmd: number) => r[0] === 0x04 && r[1] === cmd && r[3] === 0x01

async function command(d: HIDDevice, cmd: number, value: number, log: Logger): Promise<void> {
  const pkt = controlPacket(cmd, value)
  const r = await exchange(d, pkt)
  log(`→ ${hex(pkt.subarray(0, 10))}  ← ${hex(r.subarray(0, 8))}`)
  if (!acked(r, cmd)) {
    throw new Error(`Keyboard rejected command 0x${cmd.toString(16)} (reply ${hex(r.subarray(0, 4))})`)
  }
}

async function startSession(d: HIDDevice, log: Logger): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const pkt = controlPacket(CMD_START, 1)
    const r = await exchange(d, pkt)
    log(`→ ${hex(pkt.subarray(0, 10))}  ← ${hex(r.subarray(0, 8))}`)
    if (acked(r, CMD_START)) return
    const empty = r.every((b) => b === 0)
    if (!empty && r[3] !== 0xff) return // non-busy reply
    await wait(300)
  }
  throw new Error('Keyboard refused to open a session (busy?)')
}

async function writeLayer(d: HIDDevice, cmd: number, bank: Uint8Array, log: Logger): Promise<void> {
  await startSession(d, log)
  try {
    await command(d, cmd, KEYMAP_BLOCKS, log)
    for (let i = 0; i < KEYMAP_BLOCKS; i++) {
      await exchange(d, bank.subarray(i * PACKET_LENGTH, (i + 1) * PACKET_LENGTH))
      await wait(2)
    }
    log(`  sent ${KEYMAP_BLOCKS} data blocks`)
    await command(d, CMD_COMMIT, 0, log)
  } finally {
    // The official driver always closes the session, even after a failure.
    try {
      await command(d, CMD_FINISH, 1, log)
    } catch (err) {
      log(`FINISH failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
}

/**
 * Write both layers to the keyboard. Each layer is a full 144-slot bank, so
 * keys without a remap go back to their factory function. The keyboard has
 * no keymap read-back: this browser's saved keymap is the source of truth.
 */
export async function writeKeymap(map: Keymap, log: Logger = () => {}): Promise<void> {
  const d = requireDevice()
  if (!KEYMAP_PROTOCOL_KNOWN) throw new Error('Keymap protocol unknown')
  const banks: [string, number, Uint8Array][] = [
    ['base', CMD_KEYMAP_BASE, keymapBank(map.base)],
    ['Fn', CMD_KEYMAP_FN, keymapBank(map.fn)],
  ]
  for (const [name, cmd, bank] of banks) {
    log(`Writing ${name} layer…`)
    await writeLayer(d, cmd, bank, log)
  }
}

/** Calibration: write a base layer that tags slots with probe codes. */
export async function writeProbe(assign: Map<number, number>, log: Logger = () => {}): Promise<void> {
  const d = requireDevice()
  await writeLayer(d, CMD_KEYMAP_BASE, probeBank(assign), log)
}
