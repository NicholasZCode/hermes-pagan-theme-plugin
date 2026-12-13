import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'

import {
  accentsFor,
  chooseHost,
  clampStaff,
  clock,
  GOLD,
  isPaganThemeName,
  presenceLine,
  SILVER,
  staffShown,
  toneOfColor
} from '../src/logic'
import { DEFAULT_PREFS, migrateLegacyPrefs, sanitizePrefs } from '../src/prefs'
import { parseGeoResponse } from '../src/daylight'
import { estimateFromZone, nextSunChange, parseLatLon, sunDay, toneBySun } from '../src/sun'
import { buildColors, buildPaganTheme, PAGAN_CUSTOM_CSS } from '../src/theme'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  )
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

test('theme name matching follows Desktop mode suffixes and accent retints only', () => {
  for (const name of ['pagan', 'pagan-dark', 'pagan-light', 'pagan-accent-c8a45e']) assert.ok(isPaganThemeName(name), name)
  for (const name of [null, '', 'portal', 'mercury', 'paganish', 'not-pagan']) assert.equal(isPaganThemeName(name), false, String(name))
})

test('accent: Sun by default, gold or silver to lock; both sit on true black with readable ink', () => {
  assert.equal(DEFAULT_PREFS.tone, 'sun')
  assert.equal(sanitizePrefs({ tone: 'auto' }).tone, 'sun', 'the retired Auto choice falls back to the default')
  assert.deepEqual(accentsFor('gold'), { light: GOLD, dark: GOLD })
  assert.deepEqual(accentsFor('silver'), { light: SILVER, dark: SILVER })
  for (const accent of [GOLD, SILVER]) {
    const c = buildColors(accent)
    assert.equal(c.background, '#000000')
    assert.ok(contrast(c.foreground, c.background) >= 12)
    assert.ok(contrast(c.mutedForeground, c.background) >= 4.5)
    assert.ok(contrast(c.primary, c.background) >= 4.5)
    assert.ok(contrast(c.primaryForeground, c.primary) >= 4.5)
  }
  const theme = buildPaganTheme('gold')
  assert.equal(theme.name, 'pagan')
  assert.equal(theme.colors.primary, GOLD)
  assert.equal(theme.darkColors?.primary, GOLD)
  assert.match(theme.typography?.fontUrl ?? '', /Cormorant\+Garamond/)
})

test('tone is read from the painted accent: near-neutral is silver (starlight), anything warm is gold', () => {
  assert.equal(toneOfColor(SILVER), 'silver')
  assert.equal(toneOfColor('rgb(207, 215, 222)'), 'silver')
  assert.equal(toneOfColor(GOLD), 'gold')
  assert.equal(toneOfColor('#8585ff'), 'gold')
  assert.equal(toneOfColor(''), 'gold')
  assert.equal(toneOfColor('not a colour'), 'gold')
})

test('the staff: clamped 30-70%, shown only when wanted, wide enough, and not on a new chat', () => {
  assert.equal(clampStaff(0.05), 0.15)
  assert.equal(clampStaff(0.2), 0.2, 'the staff slides well left of the old 30% stop')
  assert.equal(clampStaff(0.9), 0.7)
  assert.equal(clampStaff(Number.NaN), 0.5)
  assert.equal(staffShown({ enabled: true, paneWidth: 1200, landing: false }), true)
  assert.equal(staffShown({ enabled: true, paneWidth: 899, landing: false }), false)
  assert.equal(staffShown({ enabled: true, paneWidth: 1200, landing: true }), false)
  assert.equal(staffShown({ enabled: false, paneWidth: 1200, landing: false }), false)
})

test('presence: clock and the voiced line', () => {
  assert.equal(clock(0), '00:00')
  assert.equal(clock(83_450), '01:23')
  assert.equal(clock(-5), '00:00')
  const base = { blocked: false, runningStep: null, streaming: false, doneSteps: 0 }
  assert.equal(presenceLine(base), 'Considering…')
  assert.equal(presenceLine({ ...base, doneSteps: 2 }), 'Weighing what he found…')
  assert.equal(presenceLine({ ...base, streaming: true }), 'Writing it up…')
  assert.equal(presenceLine({ ...base, runningStep: '  Running  ss -tulpn ' }), 'Running ss -tulpn…')
  assert.equal(presenceLine({ ...base, runningStep: 'Reading notes...' }), 'Reading notes…')
  assert.ok(presenceLine({ ...base, runningStep: 'x'.repeat(200) }).length <= 65)
  assert.equal(presenceLine({ ...base, blocked: true, runningStep: 'Running x' }), 'Needs you')
})

