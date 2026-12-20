/**
 * AJAZZ AK650 vendor HID protocol (SONiX, VID 0x0C45 / PID 0x8009).
 *
 * Same control channel as the AK820 Pro family: 64-byte unnumbered HID
 * feature reports on usage page 0xFF13. Pixel/GIF traffic uses the separate
 * 0xFF68 collection (MaxOutputReportSize 4096) — not wired up yet.
 *
 * Protocol credit: gohv/EPOMAKER-Ajazz-AK820-Pro, KyleBoyer/TFTTimeSync-node,
 * MemerGamer/AjazzAk820ProUnofficialWebdriver.
 */

export const VENDOR_ID = 0x0c45
export const PRODUCT_ID = 0x8009

export const CONTROL_USAGE_PAGE = 0xff13
export const CONTROL_USAGE = 0x01

/** TFT / GIF data pipe observed on this AK650 unit. */
export const DATA_USAGE_PAGE = 0xff68
export const DATA_USAGE = 0x61

export const PACKET_LENGTH = 64

const CMD_RESET = 0x18
const CMD_SAVE = 0x02
const CMD_TIME = 0x28
const CMD_MODE = 0x13
const CMD_SLEEP = 0x17

/**
 * Sleep timeout values (data packet byte 8). PID 0x8009 uses this "legacy"
 * layout per gohv/EPOMAKER-Ajazz-AK820-Pro; the newer 0x800A firmware moves
 * sleep to byte 6 and puts key-response time at byte 8. Only these four
 * values are known — the firmware has no arbitrary-minutes setting.
 */
export const SleepTimers = {
  Never: 0,
  '1 minute': 1,
  '5 minutes': 2,
  '30 minutes': 3,
} as const
export type SleepTimerName = keyof typeof SleepTimers

const packet = (): Uint8Array => new Uint8Array(PACKET_LENGTH)

export const resetStatePacket = () => {
  const p = packet()
  p[0] = 0x04
  p[1] = CMD_RESET
  return p
}

export const savePacket = () => {
  const p = packet()
  p[0] = 0x04
  p[1] = CMD_SAVE
  return p
}

export const configureTimePacket = () => {
  const p = packet()
  p[0] = 0x04
  p[1] = CMD_TIME
  p[8] = 0x01
  return p
}

export const configureSleepPacket = () => {
  const p = packet()
  p[0] = 0x04
  p[1] = CMD_SLEEP
  p[2] = 0x01
  p[8] = 0x01
  return p
}

export const configureLightingPacket = () => {
  const p = packet()
  p[0] = 0x04
  p[1] = CMD_MODE
  p[8] = 0x01
  return p
}

/** Encode local wall-clock time for the keyboard TFT. */
export const timeDataPacket = (date: Date) => {
  const p = packet()
  p[0] = 0x00
  p[1] = 0x01
  p[2] = 0x5a
  p[3] = date.getFullYear() - 2000
  p[4] = date.getMonth() + 1
  p[5] = date.getDate()
  p[6] = date.getHours()
  p[7] = date.getMinutes()
  p[8] = date.getSeconds()
  p[9] = 0x00
  p[10] = 0x04
  p[62] = 0xaa
  p[63] = 0x55
  return p
}

export type SettingsLayout = 'legacy' | 'v1_1'

/**
 * Settings data packet. 'legacy': sleep at byte 8. 'v1_1' (captured from the
 * official app on AK820 Pro PID 800A): bytes 1 and 5 = 01, sleep at byte 6,
 * key response (debounce level 1-5) at byte 8.
 */
export const sleepDataPacket = (
  timer: number,
  layout: SettingsLayout = 'legacy',
  keyResponse = 3,
) => {
  const p = packet()
  if (layout === 'v1_1') {
    p[1] = 0x01
    p[5] = 0x01
    p[6] = timer
    p[8] = keyResponse
  } else {
    p[8] = timer
  }
  p[62] = 0xaa
  p[63] = 0x55
  return p
}

/* ------------------------------------------------------------------ */
/* Keymap writes                                                        */
/* ------------------------------------------------------------------ */
/*
 * From Twyx22/ak820-center PROTOCOL.md (decompiled official driver,
 * hardware-tested on 0C45:8009 / 0xFF13, the same IDs as this AK650):
 *
 *   START  04 18, byte8=1          → ack [04 18 .. 01]
 *   KEYMAP 04 11 (base) | 04 27 (Fn), byte8=9 (block count) → ack
 *   9 × 64-byte data packets = 144 slots × [page, p1, p2, p3], last two bytes AA 55
 *   COMMIT 04 02                   → ack
 *   FINISH 04 F0, byte8=1          → ack (always sent, even after a failure)
 *
 * Slot pages: 00 default, 02 keyboard [mods, usage], 03 consumer [code],
 * 05 03 disabled. A bare modifier target becomes [02, mask, 00].
 */

/** The AK650 keymap protocol is taken from the AK820 family (same VID/PID). */
export const KEYMAP_PROTOCOL_KNOWN = true

export const CMD_START = CMD_RESET
export const CMD_COMMIT = CMD_SAVE
export const CMD_KEYMAP_BASE = 0x11
export const CMD_KEYMAP_FN = 0x27
export const CMD_FINISH = 0xf0

export const KEYMAP_SLOTS = 144
export const KEYMAP_BLOCKS = 9 // 144 × 4 B = 576 B = 9 × 64 B

/**
 * Physical key (factory HID usage) → keymap slot ("light_index").
 * Taken from the AK820 layout file shipped with the official driver; the
 * AK650 is assumed to share the matrix minus the F-row. Esc is the least
 * certain: on the AK820 it is slot 1 (F-row) and ` is slot 19.
 */
