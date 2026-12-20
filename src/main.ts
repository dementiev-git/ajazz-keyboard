import './style.css'
import {
  connect,
  describeDevice,
  disconnect,
  getDevice,
  isConnected,
  isWebHIDSupported,
  listGrantedDevices,
  reconnectGranted,
  setSleepTimer,
  summarizeDevices,
  syncTime,
  writeKeymap,
  writeProbe,
} from './device'
import {
  PROBE_CODES,
  SleepTimers,
  type SleepTimerName,
  type SettingsLayout,
  saveSlotOverride,
  slotFor,
  usageToEventCode,
  KEYMAP_SLOTS,
} from './protocol'
import {
  KEYCODES,
  LAYOUT,
  clearRemap,
  keyLabel,
  loadKeymap,
  parseKeymap,
  remapCount,
  saveKeymap,
  setRemap,
  type KeyGroup,
  type Layer,
} from './keymap'

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <h1 class="brand">AK650<br>Config</h1>
  <p class="lede">
    Sync the TFT clock from the browser over USB. Wired mode only —
    Chrome / Edge / Brave required.
  </p>

  <section class="panel">
    <div class="status">
      <span class="dot" id="dot" aria-hidden="true"></span>
      <span id="status-text">Disconnected</span>
    </div>

    <div class="row">
      <button type="button" class="btn-primary" id="btn-connect">Connect</button>
      <button type="button" class="btn-amber" id="btn-sync" disabled>Sync time</button>
      <label class="sleep-ctl" title="Auto-sleep timeout (command 04 17, value at byte 8)">
        Sleep after
        <select id="sleep-sel" disabled>
          ${Object.keys(SleepTimers).map((n) => `<option value="${n}">${n}</option>`).join('')}
        </select>
      </label>
      <label class="sleep-ctl" title="Which byte holds the sleep value. Try the other one if sleep has no effect.">
        Format
        <select id="sleep-layout" disabled>
          <option value="legacy">A (byte 8)</option>
          <option value="v1_1">B (byte 6, works on AK650)</option>
        </select>
      </label>
      <label class="sleep-ctl" id="kr-wrap" title="Format B also sets hardware debounce: 1 = 2-3 ms … 5 = 17-18 ms (wired)">
        Key response
        <select id="key-response" disabled>
          <option value="1">1 (2-3 ms)</option>
          <option value="2">2 (5-6 ms)</option>
          <option value="3">3 (8-9 ms)</option>
          <option value="4">4 (13-14 ms)</option>
          <option value="5">5 (17-18 ms)</option>
        </select>
      </label>
      <button type="button" class="btn-ghost" id="btn-sleep" disabled>Set sleep</button>
      <button type="button" class="btn-ghost" id="btn-disconnect" disabled>Disconnect</button>
    </div>

    <div class="meta">
      <div><strong>Device</strong> <span id="device-meta">—</span></div>
      <div><strong>WebHID</strong> <span id="hid-meta"></span></div>
      <div>
        <label>
          <input type="checkbox" id="show-all" />
          Show all HID devices in the picker
        </label>
      </div>
      <div><strong>Auto-resync</strong>
        <label>
          <input type="checkbox" id="auto-resync" disabled />
          every hour while this tab stays open
        </label>
      </div>
    </div>
  </section>

  <section class="panel remap">
    <h2>Key remapping</h2>
    <p class="hint">
      Click a key, pick what it should send, then Apply. Remaps are kept in
      this browser. Writing them to the keyboard isn't available yet.
    </p>

    <div class="row layer-tabs" role="tablist">
      <button type="button" class="btn-ghost tab" data-layer="base" role="tab">Base layer</button>
      <button type="button" class="btn-ghost tab" data-layer="fn" role="tab">Fn layer</button>
    </div>

    <div class="kb" id="kb"></div>

    <div class="row picker">
      <span id="sel-key" class="sel-key">No key selected</span>
      <select id="target" disabled></select>
      <button type="button" class="btn-primary" id="btn-apply" disabled>Apply</button>
      <button type="button" class="btn-ghost" id="btn-clear-key" disabled>Reset key</button>
      <button type="button" class="btn-ghost" id="btn-calibrate" disabled>Find key position</button>
      <button type="button" class="btn-ghost" id="btn-cancel-cal" hidden>Cancel</button>
    </div>

    <ul class="remap-list" id="remap-list"></ul>

    <div class="row">
      <button type="button" class="btn-ghost" id="btn-reset-layer">Reset layer</button>
      <button type="button" class="btn-ghost" id="btn-export">Export JSON</button>
      <button type="button" class="btn-ghost" id="btn-import">Import JSON</button>
      <button type="button" class="btn-amber" id="btn-write" disabled>Write to keyboard</button>
      <input type="file" id="import-file" accept="application/json,.json" hidden />
    </div>
  </section>

  <div class="row">
    <label for="key-test">Key tester</label>
    <input id="key-test" class="key-test" placeholder="Click here and press keys" readonly />
  </div>

  <div class="log" id="log" aria-live="polite"></div>

  <p class="note">
    Chrome hides normal keyboard interfaces from WebHID. Prefer an AJAZZ entry
    that is not labeled as a plain keyboard — the control collection is usage
    page 0xFF13. If the picker is empty, enable “Show all HID devices”.
  </p>