test('one pane hosts the overlays: visible, then clicked, focused, primary, first', () => {
  const pane = (host: string, o: Partial<{ hidden: boolean; containsOrigin: boolean; containsFocus: boolean; primary: boolean }> = {}) => ({
    host, hidden: false, containsOrigin: false, containsFocus: false, primary: false, ...o
  })
  assert.equal(chooseHost([]), null)
  assert.equal(chooseHost([pane('kept', { hidden: true, primary: true })]), null)
  assert.equal(chooseHost([pane('a'), pane('p', { primary: true })]), 'p')
  assert.equal(chooseHost([pane('p', { primary: true }), pane('f', { containsFocus: true })]), 'f')
  assert.equal(chooseHost([pane('f', { containsFocus: true }), pane('c', { containsOrigin: true })]), 'c')
})

test('prefs: untrusted records are sanitized', () => {
  assert.deepEqual(sanitizePrefs(null), DEFAULT_PREFS)
  assert.deepEqual(sanitizePrefs({ tone: 'purple', staff: 'yes', staffPos: 3, presence: false, motion: 0 }), {
    ...DEFAULT_PREFS,
    staffPos: 0.7,
    presence: false
  })
  assert.equal(sanitizePrefs({ tone: 'silver' }).tone, 'silver')
  assert.equal(sanitizePrefs({ tone: 'gold' }).tone, 'gold')
  assert.deepEqual(sanitizePrefs({ place: { lat: 41.015812, lon: -84.04613 } }).place, { lat: 41.0158, lon: -84.0461 })
  assert.equal(sanitizePrefs({ place: { lat: 91, lon: 0 } }).place, null)
  assert.equal(sanitizePrefs({ place: 'here' }).place, null)
})

test('prefs: a v1 record moves to Sun unless it locked silver, keeping the rest', () => {
  assert.deepEqual(migrateLegacyPrefs(null), DEFAULT_PREFS)
  assert.deepEqual(migrateLegacyPrefs({ tone: 'gold', staff: false }), { ...DEFAULT_PREFS, staff: false })
  assert.equal(migrateLegacyPrefs({ tone: 'silver' }).tone, 'silver')
})

test('sun: sunrise and sunset to within a few minutes, polar days and nights', () => {
  const near = (a: Date | null, isoUtc: string, minutes = 4) => {
    assert.ok(a, `expected a time near ${isoUtc}`)
    assert.ok(Math.abs(a.getTime() - Date.parse(isoUtc)) <= minutes * 60_000, `${a.toISOString()} vs ${isoUtc}`)
  }
  // New York, summer solstice 2026: 5:25 and 20:31 EDT (USNO).
  const nyc = sunDay(new Date(2026, 5, 21, 12), { lat: 40.7128, lon: -74.006 })
  near(nyc.sunrise, '2026-06-21T09:25:00Z')
  near(nyc.sunset, '2026-06-22T00:31:00Z')
  // London, winter solstice 2026: 08:04 and 15:54 GMT.
  const london = sunDay(new Date(2026, 11, 21, 12), { lat: 51.5074, lon: -0.1278 })
  near(london.sunrise, '2026-12-21T08:04:00Z')
  near(london.sunset, '2026-12-21T15:54:00Z')
  // Svalbard: midnight sun in June, polar night in December.
  assert.equal(sunDay(new Date(2026, 5, 21, 12), { lat: 78.2, lon: 15.6 }).polar, 'day')
  assert.equal(sunDay(new Date(2026, 11, 21, 12), { lat: 78.2, lon: 15.6 }).polar, 'night')
})

test('sun: gold between sunrise and sunset, silver otherwise; the next change is the next event', () => {
  const where = { lat: 40.7128, lon: -74.006 }
  const day = sunDay(new Date(2026, 5, 21, 12), where)
  const at = (d: Date, ms: number) => new Date(d.getTime() + ms)
  assert.equal(toneBySun(at(day.sunrise!, -60_000), where), 'silver')
  assert.equal(toneBySun(at(day.sunrise!, 60_000), where), 'gold')
  assert.equal(toneBySun(at(day.sunset!, -60_000), where), 'gold')
  assert.equal(toneBySun(at(day.sunset!, 60_000), where), 'silver')
  assert.deepEqual(nextSunChange(at(day.sunrise!, 60_000), where), { at: day.sunset, to: 'silver' })
  assert.equal(nextSunChange(at(day.sunrise!, -60_000), where)?.to, 'gold')
  const after = nextSunChange(at(day.sunset!, 60_000), where)
  assert.equal(after?.to, 'gold')
  assert.ok(after!.at.getTime() > day.sunset!.getTime() && after!.at.getTime() - day.sunset!.getTime() < 12 * 3_600_000)
  assert.equal(toneBySun(new Date(2026, 5, 21, 0), { lat: 78.2, lon: 15.6 }), 'gold')
  assert.equal(toneBySun(new Date(2026, 11, 21, 12), { lat: 78.2, lon: 15.6 }), 'silver')
})