export const KEY_SLOT: Record<number, number> = {
  0x29: 1, // Esc  (uncertain on AK650: may be 19)
  0x1e: 20, 0x1f: 21, 0x20: 22, 0x21: 23, 0x22: 24, 0x23: 25, 0x24: 26,
  0x25: 27, 0x26: 28, 0x27: 29, 0x2d: 30, 0x2e: 31, 0x2a: 103, 0x4c: 119,
  0x2b: 37, 0x14: 38, 0x1a: 39, 0x08: 40, 0x15: 41, 0x17: 42, 0x1c: 43,
  0x18: 44, 0x0c: 45, 0x12: 46, 0x13: 47, 0x2f: 48, 0x30: 49, 0x31: 67,
  0x4b: 118,
  0x39: 55, 0x04: 56, 0x16: 57, 0x07: 58, 0x09: 59, 0x0a: 60, 0x0b: 61,
  0x0d: 62, 0x0e: 63, 0x0f: 64, 0x33: 65, 0x34: 66, 0x28: 85, 0x4e: 121,
  0xe1: 73, 0x1d: 74, 0x1b: 75, 0x06: 76, 0x19: 77, 0x05: 78, 0x11: 79,
  0x10: 80, 0x36: 81, 0x37: 82, 0x38: 83, 0xe5: 84, 0x52: 101, 0x4a: 117,
  0xe0: 91, 0xe3: 92, 0xe2: 93, 0x2c: 94, 0xe6: 95, 0xe4: 98, 0x50: 99,
  0x51: 100, 0x4f: 102,
}

const SLOT_OVERRIDES_KEY = 'ak650.slotOverrides.v1'

/** Calibrated slots (factory code → slot), saved in this browser. */
export function loadSlotOverrides(): Record<number, number> {
  try {
    return JSON.parse(localStorage.getItem(SLOT_OVERRIDES_KEY) ?? '{}')
  } catch {
    return {}
  }
}

export function saveSlotOverride(code: number, slot: number): void {
  const o = loadSlotOverrides()
  o[code] = slot
  localStorage.setItem(SLOT_OVERRIDES_KEY, JSON.stringify(o))
}

export function slotFor(code: number): number | undefined {
  return loadSlotOverrides()[code] ?? KEY_SLOT[code]
}

/**
 * Codes used to tag slots while calibrating: letters, digits, symbols. F-keys
 * are left out because macOS may turn them into media keys.
 */
export const PROBE_CODES: number[] = [
  ...Array.from({ length: 26 }, (_, i) => 0x04 + i),
  ...Array.from({ length: 10 }, (_, i) => 0x1e + i),
  0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38,
]

/** Browser KeyboardEvent.code for each probe usage. */
export function usageToEventCode(u: number): string | undefined {
  if (u >= 0x04 && u <= 0x1d) return `Key${String.fromCharCode(65 + u - 0x04)}`
  if (u >= 0x1e && u <= 0x26) return `Digit${u - 0x1d}`
  if (u === 0x27) return 'Digit0'
  return ({
    0x2d: 'Minus', 0x2e: 'Equal', 0x2f: 'BracketLeft', 0x30: 'BracketRight',
    0x31: 'Backslash', 0x33: 'Semicolon', 0x34: 'Quote', 0x35: 'Backquote',
    0x36: 'Comma', 0x37: 'Period', 0x38: 'Slash',
  } as Record<number, string>)[u]
}

/** A base-layer bank that tags each given slot with its own probe code. */
export function probeBank(assign: Map<number, number>): Uint8Array {
  const bank = new Uint8Array(KEYMAP_SLOTS * 4)
  for (const [slot, code] of assign) bank.set(encodeSlot(code), slot * 4)
  bank[bank.length - 2] = 0xaa
  bank[bank.length - 1] = 0x55
  return bank
}

/** Consumer-page codes are stored with this offset in the keymap model. */
const CONSUMER_OFFSET = 0x1000

/** Encode a target code (keymap.ts convention) as a 4-byte slot. */
export function encodeSlot(target: number): [number, number, number, number] {
  if (target === 0) return [0x05, 0x03, 0x00, 0x00] // disabled
  if (target >= 0x10000) {
    const v = target - 0x10000 // modifier mask << 8 | usage
    return [0x02, (v >> 8) & 0xff, v & 0xff, 0x00]
  }
  if (target >= CONSUMER_OFFSET) {
    const c = target - CONSUMER_OFFSET
    return [0x03, c & 0xff, (c >> 8) & 0xff, 0x00]
  }
  if (target >= 0xe0 && target <= 0xe7) {
    return [0x02, 1 << (target - 0xe0), 0x00, 0x00] // bare modifier
  }
  return [0x02, 0x00, target & 0xff, 0x00]
}

/** Build the 576-byte bank for one layer from factory-code → target pairs. */
export function keymapBank(remaps: Record<number, number>): Uint8Array {
  const bank = new Uint8Array(KEYMAP_SLOTS * 4) // all zero = default
  for (const [from, to] of Object.entries(remaps)) {
    const slot = slotFor(Number(from))
    if (slot === undefined) throw new Error(`No slot known for key 0x${Number(from).toString(16)}`)
    bank.set(encodeSlot(to), slot * 4)
  }
  bank[bank.length - 2] = 0xaa
  bank[bank.length - 1] = 0x55
  return bank
}

/** Control packet: [04, cmd, sub, 0…, value_lo @8, value_hi @9]. */
export function controlPacket(cmd: number, value = 0, sub = 0): Uint8Array {
  const p = packet()
  p[0] = 0x04
  p[1] = cmd
  p[2] = sub
  p[8] = value & 0xff
  p[9] = (value >> 8) & 0xff
  return p
}

export const hex = (b: Uint8Array) =>
  Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ')
