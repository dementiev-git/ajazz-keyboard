/**
 * Key remapping model for the AJAZZ AK650.
 *
 * Keys are identified by the HID usage ID they send at factory defaults
 * (USB HID Usage Tables, Keyboard/Keypad page 0x07), so a remap is simply
 * "physical key X now sends usage Y". The Fn key has no usage and cannot be
 * remapped.
 *
 * The board layout below is an assumed 65% ANSI (68 keys). Adjust LAYOUT if
 * the physical AK650 differs.
 */

export type Layer = 'base' | 'fn'
export const LAYERS: Layer[] = ['base', 'fn']

export type KeyGroup =
  | 'Letters'
  | 'Digits'
  | 'Function'
  | 'Editing'
  | 'Navigation'
  | 'Modifiers'
  | 'Symbols'
  | 'Media'
  | 'Special'
  | 'Mac shortcuts'

export type KeyCode = {
  /** HID usage ID. Consumer-page (media) codes are offset by 0x1000. */
  code: number
  label: string
  group: KeyGroup
}

/** Offset used to keep Consumer-page usages apart from Keyboard-page ones. */
export const CONSUMER = 0x1000
/**
 * Modifier + key combos: COMBO + (modifier mask << 8) + usage. Mask bits:
 * 0x01 Ctrl, 0x02 Shift, 0x04 Alt/Option, 0x08 Win/Cmd.
 */
export const COMBO = 0x10000
const combo = (mask: number, usage: number) => COMBO + (mask << 8) + usage
/** Sentinel for "key does nothing". */
export const DISABLED = 0x0000

const letters: KeyCode[] = Array.from({ length: 26 }, (_, i) => ({
  code: 0x04 + i,
  label: String.fromCharCode(65 + i),
  group: 'Letters',
}))