test('sun: places typed by hand, the IP lookup answer, and the offline estimate', () => {
  assert.deepEqual(parseLatLon('41.02, -84.05'), { lat: 41.02, lon: -84.05 })
  assert.deepEqual(parseLatLon(' 41.02N  84.05W '), { lat: 41.02, lon: -84.05 })
  assert.deepEqual(parseLatLon('33.87°S 151.21°E'), { lat: -33.87, lon: 151.21 })
  for (const bad of ['', 'here', '41.02', '95, 10', '10, 200', '41.02X, 5']) assert.equal(parseLatLon(bad), null, bad)
  assert.deepEqual(parseGeoResponse({ latitude: '41.0158', longitude: '-84.0461', city: 'Ottawa', region: 'Ohio' }), {
    lat: 41.0158, lon: -84.0461, label: 'Ottawa, Ohio'
  })
  assert.equal(parseGeoResponse({ latitude: 'nil', longitude: '1' }), null)
  assert.equal(parseGeoResponse(null), null)
  const est = estimateFromZone('Australia/Sydney', new Date(2026, 0, 1))
  assert.equal(est.lat, -33)
  assert.ok(Math.abs(est.lon) <= 180)
  assert.equal(estimateFromZone('America/New_York', new Date(2026, 0, 1)).lat, 40)
})

/** A selector list split on its top-level commas (commas inside :is() / :has(), at any depth, stay). */
function splitTopLevel(list: string): string[] {
  const parts: string[] = []
  let depth = 0
  let from = 0
  for (let i = 0; i < list.length; i++) {
    const c = list[i]
    if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ',' && depth === 0) {
      parts.push(list.slice(from, i))
      from = i + 1
    }
  }
  parts.push(list.slice(from))
  return parts
}