`

const statusText = app.querySelector<HTMLSpanElement>('#status-text')!
const deviceMeta = app.querySelector<HTMLSpanElement>('#device-meta')!
const hidMeta = app.querySelector<HTMLSpanElement>('#hid-meta')!
const logEl = app.querySelector<HTMLDivElement>('#log')!
const dot = app.querySelector<HTMLSpanElement>('#dot')!
const btnConnect = app.querySelector<HTMLButtonElement>('#btn-connect')!
const btnSync = app.querySelector<HTMLButtonElement>('#btn-sync')!
const btnSleep = app.querySelector<HTMLButtonElement>('#btn-sleep')!
const sleepSel = app.querySelector<HTMLSelectElement>('#sleep-sel')!
const sleepLayoutSel = app.querySelector<HTMLSelectElement>('#sleep-layout')!
const keyRespSel = app.querySelector<HTMLSelectElement>('#key-response')!
const krWrap = app.querySelector<HTMLLabelElement>('#kr-wrap')!
const SLEEP_PREF_KEY = 'ak650.sleepTimer.v1'
const SLEEP_LAYOUT_KEY = 'ak650.sleepLayout.v1'
const KEY_RESP_KEY = 'ak650.keyResponse.v1'
{
  const saved = localStorage.getItem(SLEEP_PREF_KEY)
  sleepSel.value = saved && saved in SleepTimers ? saved : 'Never'
  sleepLayoutSel.value = localStorage.getItem(SLEEP_LAYOUT_KEY) === 'legacy' ? 'legacy' : 'v1_1'
  keyRespSel.value = localStorage.getItem(KEY_RESP_KEY) ?? '3'
}
const syncKrVisibility = () => {
  krWrap.hidden = sleepLayoutSel.value !== 'v1_1'
}
syncKrVisibility()
sleepLayoutSel.addEventListener('change', () => {
  localStorage.setItem(SLEEP_LAYOUT_KEY, sleepLayoutSel.value)
  syncKrVisibility()
})
keyRespSel.addEventListener('change', () => localStorage.setItem(KEY_RESP_KEY, keyRespSel.value))
const btnDisconnect = app.querySelector<HTMLButtonElement>('#btn-disconnect')!
const autoResync = app.querySelector<HTMLInputElement>('#auto-resync')!
const showAll = app.querySelector<HTMLInputElement>('#show-all')!

const kbEl = app.querySelector<HTMLDivElement>('#kb')!
const selKeyEl = app.querySelector<HTMLSpanElement>('#sel-key')!
const targetSel = app.querySelector<HTMLSelectElement>('#target')!
const btnApply = app.querySelector<HTMLButtonElement>('#btn-apply')!
const btnClearKey = app.querySelector<HTMLButtonElement>('#btn-clear-key')!
const btnCalibrate = app.querySelector<HTMLButtonElement>('#btn-calibrate')!
const btnCancelCal = app.querySelector<HTMLButtonElement>('#btn-cancel-cal')!
const remapListEl = app.querySelector<HTMLUListElement>('#remap-list')!
const btnResetLayer = app.querySelector<HTMLButtonElement>('#btn-reset-layer')!
const btnExport = app.querySelector<HTMLButtonElement>('#btn-export')!
const btnImport = app.querySelector<HTMLButtonElement>('#btn-import')!
const importFile = app.querySelector<HTMLInputElement>('#import-file')!
const btnWrite = app.querySelector<HTMLButtonElement>('#btn-write')!
const layerTabs = app.querySelectorAll<HTMLButtonElement>('.layer-tabs .tab')

let resyncTimer: number | null = null
let busy = false

hidMeta.textContent = isWebHIDSupported()
  ? 'supported'
  : 'missing — open in Chromium'

function log(message: string, kind: 'ok' | 'err' | '' = '') {
  const line = document.createElement('div')
  if (kind) line.className = kind
  const stamp = new Date().toLocaleTimeString()
  line.textContent = `[${stamp}] ${message}`
  logEl.prepend(line)
}

function refreshUi() {
  const connected = isConnected()
  const d = getDevice()
  btnConnect.disabled = busy || connected || !isWebHIDSupported()
  btnSync.disabled = busy || !connected
  btnSleep.disabled = busy || !connected
  sleepSel.disabled = busy || !connected
  sleepLayoutSel.disabled = busy || !connected
  keyRespSel.disabled = busy || !connected
  btnDisconnect.disabled = busy || !connected
  autoResync.disabled = !connected
  showAll.disabled = connected
  btnWrite.disabled = busy || !connected
  btnCalibrate.disabled = busy || !connected || selectedForCal() === null
  dot.classList.toggle('on', connected)
  statusText.textContent = connected ? 'Connected' : 'Disconnected'
  deviceMeta.textContent = d ? describeDevice(d) : '—'
  if (!connected) {
    autoResync.checked = false
    stopAutoResync()
  }
}

function stopAutoResync() {
  if (resyncTimer !== null) {
    window.clearInterval(resyncTimer)
    resyncTimer = null
  }
}

function startAutoResync() {
  stopAutoResync()
  resyncTimer = window.setInterval(() => {
    void runSync('Auto-resync')
  }, 60 * 60 * 1000)
}

async function withBusy(fn: () => Promise<void>) {
  busy = true
  refreshUi()
  try {
    await fn()
  } finally {
    busy = false
    refreshUi()
  }
}

async function runSync(label = 'Time sync') {
  await withBusy(async () => {
    const now = new Date()
    await syncTime(now)
    log(`${label} OK → ${now.toLocaleString()}`, 'ok')
  })
}

btnConnect.addEventListener('click', () => {
  void withBusy(async () => {
    const d = await connect({ showAll: showAll.checked })
    log(`Opened ${describeDevice(d)}`, 'ok')
    const granted = await listGrantedDevices()
    log(`Granted devices:\n${summarizeDevices(granted)}`)
  }).catch((err: unknown) => {
    log(err instanceof Error ? err.message : String(err), 'err')
    refreshUi()
  })
})

btnSync.addEventListener('click', () => {
  void runSync().catch((err: unknown) => {
    log(err instanceof Error ? err.message : String(err), 'err')
    refreshUi()
  })
})

btnSleep.addEventListener('click', () => {
  void withBusy(async () => {
    const name = sleepSel.value as SleepTimerName
    const layout = sleepLayoutSel.value as SettingsLayout
    const kr = Number(keyRespSel.value)
    await setSleepTimer(SleepTimers[name], layout, kr, (m) => log(m))
    localStorage.setItem(SLEEP_PREF_KEY, name)
    log(
      `Sleep timer set to ${name} (format ${layout === 'v1_1' ? `B, key response ${kr}` : 'A'})`,
      'ok',
    )
  }).catch((err: unknown) => {
    log(err instanceof Error ? err.message : String(err), 'err')
    refreshUi()
  })
})

btnDisconnect.addEventListener('click', () => {
  void withBusy(async () => {
    await disconnect()
    log('Disconnected')
  }).catch((err: unknown) => {
    log(err instanceof Error ? err.message : String(err), 'err')
    refreshUi()
  })
})

autoResync.addEventListener('change', () => {
  if (autoResync.checked && isConnected()) {
    startAutoResync()
    log('Hourly auto-resync enabled')
  } else {
    stopAutoResync()
    log('Auto-resync off')
  }
})

if (navigator.hid) {
  navigator.hid.addEventListener('disconnect', (event) => {
    if (event.device === getDevice()) {
      void disconnect().then(() => {
        log('Keyboard unplugged', 'err')
        refreshUi()
      })
    }
  })
}

void reconnectGranted()
  .then((d) => {
    if (d) {
      log(`Reconnected previously granted device: ${describeDevice(d)}`, 'ok')
      refreshUi()
    }
  })
  .catch(() => {
    /* ignore */
  })

// ---- Key remapping -------------------------------------------------------

let keymap = loadKeymap()
let layer: Layer = 'base'
let selected: number | null = null

{
  const groups = new Map<KeyGroup, HTMLOptGroupElement>()
  for (const kc of KEYCODES) {
    let g = groups.get(kc.group)
    if (!g) {
      g = document.createElement('optgroup')
      g.label = kc.group
      groups.set(kc.group, g)
      targetSel.append(g)
    }
    g.append(new Option(kc.label, String(kc.code)))
  }
}

function persist() {
  saveKeymap(keymap)
  renderRemap()
}

function renderRemap() {
  const remaps = keymap[layer]
  layerTabs.forEach((t) => {
    const on = t.dataset.layer === layer
    t.classList.toggle('active', on)
    t.setAttribute('aria-selected', String(on))
  })

  kbEl.replaceChildren(
    ...LAYOUT.map((row) => {
      const rowEl = document.createElement('div')
      rowEl.className = 'kb-row'
      for (const key of row) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'key'
        b.style.flexGrow = String(key.w ?? 1)
        const mapped = key.code !== null ? remaps[key.code] : undefined
        b.textContent = mapped !== undefined ? keyLabel(mapped) : key.label
        b.title = mapped !== undefined ? `${key.label} → ${keyLabel(mapped)}` : key.label
        if (key.code === null) {
          b.disabled = true
          b.title = 'Fn cannot be remapped'
        } else {
          const code = key.code
          b.classList.toggle('mapped', mapped !== undefined)
          b.classList.toggle('selected', selected === code)
          b.addEventListener('click', () => {
            selected = code
            renderRemap()
          })
        }
        rowEl.append(b)
      }
      return rowEl
    }),
  )

  const has = selected !== null && remaps[selected] !== undefined
  selKeyEl.textContent =
    selected === null ? 'No key selected' : `${keyLabel(selected)} sends`
  targetSel.disabled = selected === null
  btnApply.disabled = selected === null
  btnClearKey.disabled = !has
  btnCalibrate.disabled = busy || !isConnected() || selected === null
  if (selected !== null) targetSel.value = String(remaps[selected] ?? selected)

  const entries = Object.entries(remaps)
  remapListEl.replaceChildren(
    ...(entries.length
      ? entries.map(([from, to]) => {
          const li = document.createElement('li')
          li.textContent = `${keyLabel(Number(from))} → ${keyLabel(to)}`
          return li
        })
      : [Object.assign(document.createElement('li'), {
          className: 'empty',
          textContent: `No remaps on the ${layer === 'base' ? 'base' : 'Fn'} layer`,
        })]),
  )
}

layerTabs.forEach((t) =>
  t.addEventListener('click', () => {
    layer = t.dataset.layer as Layer
    renderRemap()
  }),
)

btnApply.addEventListener('click', () => {
  if (selected === null) return
  const to = Number(targetSel.value)
  setRemap(keymap, layer, selected, to)
  log(`${layer === 'fn' ? 'Fn+' : ''}${keyLabel(selected)} → ${keyLabel(to)}`)
  persist()
})

btnClearKey.addEventListener('click', () => {
  if (selected === null) return
  clearRemap(keymap, layer, selected)
  persist()
})

btnResetLayer.addEventListener('click', () => {
  keymap[layer] = {}
  log(`Reset ${layer} layer to factory`)
  persist()
})

btnExport.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(keymap, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'ak650-keymap.json'
  a.click()
  URL.revokeObjectURL(a.href)
})

btnImport.addEventListener('click', () => importFile.click())

importFile.addEventListener('change', () => {
  const file = importFile.files?.[0]
  importFile.value = ''
  if (!file) return
  void file
    .text()
    .then((text) => {
      keymap = parseKeymap(text)
      log(`Imported ${remapCount(keymap)} remap(s) from ${file.name}`, 'ok')
      persist()
    })
    .catch((err: unknown) => {
      log(`Import failed: ${err instanceof Error ? err.message : String(err)}`, 'err')
    })
})

btnWrite.addEventListener('click', () => {
  const ok = window.confirm(
    `Write ${remapCount(keymap)} remap(s) to the keyboard?\n\n` +
      'This is experimental: the commands come from the AK820 driver (same chip). ' +
      'Keys you have not remapped go back to factory behaviour. ' +
      'To undo, use "Reset layer" on both layers and write again.',
  )
  if (!ok) return
  void withBusy(async () => {
    await writeKeymap(keymap, (m) => log(m))
    log('Keymap written. Try the remapped keys now.', 'ok')
  }).catch((err: unknown) => {
    log(err instanceof Error ? err.message : String(err), 'err')
    refreshUi()
  })
})

renderRemap()
refreshUi()

/* ---------------- calibration: find a key's slot ---------------- */

function selectedForCal(): number | null {
  // `selected` is declared later in the module; guard against TDZ on first render.
  try {
    return selected
  } catch {
    return null
  }
}

let cancelCal: (() => void) | null = null

/** Wait for one keydown; resolves with its KeyboardEvent.code, or null on cancel/timeout. */
function nextKeyCode(timeoutMs = 30000): Promise<string | null> {
  return new Promise((resolve) => {
    const done = (v: string | null) => {
      window.removeEventListener('keydown', onKey, true)
      window.clearTimeout(timer)
      cancelCal = null
      resolve(v)
    }
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      done(e.code)
    }
    const timer = window.setTimeout(() => done(null), timeoutMs)
    cancelCal = () => done(null)
    window.addEventListener('keydown', onKey, true)
  })
}

btnCancelCal.addEventListener('click', () => cancelCal?.())

btnCalibrate.addEventListener('click', () => {
  const key = selected
  if (key === null) return
  const name = keyLabel(key)
  const ok = window.confirm(
    `Find the slot of ${name}?\n\n` +
      'The app will temporarily scramble the base layer a few times. Each time, press ' +
      `${name} once (use the mouse for everything else). Your keymap is written back at the end.`,
  )
  if (!ok) return
  const codes = PROBE_CODES.filter((c) => c !== key)
  // Start near the guessed slot's region, then cover the rest.
  const guess = slotFor(key) ?? 0
  // Slot 143 overlaps the AA 55 trailer, so it is never a key.
  const order = Array.from({ length: KEYMAP_SLOTS }, (_, i) => (guess - 20 + i + KEYMAP_SLOTS) % KEYMAP_SLOTS)
    .filter((s) => s < KEYMAP_SLOTS - 1)
  const batches: number[][] = []
  for (let i = 0; i < order.length; i += codes.length) batches.push(order.slice(i, i + codes.length))

  btnCancelCal.hidden = false
  void withBusy(async () => {
    let found: number | null = null
    try {
      for (let b = 0; b < batches.length && found === null; b++) {
        const assign = new Map(batches[b].map((slot, i) => [slot, codes[i]]))
        await writeProbe(assign)
        log(`Step ${b + 1}/${batches.length}: press ${name} now`)
        const ev = await nextKeyCode()
        if (ev === null) {
          log('Calibration cancelled', 'err')
          break
        }
        for (const [slot, code] of assign) {
          if (usageToEventCode(code) === ev) found = slot
        }
        if (found === null) log(`  got ${ev}, not in this step`)
      }
      if (found !== null) {
        saveSlotOverride(key, found)
        log(`${name} is slot ${found} (was guessed as ${guess}). Saved.`, 'ok')
      } else {
        log(`Could not find ${name}'s slot.`, 'err')
      }
    } finally {
      btnCancelCal.hidden = true
      log('Restoring your keymap…')
      await writeKeymap(keymap)
      log('Keymap restored', 'ok')
    }
  }).catch((err: unknown) => {
    log(err instanceof Error ? err.message : String(err), 'err')
    refreshUi()
  })
})

/* ---------------- key tester: shows what the keyboard actually sends ---------------- */
const keyTest = app.querySelector<HTMLInputElement>('#key-test')!
keyTest.addEventListener('keydown', (e) => {
  e.preventDefault()
  const mods = [e.metaKey && '⌘', e.ctrlKey && 'Ctrl', e.altKey && '⌥', e.shiftKey && '⇧']
    .filter(Boolean)
    .join('+')
  keyTest.value = `${mods ? mods + ' + ' : ''}${e.code} (key "${e.key}")`
})
