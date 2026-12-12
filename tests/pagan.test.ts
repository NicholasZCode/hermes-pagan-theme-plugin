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
import { DEFAULT_PREFS, sanitizePrefs } from '../src/prefs'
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

test('accent: auto is gold in Light and silver in Dark; both sit on true black with readable ink', () => {
  assert.deepEqual(accentsFor('auto'), { light: GOLD, dark: SILVER })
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
  const theme = buildPaganTheme('auto')
  assert.equal(theme.name, 'pagan')
  assert.equal(theme.colors.primary, GOLD)
  assert.equal(theme.darkColors?.primary, SILVER)
  assert.match(theme.typography?.fontUrl ?? '', /Cormorant\+Garamond.*EB\+Garamond|Cinzel/)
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
  assert.equal(clampStaff(0.1), 0.3)
  assert.equal(clampStaff(0.9), 0.7)
  assert.equal(clampStaff(Number.NaN), 0.5)
  assert.equal(staffShown({ enabled: true, paneWidth: 1200, landing: false }), true)
  assert.equal(staffShown({ enabled: true, paneWidth: 899, landing: false }), false)
  assert.equal(staffShown({ enabled: true, paneWidth: 1200, landing: true }), false)
  assert.equal(staffShown({ enabled: false, paneWidth: 1200, landing: false }), false)
})

test('presence: clock and the voiced line', () => {
  assert.equal(clock(0), '00:00.0')
  assert.equal(clock(83_450), '01:23.5')
  assert.equal(clock(-5), '00:00.0')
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
})

test('custom CSS: every rule is gated on Pagan, Speak friend is keyed to every landing, motion opt-outs exist', () => {
  const css = PAGAN_CUSTOM_CSS.replace(/\/\*[\s\S]*?\*\//g, '')
  // Every selector list starts from the Pagan gate (keyframes and media blocks aside).
  const selectors = [...css.matchAll(/(^|\n)([^@\n{}][^{}]*)\{/g)].map(m => m[2]!.trim()).filter(s => !/^(from|to|\d|[\d.]+%)/.test(s))
  assert.ok(selectors.length > 60, `parsed only ${selectors.length} selectors`)
  for (const s of selectors) {
    for (const part of s.split(/,\s*(?![^()]*\))/)) {
      assert.match(part.trim(), /^:root:root\[data-shell='portal'\]\[data-custom-skin\]:is\(\[data-hermes-theme="pagan"\]/, `ungated selector: ${part.slice(0, 80)}`)
    }
  }
  assert.match(css, /\[data-chat-landing='true'\] \[data-slot='composer-dock'\]\[data-redesigned-composer\]:not\(\[data-popped-out\]\)::after \{\s*content: 'Speak, friend\.'/)
  assert.match(css, /\[data-chat-landing='true'\] \.discovery-landing-greeting\[data-moment\] \{ display: none; \}/)
  assert.match(css, /:has\(> \.discovery-landing-greeting:not\(\[data-moment\]\)\)::after \{ content: none; \}/)
  assert.match(css, /\[data-pagan-motion='off'\][^{]*#pagan-fx[^{]*\{ animation: none !important; \}/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
  // Running steps are found by Desktop's spinner role, not its English label.
  assert.doesNotMatch(css, /aria-label=Running/)
  assert.match(css, /:has\(\[data-slot=tool-glyph\] \[role=status\]\)/)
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
  const react = uri(`export const useSyncExternalStore = (_s, g) => g();`)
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
  assert.equal(registered.filter(c => c.area === 'palette').length, 4)
  assert.equal(pages[0]?.title, 'Pagan')

  // Cycling the accent re-registers the theme with the new palette.
  const cycle = registered.find(c => c.id === 'pagan.cycle-accent')!.data as { run: () => void }
  cycle.run()
  const after = registered.filter(c => c.area === 'themes')
  assert.equal(after.length, 1)
  assert.equal((after[0]!.data as { colors: { primary: string } }).colors.primary, GOLD)
  assert.equal((after[0]!.data as { darkColors: { primary: string } }).darkColors.primary, GOLD)
  for (const dispose of disposers) dispose()
})