test('custom CSS: every rule is gated on Pagan, the principle is keyed to every landing, motion opt-outs exist', () => {
  const css = PAGAN_CUSTOM_CSS.replace(/\/\*[\s\S]*?\*\//g, '')
  // Every selector list starts from the Pagan gate (keyframes and media blocks aside).
  const selectors = [...css.matchAll(/(^|\n)([^@\n{}][^{}]*)\{/g)].map(m => m[2]!.trim()).filter(s => !/^(from|to|\d|[\d.]+%)/.test(s))
  assert.ok(selectors.length > 60, `parsed only ${selectors.length} selectors`)
  for (const s of selectors) {
    for (const part of splitTopLevel(s)) {
      assert.match(part.trim(), /^:root:root\[data-shell='portal'\]\[data-custom-skin\]:is\(\[data-hermes-theme="pagan"\]/, `ungated selector: ${part.slice(0, 80)}`)
    }
  }
  assert.match(css, /\[data-chat-landing='true'\] \[data-slot='composer-dock'\]\[data-redesigned-composer\]:not\(\[data-popped-out\]\)::after \{\s*content: var\(--pg-principle, /)
  assert.doesNotMatch(css, /Speak, friend/)
  // Black and ash: the side panel shares the chat list's ash; the rail and the chat are true black,
  // the chat's tab header ash.
  assert.match(css, /--portal-sidebar-panel-background: var\(--pg-ash\);/)
  assert.match(css, /\[data-tree-group\]\[data-pagan-zone='panel'\] \{\s*background: var\(--pg-ash\) !important;/)
  assert.match(css, /\[data-slot=global-nav\]\.portal-rail \{ background: #000; \}/)
  assert.match(css, /\[data-tree-group\]\[data-pagan-zone='chat'\] \{ background: #000; \}/)
  assert.match(css, /\[data-tree-group\]\[data-pagan-zone='chat'\] > \[data-panel-header\] \{ background-color: var\(--pg-ash\); \}/)
  assert.doesNotMatch(css, /\[data-hermes-theme\^="pagan-accent-"\]\)\s*\*|\[data-slot=global-nav-badge\]\s+\*/)
  assert.doesNotMatch(css, /\[data-tree-group\]:has\(\[data-chat-surface\]\)/)
  assert.doesNotMatch(css, /fixed !important/)
  assert.doesNotMatch(css, /pagan-crown-glow/)
  assert.match(css, /\[data-chat-landing='true'\] \.discovery-landing-greeting\[data-moment\] \{ display: none; \}/)
  assert.match(css, /:has\(> \.discovery-landing-greeting:not\(\[data-moment\]\)\)::after \{ content: none; \}/)
  assert.match(css, /\[data-pagan-motion='off'\][^{]*#pagan-fx[^{]*\{ animation: none !important; \}/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
  // Running steps are found by Desktop's spinner role, not its English label.
  assert.doesNotMatch(css, /aria-label=Running/)
  assert.match(css, /:has\(\[data-slot=tool-glyph\] \[role=status\]\)/)
})

test('new-chat greeting: a fresh Hermetic principle on every landing, never the one just shown', async () => {
  const { HERMETIC, nextPrinciple, principleCssValue } = await import('../src/greeting')
  assert.equal(HERMETIC.length, 7)
  for (const current of HERMETIC) {
    for (const r of [0, 0.5, 0.999999]) {
      const next = nextPrinciple(current, () => r)
      assert.ok(HERMETIC.includes(next as (typeof HERMETIC)[number]))
      assert.notEqual(next, current)
    }
  }
  assert.ok(HERMETIC.includes(nextPrinciple(null, () => 0.3) as (typeof HERMETIC)[number]))
  assert.equal(principleCssValue('a "b" \\ c'), '"a \\"b\\" \\\\ c"')
})

test('orrery: six wanderers, syzygy takes the short way up, the send runs in order', async () => {
  const { AXIS, BODIES, rgbOf, rookLegs, SEND_MS, sendPhases, syzygyAngle } = await import('../src/logic')
  assert.deepEqual(BODIES.map(b => b.glyph), ['☽', '♀', '☉', '♂', '♃', '♄'])
  const up = -Math.PI / 2
  for (const a of [0, 1, 3, 7.5, -4, 20]) {
    assert.equal(syzygyAngle(a, 0), a)
    const end = syzygyAngle(a, 1)
    assert.ok(Math.abs(Math.cos(end) - Math.cos(up)) < 1e-9 && Math.abs(Math.sin(end) - Math.sin(up)) < 1e-9)
    assert.ok(Math.abs(end - a) <= Math.PI + 1e-9, 'never more than half a turn')
  }
  const start = sendPhases(0)
  const end = sendPhases(SEND_MS)
  assert.deepEqual([start.align, start.orbits, start.stars, start.gather], [0, 1, 1, 1])
  assert.deepEqual([end.align, end.orbits, end.stars, end.gather], [1, 0, 0, 0])
  assert.ok(sendPhases(520).align > 0.9 && sendPhases(520).gather === 1, 'the planets align before they gather into the crown')
  // The crown moves like a rook: a leg along the head of the chat only when the staff is off-centre.
  assert.equal(rookLegs(0), 0)
  assert.equal(rookLegs(3), 0)
  assert.equal(rookLegs(-240), AXIS.slide)
  assert.ok(AXIS.fire > 0 && AXIS.climb > AXIS.slide, 'the climb is the long leg; the staff fires after both')
  assert.deepEqual(rgbOf('#c8a45e'), [200, 164, 94])
  assert.deepEqual(rgbOf('rgb(207, 215, 222)'), [207, 215, 222])
  assert.equal(rgbOf('var(--x)'), null)
})

test('long prompts: fold past five lines, never a prompt of exactly five', async () => {
  const { promptFolds, PROMPT_FOLD_LINES } = await import('../src/logic')
  assert.equal(PROMPT_FOLD_LINES, 5)
  assert.equal(promptFolds(5 * 24, 24), false)
  assert.equal(promptFolds(5 * 24 + 4, 24), false)
  assert.equal(promptFolds(6 * 24, 24), true)
  assert.equal(promptFolds(600, 0), false)
  const css = PAGAN_CUSTOM_CSS.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.match(css, /\[data-pagan-fold='closed'\] \[data-slot=aui_user-message-text\] \{\s*max-height: 5lh; overflow: hidden;/)
  assert.match(css, /\[data-pagan-fold\] :has\(> \[data-slot=aui_user-message-text\]\)::after \{\s*content: 'Show all \\25BE'/)
  assert.match(css, /\[data-pagan-fold='open'\] :has\(> \[data-slot=aui_user-message-text\]\)::after \{ content: 'Show less \\25B4'; \}/)
  // The landing keeps the crown's room; the overlay draws the crown itself.
  assert.match(css, /::before \{\s*content: ''; order: -2; width: 120px; height: 80px;/)
  assert.doesNotMatch(css, /content: '☿'; order: -2/)
})

test('custom CSS: the ribbon carries the chat state, the prompt never pins, the edge runs black to the accent, type a size up', () => {
  const css = PAGAN_CUSTOM_CSS.replace(/\/\*[\s\S]*?\*\//g, '')
  // No row numbers and no status dot: the titles get the room.
  assert.doesNotMatch(css, /counter\(pg-row/)
  assert.match(css, /\.portal-session-row > \[data-slot=session-status\] \{ display: none; \}/)
  // The ribbon: centred on its row, on the open chat and on working / needs-you chats.
  assert.match(css, /\.portal-session-row:is\(\[aria-current=page\], \[data-working\], :has\(> \[data-slot=session-status\]\[data-state='needs-input'\]\)\)::after \{[^}]*top: 50%; margin-top: -11px;/)
  assert.match(css, /\.portal-session-row\[data-working\]::after \{[^}]*animation: pagan-ribbon-breathe/)
  assert.match(css, /\.portal-session-row\[data-working\] \[data-slot=session-meta\] \{ display: none; \}/, 'no status words in the list: the ribbon carries the state')
  assert.match(css, /\[data-state='needs-input'\]\)::after \{[^}]*animation: pagan-ribbon-flash 1\.1s steps\(1, end\) infinite;/)
  assert.match(css, /\.portal-agent-projects \+ \.portal-session-list[^{]*::before \{\s*content: '▾\\2002 Chats'/)
  assert.match(css, /\[data-pagan-chats='folded'\] \.portal-agent-projects \+ \.portal-session-list > :not\(:has\(\[aria-current=page\]\)\) \{ display: none !important; \}/)
  assert.equal(sanitizePrefs({ chatsFolded: true }).chatsFolded, true)
  assert.match(css, /\[data-slot=aui_user-message-root\] \{ position: relative !important;/)
  assert.match(css, /\[data-sticky-prompt-clip\] \{ clip-path: none !important; \}/)
  assert.match(css, /\.portal-composer-edge \{ background: linear-gradient\(to right, #000, [^}]*var\(--pg-acc\)\); \}/)
  assert.match(css, /--portal-type-ui-size: calc\(0\.875rem \* var\(--pg-type\)\);/)
  assert.match(css, /--conversation-text-base-size: calc\(0\.875rem \* var\(--pg-type\)\);/)
})

test('built desktop/plugin.js imports only the SDK and React, and registers cleanly', async () => {
  const bundlePath = path.resolve(process.cwd(), 'desktop', 'plugin.js')
  if (!fs.existsSync(bundlePath)) return
  const code = fs.readFileSync(bundlePath, 'utf8')
  const allowed = new Set(['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'])
  for (const m of code.matchAll(/\bfrom\s*["']([^"']+)["']/g)) assert.ok(allowed.has(m[1]!), `disallowed import: ${m[1]}`)
  assert.doesNotMatch(code, /navigator\.clipboard/)
  assert.doesNotMatch(code, /requestAnimationFrame/, 'animation clocks go through createBudgetedLoop')

  const uri = (src: string) => `data:text/javascript;base64,${Buffer.from(src, 'utf8').toString('base64')}`
  const sdk = uri(`
    const atom = v => ({ get: () => v, subscribe: () => () => {} });
    export const THEMES_AREA = 'themes', PALETTE_AREA = 'palette';
    export const APPEARANCE_AREAS = { extra: 'appearance.extra' };
    export const requestTheme = () => true;
    export const haptic = () => {};
    export const useTheme = () => ({ theme: { name: 'pagan' }, themeName: 'pagan', setTheme() {} });
    export const Badge = 'span', Button = 'button', Switch = 'input';
    export const createBudgetedLoop = () => ({ dispose() {}, isDormant: () => true, wake() {} });
    export const host = { state: { busy: atom(false) } };
  `)
  const react = uri(`export const useSyncExternalStore = (_s, g) => g(); export const useState = v => [v, () => {}]; export const useEffect = () => {};`)
  const jsx = uri(`export const jsx = (type, props) => ({ type, props }); export const jsxs = jsx; export const Fragment = 'F';`)
  const mod = await import(
    uri(
      code
        .replace(/from\s*["']@hermes\/plugin-sdk["']/g, `from "${sdk}"`)
        .replace(/from\s*["']react\/jsx-runtime["']/g, `from "${jsx}"`)
        .replace(/from\s*["']react["']/g, `from "${react}"`)
    )
  )
  assert.equal(mod.default.id, 'pagan')
  assert.equal(mod.default.name, 'Pagan')

  const registered: Array<{ id: string; area: string; data?: unknown }> = []
  const pages: Array<{ title: string }> = []
  const disposers: Array<() => void> = []
  const store = new Map<string, unknown>()
  mod.default.register({
    source: 'plugin:pagan',
    storage: { get: (k: string, f: unknown) => (store.has(k) ? store.get(k) : f), set: (k: string, v: unknown) => store.set(k, v), remove: (k: string) => store.delete(k) },
    register: (c: { id: string; area: string; data?: unknown }) => {
      registered.push(c)
      return () => registered.splice(registered.indexOf(c), 1)
    },
    registerMany: (cs: Array<{ id: string; area: string }>) => {
      registered.push(...cs)
      return () => {}
    },
    registerSettingsPage: (p: { title: string }) => {
      pages.push(p)
      return () => {}
    },
    onDispose: (fn: () => void) => disposers.push(fn),
    setTimeout: () => () => {},
    setInterval: () => () => {},
    addEventListener: () => () => {}
  })
  const themes = registered.filter(c => c.area === 'themes')
  assert.equal(themes.length, 1)
  assert.equal((themes[0]!.data as { name: string }).name, 'pagan')
  assert.ok(registered.some(c => c.area === 'appearance.extra'))
  assert.equal(registered.filter(c => c.area === 'palette').length, 5)
  assert.equal(pages[0]?.title, 'Pagan')

  // Sun first (gold or silver by the clock); the accent command cycles to a gold lock, a silver lock,
  // then back to Sun, re-registering the one theme each time the painted accent changes.
  const primary = () => {
    const live = registered.filter(c => c.area === 'themes')
    assert.equal(live.length, 1)
    const data = live[0]!.data as { colors: { primary: string }; darkColors: { primary: string } }
    assert.equal(data.colors.primary, data.darkColors.primary)
    return data.colors.primary
  }
  assert.ok([GOLD, SILVER].includes(primary()))
  const cycle = registered.find(c => c.id === 'pagan.cycle-accent')!.data as { run: () => void; label: string }
  assert.match(cycle.label, /Sun, Gold, Silver/)
  cycle.run()
  assert.equal(primary(), GOLD)
  cycle.run()
  assert.equal(primary(), SILVER)
  cycle.run()
  assert.equal((store.get('prefs.v2') as { tone: string }).tone, 'sun')
  assert.ok([GOLD, SILVER].includes(primary()))
  for (const dispose of disposers) dispose()
})

test('light mode: Desktop Light paints the sentinel muted, the dark palette otherwise; light rules key on it', () => {
  const theme = buildPaganTheme('gold')
  assert.equal(theme.colors.muted, '#0e0e12')
  assert.equal(theme.darkColors?.muted, '#0e0e11')
  assert.equal(theme.colors.background, theme.darkColors?.background, 'the palette stays dark: the light look is the theme CSS')
  assert.match(PAGAN_CUSTOM_CSS, /\[data-pagan-mode='light'\]/)
  assert.doesNotMatch(PAGAN_CUSTOM_CSS, /\[data-hermes-mode='light'\]/)
})

test('performance guards: static astrolabe backdrop and no per-keystroke innerText input listeners', () => {
  const orrerySrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'orrery.ts'), 'utf8')
  const overlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'overlay.ts'), 'utf8')
  assert.doesNotMatch(orrerySrc, /\bcreateBudgetedLoop\b/)
  assert.doesNotMatch(orrerySrc, /\brequestAnimationFrame\b/)
  assert.doesNotMatch(orrerySrc, /createElement\(['"]canvas['"]\)/)
  assert.doesNotMatch(orrerySrc, /addEventListener\([^,]+,\s*['"]input['"]/)
  assert.doesNotMatch(orrerySrc, /\.innerText\b/)
  assert.doesNotMatch(overlaySrc, /addEventListener\([^,]+,\s*['"]input['"]/)
  assert.doesNotMatch(overlaySrc, /\.innerText\b/)
  assert.match(orrerySrc, /<svg viewBox=/)
})