const digits: KeyCode[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map(
  (label, i) => ({ code: 0x1e + i, label, group: 'Digits' }),
)

const fkeys: KeyCode[] = Array.from({ length: 12 }, (_, i) => ({
  code: 0x3a + i,
  label: `F${i + 1}`,
  group: 'Function',
}))

export const KEYCODES: KeyCode[] = [
  ...letters,
  ...digits,
  ...fkeys,
  { code: 0x29, label: 'Esc', group: 'Editing' },
  { code: 0x28, label: 'Enter', group: 'Editing' },
  { code: 0x2a, label: 'Backspace', group: 'Editing' },
  { code: 0x2b, label: 'Tab', group: 'Editing' },
  { code: 0x2c, label: 'Space', group: 'Editing' },
  { code: 0x49, label: 'Insert', group: 'Editing' },
  { code: 0x4c, label: 'Delete', group: 'Editing' },
  { code: 0x39, label: 'Caps Lock', group: 'Editing' },
  { code: 0x46, label: 'Print Screen', group: 'Editing' },
  { code: 0x47, label: 'Scroll Lock', group: 'Editing' },
  { code: 0x48, label: 'Pause', group: 'Editing' },
  { code: 0x65, label: 'Menu', group: 'Editing' },
  { code: 0x4a, label: 'Home', group: 'Navigation' },
  { code: 0x4d, label: 'End', group: 'Navigation' },
  { code: 0x4b, label: 'Page Up', group: 'Navigation' },
  { code: 0x4e, label: 'Page Down', group: 'Navigation' },
  { code: 0x52, label: '↑', group: 'Navigation' },
  { code: 0x51, label: '↓', group: 'Navigation' },
  { code: 0x50, label: '←', group: 'Navigation' },
  { code: 0x4f, label: '→', group: 'Navigation' },
  { code: 0xe0, label: 'Left Ctrl', group: 'Modifiers' },
  { code: 0xe1, label: 'Left Shift', group: 'Modifiers' },
  { code: 0xe2, label: 'Left Alt', group: 'Modifiers' },
  { code: 0xe3, label: 'Left Win', group: 'Modifiers' },
  { code: 0xe4, label: 'Right Ctrl', group: 'Modifiers' },
  { code: 0xe5, label: 'Right Shift', group: 'Modifiers' },
  { code: 0xe6, label: 'Right Alt', group: 'Modifiers' },
  { code: 0xe7, label: 'Right Win', group: 'Modifiers' },
  { code: 0x2d, label: '-', group: 'Symbols' },
  { code: 0x2e, label: '=', group: 'Symbols' },
  { code: 0x2f, label: '[', group: 'Symbols' },
  { code: 0x30, label: ']', group: 'Symbols' },
  { code: 0x31, label: '\\', group: 'Symbols' },
  { code: 0x33, label: ';', group: 'Symbols' },
  { code: 0x34, label: "'", group: 'Symbols' },
  { code: 0x35, label: '`', group: 'Symbols' },
  { code: 0x36, label: ',', group: 'Symbols' },
  { code: 0x37, label: '.', group: 'Symbols' },
  { code: 0x38, label: '/', group: 'Symbols' },
  { code: CONSUMER + 0xcd, label: 'Play/Pause', group: 'Media' },
  { code: CONSUMER + 0xb5, label: 'Next track', group: 'Media' },
  { code: CONSUMER + 0xb6, label: 'Prev track', group: 'Media' },
  { code: CONSUMER + 0xb7, label: 'Stop', group: 'Media' },
  { code: CONSUMER + 0xe2, label: 'Mute', group: 'Media' },
  { code: CONSUMER + 0xe9, label: 'Volume up', group: 'Media' },
  { code: CONSUMER + 0xea, label: 'Volume down', group: 'Media' },
  { code: DISABLED, label: 'Disabled', group: 'Special' },
  { code: combo(0x08, 0x50), label: 'Line start (⌘←)', group: 'Mac shortcuts' },
  { code: combo(0x08, 0x4f), label: 'Line end (⌘→)', group: 'Mac shortcuts' },
  { code: combo(0x08, 0x52), label: 'Document top (⌘↑)', group: 'Mac shortcuts' },
  { code: combo(0x08, 0x51), label: 'Document bottom (⌘↓)', group: 'Mac shortcuts' },
  { code: combo(0x04, 0x50), label: 'Word left (⌥←)', group: 'Mac shortcuts' },
  { code: combo(0x04, 0x4f), label: 'Word right (⌥→)', group: 'Mac shortcuts' },
]

const byCode = new Map(KEYCODES.map((k) => [k.code, k]))

export function keyLabel(code: number): string {
  return byCode.get(code)?.label ?? `0x${code.toString(16)}`
}

export type PhysicalKey = {
  /** Factory HID usage, or null for the Fn key. */
  code: number | null
  label: string
  /** Width in key units (1u = one standard key). */
  w?: number
}

const k = (code: number, label: string, w?: number): PhysicalKey => ({ code, label, w })

/** Assumed 65% ANSI layout, 5 rows of 16u. */
export const LAYOUT: PhysicalKey[][] = [
  [
    k(0x29, 'Esc'), k(0x1e, '1'), k(0x1f, '2'), k(0x20, '3'), k(0x21, '4'),
    k(0x22, '5'), k(0x23, '6'), k(0x24, '7'), k(0x25, '8'), k(0x26, '9'),
    k(0x27, '0'), k(0x2d, '-'), k(0x2e, '='), k(0x2a, 'Bksp', 2), k(0x4c, 'Del'),
  ],
  [
    k(0x2b, 'Tab', 1.5), k(0x14, 'Q'), k(0x1a, 'W'), k(0x08, 'E'), k(0x15, 'R'),
    k(0x17, 'T'), k(0x1c, 'Y'), k(0x18, 'U'), k(0x0c, 'I'), k(0x12, 'O'),
    k(0x13, 'P'), k(0x2f, '['), k(0x30, ']'), k(0x31, '\\', 1.5), k(0x4b, 'PgUp'),
  ],
  [
    k(0x39, 'Caps', 1.75), k(0x04, 'A'), k(0x16, 'S'), k(0x07, 'D'), k(0x09, 'F'),
    k(0x0a, 'G'), k(0x0b, 'H'), k(0x0d, 'J'), k(0x0e, 'K'), k(0x0f, 'L'),
    k(0x33, ';'), k(0x34, "'"), k(0x28, 'Enter', 2.25), k(0x4e, 'PgDn'),
  ],
  [
    k(0xe1, 'Shift', 2.25), k(0x1d, 'Z'), k(0x1b, 'X'), k(0x06, 'C'), k(0x19, 'V'),
    k(0x05, 'B'), k(0x11, 'N'), k(0x10, 'M'), k(0x36, ','), k(0x37, '.'),
    k(0x38, '/'), k(0xe5, 'Shift', 1.75), k(0x52, '↑'), k(0x4a, 'Home'),
  ],
  [
    k(0xe0, 'Ctrl', 1.25), k(0xe3, 'Win', 1.25), k(0xe2, 'Alt', 1.25),
    k(0x2c, 'Space', 6.25), k(0xe6, 'Alt'), { code: null, label: 'Fn' },
    k(0xe4, 'Ctrl'), k(0x50, '←'), k(0x51, '↓'), k(0x4f, '→'),
  ],
]

/** layer → (factory code → new code). Missing entries mean "factory default". */
export type Keymap = Record<Layer, Record<number, number>>

export const emptyKeymap = (): Keymap => ({ base: {}, fn: {} })

const STORAGE_KEY = 'ak650.keymap.v1'

export function loadKeymap(): Keymap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parseKeymap(raw) : emptyKeymap()
  } catch {
    return emptyKeymap()
  }
}

export function saveKeymap(map: Keymap): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
}

/** Parse and validate a keymap JSON export. Throws on malformed input. */
export function parseKeymap(json: string): Keymap {
  const data: unknown = JSON.parse(json)
  if (typeof data !== 'object' || data === null) throw new Error('Not a keymap object')
  const out = emptyKeymap()
  for (const layer of LAYERS) {
    const src = (data as Record<string, unknown>)[layer]
    if (src === undefined) continue
    if (typeof src !== 'object' || src === null) throw new Error(`Bad "${layer}" layer`)
    for (const [from, to] of Object.entries(src)) {
      const f = Number(from)
      if (!Number.isInteger(f) || typeof to !== 'number' || !byCode.has(to)) {
        throw new Error(`Bad entry in "${layer}": ${from} → ${String(to)}`)
      }
      out[layer][f] = to
    }
  }
  return out
}

export function setRemap(map: Keymap, layer: Layer, from: number, to: number): void {
  // On the base layer, mapping a key to itself is the same as no remap.
  if (layer === 'base' && from === to) delete map[layer][from]
  else map[layer][from] = to
}

export function clearRemap(map: Keymap, layer: Layer, from: number): void {
  delete map[layer][from]
}

export function remapCount(map: Keymap): number {
  return LAYERS.reduce((n, l) => n + Object.keys(map[l]).length, 0)
}
