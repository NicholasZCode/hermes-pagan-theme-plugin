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
  SPINE_SNAP_AT,
  SPINE_UNSNAP_AT,
  spineDrag,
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

test('spine snap: dragging far left snaps to one stream, dragging back right splits again', () => {
  assert.ok(SPINE_SNAP_AT < SPINE_UNSNAP_AT, 'a dead band between snap and un-snap stops flicker')
  assert.deepEqual(spineDrag(0.4, false), { snapped: false, pos: 0.4 })
  assert.deepEqual(spineDrag(0.1, false), { snapped: false, pos: 0.15 }, 'the left stop holds until the pointer goes further')
  assert.equal(spineDrag(0.05, false).snapped, true)
  assert.equal(spineDrag(-0.3, false).snapped, true, 'past the column edge still snaps')
  assert.equal(spineDrag(0.1, true).snapped, true, 'inside the dead band a snapped spine stays snapped')
  assert.deepEqual(spineDrag(0.3, true), { snapped: false, pos: 0.3 }, 'un-snaps and follows the pointer')
  assert.deepEqual(spineDrag(0.95, true), { snapped: false, pos: 0.7 })
  assert.equal(spineDrag(Number.NaN, true).snapped, true)
  assert.equal(DEFAULT_PREFS.split, true, 'side by side by default')
  assert.equal(sanitizePrefs({ split: false }).split, false)
  assert.equal(sanitizePrefs({ split: 'no' }).split, true)
  assert.equal(DEFAULT_PREFS.agentBadge, false, 'the agent badge is hidden by default')
  assert.equal(sanitizePrefs({ agentBadge: true }).agentBadge, true)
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

test('custom CSS: every rule is gated on Pagan, lean accents only, zero extra :has() rules, motion opt-outs exist', () => {
  const css = PAGAN_CUSTOM_CSS.replace(/\/\*[\s\S]*?\*\//g, '')
  // Every selector list starts from the Pagan gate (keyframes and media blocks aside).
  const selectors = [...css.matchAll(/(^|\n)([^@\n{}][^{}]*)\{/g)].map(m => m[2]!.trim()).filter(s => !/^(from|to|\d|[\d.]+%)/.test(s))
  assert.ok(selectors.length > 20, `parsed only ${selectors.length} selectors`)
  for (const s of selectors) {
    for (const part of splitTopLevel(s)) {
      assert.match(part.trim(), /^:root:root\[data-shell='portal'\]\[data-custom-skin\]:is\(\[data-hermes-theme="pagan"\]/, `ungated selector: ${part.slice(0, 80)}`)
    }
  }
  // Typography: Cormorant Garamond across display, body UI (including sidenav), and prose; composer chip sigils.
  const theme = buildPaganTheme('gold')
  assert.match(theme.typography?.fontSans ?? '', /Cormorant Garamond/)
  assert.match(css, /--portal-font-display:\s*'Cormorant Garamond'/)
  assert.match(css, /--portal-font-body:[^;]*'Cormorant Garamond'/)
  assert.match(css, /\[data-slot=coding-status-folder\]::before/)
  assert.match(css, /\[data-testid=model-pill\] > span:first-child::before/)
  assert.match(css, /\[data-testid=reasoning-pill\] > span:first-child::before/)
  assert.match(css, /\.aui-md \{ font-family: var\(--pg-book\);/)

  // Landing screen (dead-centered dock padding, crown seat, principle) & single Space-style newcomer guard — ZERO other :has() rules anywhere in PAGAN_CUSTOM_CSS.
  assert.match(css, /\[data-chat-landing='true'\] \[data-slot='composer-dock'\]\[data-redesigned-composer\]:not\(\[data-popped-out\]\) \{ padding-top: min\(230px, 26vh\); \}/)
  assert.match(css, /\[data-chat-landing='true'\] \[data-slot='composer-dock'\]\[data-redesigned-composer\]:not\(\[data-popped-out\]\)::before \{\s*content: ''; order: -2; width: 120px; height: 80px;/)
  assert.match(css, /\[data-chat-landing='true'\] \[data-slot='composer-dock'\]\[data-redesigned-composer\]:not\(\[data-popped-out\]\)::after \{\s*content: var\(--pg-principle, /)
  assert.match(css, /\[data-chat-landing='true'\] \.discovery-landing-greeting\[data-moment\] \{ display: none; \}/)
  assert.match(css, /:has\(> \.discovery-landing-greeting:not\(\[data-moment\]\)\)::after \{ content: none; \}/)
  const allowedGuard = ':has(> .discovery-landing-greeting:not([data-moment]))'
  assert.ok(css.includes(allowedGuard), 'expected the single landing newcomer :has() guard')
  assert.doesNotMatch(css.replaceAll(allowedGuard, ''), /:has\(/, 'found unexpected :has() rule outside the landing newcomer guard')

  // Space-style Horizontal Close -> Open Aperture (#pagan-aperture) CSS: top/bottom shutters, seam hairlines, horizontal beam, sweep/open phases, light mode, motion opt-outs.
  assert.match(css, /#pagan-aperture \{\s*position: absolute; inset: 0; z-index: 9999; pointer-events: none; overflow: hidden; contain: strict;\s*\}/)
  assert.match(css, /#pagan-aperture :is\(\.pg-ap-top, \.pg-ap-bottom\) \{\s*position: absolute; left: 0; right: 0; height: 50%; background: #000; will-change: transform;\s*\}/)
  assert.match(css, /\[data-pagan-mode='light'\] #pagan-aperture :is\(\.pg-ap-top, \.pg-ap-bottom\) \{ background: #fff; \}/)
  assert.match(css, /#pagan-aperture \.pg-ap-top \{ top: 0; \}/)
  assert.match(css, /#pagan-aperture \.pg-ap-bottom \{ bottom: 0; \}/)
  assert.match(css, /#pagan-aperture :is\(\.pg-ap-top, \.pg-ap-bottom\)::after \{[^}]*height: 1px;[^}]*linear-gradient\(to right, transparent, color-mix\(in srgb, var\(--pg-acc\) 75%, transparent\) 22%, var\(--pg-acc\) 50%, color-mix\(in srgb, var\(--pg-acc\) 75%, transparent\) 78%, transparent\)/)
  assert.match(css, /#pagan-aperture \.pg-ap-top::after \{ bottom: 0; \}/)
  assert.match(css, /#pagan-aperture \.pg-ap-bottom::after \{ top: 0; \}/)
  assert.match(css, /#pagan-aperture \.pg-ap-h \{[^}]*top: 50%; left: 0; right: 0; height: 2px; margin-top: -1px;/)
  assert.match(css, /#pagan-aperture\[data-phase='sweep'\] \.pg-ap-top \{ animation: pg-ap-top-sweep 1\.05s both; \}/)
  assert.match(css, /#pagan-aperture\[data-phase='sweep'\] \.pg-ap-bottom \{ animation: pg-ap-bottom-sweep 1\.05s both; \}/)
  assert.match(css, /#pagan-aperture\[data-phase='sweep'\] \.pg-ap-h \{ animation: pg-ap-beam-sweep 1\.05s/)
  assert.match(css, /#pagan-aperture\[data-phase='open'\] \.pg-ap-top \{ animation: pg-ap-top-open 0\.68s cubic-bezier\(0\.75, 0, 0\.2, 1\) 0\.24s both; \}/)
  assert.match(css, /#pagan-aperture\[data-phase='open'\] \.pg-ap-bottom \{ animation: pg-ap-bottom-open 0\.68s cubic-bezier\(0\.75, 0, 0\.2, 1\) 0\.24s both; \}/)
  assert.match(css, /#pagan-aperture\[data-phase='open'\] \.pg-ap-h \{ animation: pg-ap-beam-open 0\.42s cubic-bezier\(0\.22, 1, 0\.36, 1\) both; \}/)
  assert.match(css, /@keyframes pg-ap-top-sweep \{[\s\S]*?22% \{ transform: translateY\(0\); \}[\s\S]*?38% \{ transform: translateY\(0\);[\s\S]*?100% \{ transform: translateY\(-100%\); \}/)
  assert.match(css, /@keyframes pg-ap-bottom-sweep \{[\s\S]*?22% \{ transform: translateY\(0\); \}[\s\S]*?38% \{ transform: translateY\(0\);[\s\S]*?100% \{ transform: translateY\(100%\); \}/)
  assert.match(css, /@keyframes pg-ap-beam-sweep \{[\s\S]*?0%, 18% \{ opacity: 0; transform: scaleX\(0\); \}[\s\S]*?34% \{ opacity: 1; transform: scaleX\(1\); \}[\s\S]*?52%, 100% \{ opacity: 0; transform: scaleX\(1\); \}/)
  assert.match(css, /@keyframes pg-ap-top-open \{[\s\S]*?translateY\(0\)[\s\S]*?translateY\(-100%\)/)
  assert.match(css, /@keyframes pg-ap-bottom-open \{[\s\S]*?translateY\(0\)[\s\S]*?translateY\(100%\)/)
  assert.match(css, /@keyframes pg-ap-beam-open \{[\s\S]*?scaleX\(0\)[\s\S]*?scaleX\(1\)/)
  assert.doesNotMatch(css, /\.pg-ap-tl|\.pg-ap-tr|\.pg-ap-bl|\.pg-ap-br|\.pg-ap-v/)
  assert.match(css, /\[data-pagan-motion='off'\] #pagan-aperture \{ display: none !important; \}/)

  // Core minimal Tier II accents kept.
  assert.match(css, /--portal-sidebar-panel-background: var\(--pg-ash\);/)
  assert.match(css, /\[data-slot=global-nav\]\.portal-rail \{ background: #000; \}/)
  assert.match(css, /\[data-slot=global-nav-badge\]::before \{\s*content: '☿';/)
  assert.match(css, /\[data-slot=composer-root\]:focus-within \[data-slot=composer-surface\] \{ border-color: var\(--pg-acc-dim\); box-shadow: 0 -14px 30px -18px color-mix\(in srgb, var\(--pg-acc\) 55%, transparent\); \}/)
  assert.match(css, /\.portal-composer-edge \{ background: linear-gradient\(to right, #000, [^}]*var\(--pg-acc\)\); \}/)
  assert.match(css, /\.portal-composer-queue ~ \.portal-composer-stop \{ display: none; \}/)
  assert.match(css, /\[data-slot=aui_response-group\]::before \{\s*content: 'Hermes';/)
  assert.match(css, /\[data-slot=aui_user-message-root\] \{ position: relative !important; top: auto !important; \}/)
  assert.match(css, /\.sticky-human-clamp \{ max-height: none !important; overflow: visible !important; cursor: auto; -webkit-mask-image: none !important; mask-image: none !important; \}/)
  assert.match(css, /\[data-sticky-prompt-clip\] \{ clip-path: none !important; \}/)
  assert.match(css, /\[data-slot='aui_sticky-prompt-edge'\] \{ display: none !important; \}/)
  assert.match(css, /\[data-slot=aui_user-message-root\] \.composer-human-message \{ background: transparent; border-color: transparent; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; padding-inline: 0; \}/)
  assert.match(css, /\[data-slot=aui_user-message-root\] \[data-slot=aui_user-message-text\] \{ text-align: right; \}/)

  // Pure-CSS Spine of Light (dead-center 50% default) + movable drag handle on wide viewports (open chat only, zero JS loops / zero extra :has()).
  assert.match(css, /--pg-pos:\s*0\.5;/)
  assert.match(css, /--pg-gap:\s*26px;/)
  assert.match(css, /--pg-crown:\s*url\("data:image\/svg\+xml,%3Csvg xmlns='http:\/\/www\.w3\.org\/2000\/svg' viewBox='0 0 120 80'/)
  assert.match(css, /#pagan-spine-handle \{ display: none; \}/)
  assert.match(css, /@media \(min-width: 960px\)/)
  const chatOpen = `\\[data-chat-surface\\]:not\\(\\[data-chat-landing='true'\\]\\)`
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_thread-content\\] \\{ position: relative; padding-top: 80px; --sticky-human-top: 72px; \\}`))
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_thread-content\\]::before \\{\\s*content: ''; position: absolute; left: calc\\(var\\(--pg-pos\\) \\* \\(100% - 2rem\\) \\+ 1rem\\); top: 50px; bottom: 24px;[^}]*background: linear-gradient\\(var\\(--pg-acc\\), var\\(--pg-acc\\) calc\\(100% - 24px\\), transparent\\);`))
  // The crown is pinned at the head of the chat with a veil beneath it; the spine ends in the crown.
  assert.doesNotMatch(css, /aui_thread-content\]::after/)
  assert.match(css, new RegExp(`${chatOpen} #pagan-crown \\{\\s*display: block; position: absolute; left: 0; right: var\\(--portal-scrollbar-size, 0px\\); top: 0; height: 76px;\\s*z-index: 46; pointer-events: none;\\s*background: linear-gradient\\(var\\(--pg-veil\\), var\\(--pg-veil\\) 40px, transparent\\);\\s*--pg-spine-x: calc\\(var\\(--pg-col-left, 0px\\) \\+ var\\(--pg-pos\\) \\* \\(var\\(--pg-col-w, 100%\\) - 2rem\\) \\+ 1rem\\);`))
  assert.match(css, new RegExp(`${chatOpen} #pagan-crown::before \\{\\s*content: ''; position: absolute; left: var\\(--pg-spine-x\\); top: 50px; bottom: 0;`))
  assert.match(css, new RegExp(`${chatOpen} #pagan-crown::after \\{\\s*content: ''; position: absolute; left: var\\(--pg-spine-x\\); top: 10px;\\s*width: 64px; height: 42px; margin-left: -32px;\\s*background: var\\(--pg-acc\\); opacity: 0\\.88;\\s*-webkit-mask: var\\(--pg-crown\\) center \\/ contain no-repeat; mask: var\\(--pg-crown\\) center \\/ contain no-repeat;\\s*filter: var\\(--pg-star\\);`))
  assert.match(css, /--pg-veil:\s*#000;/)
  assert.match(css, /--pg-veil:\s*#fff;/)
  assert.match(css, /:is\(#pagan-spine-handle, #pagan-crown\) \{ display: none; \}/)
  assert.match(css, /:not\(\[data-pagan-badge='show'\]\) \[data-slot=chat-agent-chip-anchor\] \{ display: none !important; \}/)
  assert.match(css, /\[data-chat-surface\]\[data-pagan-sending\] \[data-slot=aui_thread-content\]::before,\s*[^\n]*\[data-chat-surface\]\[data-pagan-sending\] #pagan-crown \{ opacity: 0 !important; \}/)
  assert.match(css, new RegExp(`${chatOpen} #pagan-spine-handle \\{\\s*display: block; position: absolute; left: calc\\(var\\(--pg-pos\\) \\* \\(100% - 2rem\\) \\+ 1rem\\);\\s*top: 50px; bottom: 24px; width: 16px; margin-left: -8px; z-index: 45;\\s*cursor: col-resize; touch-action: none; outline: none; background: transparent;\\s*\\}`))
  assert.match(css, new RegExp(`${chatOpen} #pagan-spine-handle::after \\{\\s*content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 4px; margin-left: -2px;\\s*border-radius: 2px; pointer-events: none; opacity: 0; transition: opacity 0\\.18s ease;\\s*background: linear-gradient\\(var\\(--pg-acc\\), var\\(--pg-acc\\) calc\\(100% - 24px\\), transparent\\);\\s*box-shadow: 0 0 10px 2px color-mix\\(in srgb, var\\(--pg-acc\\) 75%, transparent\\), 0 0 22px 4px color-mix\\(in srgb, var\\(--pg-acc\\) 35%, transparent\\);\\s*\\}`))
  assert.match(css, new RegExp(`${chatOpen} #pagan-spine-handle:is\\(:hover, :focus-visible, \\[data-dragging\\]\\)::after \\{ opacity: 1; \\}`))
  assert.match(css, /\[data-chat-surface\]\[data-pagan-sending\] #pagan-spine-handle \{ display: none; \}/)
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_user-message-root\\] \\{\\s*padding-right: calc\\(\\(1 - var\\(--pg-pos\\)\\) \\* 100% \\+ 1rem \\+ var\\(--pg-gap\\)\\) !important;\\s*\\}`))
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_user-message-root\\] \\[data-slot=aui_user-bubble-actions\\] \\{ align-items: flex-end; \\}`))
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_user-bubble-tail\\] \\{\\s*inset: 0 0 auto auto !important; height: 20px; align-items: center; opacity: 1 !important;\\s*\\}`))
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_user-message-root\\] \\.composer-human-message \\{ overflow: visible; padding-top: 24px; \\}`))
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_user-message-root\\] \\.composer-human-message::after \\{\\s*content: ''; position: absolute; right: calc\\(-1 \\* var\\(--pg-gap\\) - 4px\\); top: 6px; width: 8px; height: 8px; box-sizing: border-box;[^}]*background: #000;`))
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_response-group\\] \\{\\s*position: relative; width: auto; max-width: none;\\s*margin-left: calc\\(var\\(--pg-pos\\) \\* 100% \\+ var\\(--pg-gap\\)\\);\\s*\\}`))
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=aui_response-group\\]::after \\{[^}]*transform: rotate\\(45deg\\); filter: var\\(--pg-star\\);`))
  assert.match(css, new RegExp(`${chatOpen} \\[data-slot=tool-approval-stack\\] \\{\\s*position: relative; z-index: 3; width: min\\(400px, 92%\\); max-width: none;`))
  // Snapped spine: split-only layout rules are gated off, the stream layout puts the spine on a left rail.
  const split = `:not\\(\\[data-pagan-spine='stream'\\]\\)`
  const stream = `\\[data-pagan-spine='stream'\\]`
  assert.match(css, new RegExp(`${split} ${chatOpen} \\[data-slot=aui_user-message-root\\] \\{\\s*padding-right`))
  assert.match(css, new RegExp(`${split} ${chatOpen} \\[data-slot=aui_response-group\\] \\{\\s*position: relative; width: auto; max-width: none;\\s*margin-left`))
  assert.match(css, new RegExp(`${split} ${chatOpen} \\[data-slot=tool-approval-stack\\] \\{`))
  assert.match(css, /--pg-rail:\s*34px;/)
  assert.match(css, new RegExp(`${stream} ${chatOpen} \\[data-slot=aui_thread-content\\] \\{ padding-left: calc\\(var\\(--pg-rail\\) \\+ var\\(--pg-gap\\)\\); \\}`))
  assert.match(css, new RegExp(`${stream} ${chatOpen} #pagan-spine-handle \\{ left: var\\(--pg-rail\\); \\}`))
  assert.match(css, new RegExp(`${stream} ${chatOpen} #pagan-crown \\{ --pg-spine-x: calc\\(var\\(--pg-col-left, 0px\\) \\+ var\\(--pg-rail\\)\\); \\}`))
  assert.match(css, new RegExp(`${stream} ${chatOpen} \\[data-slot=aui_response-group\\]::after \\{`))
  assert.match(css, new RegExp(`${stream} ${chatOpen} \\[data-slot=aui_user-message-root\\]::before \\{`))
  assert.match(css, new RegExp(`\\[data-pagan-mode='light'\\] ${chatOpen} \\[data-slot=aui_user-message-root\\] \\.composer-human-message::after \\{ background: #fff; \\}`))
  // Self-improvement review row stays on Hermes's side of the spine (split only).
  assert.match(css, new RegExp(`${split} ${chatOpen} \\[data-slot=aui_system-message-root\\]\\[data-review-entrance\\] \\{\\s*width: auto; max-width: none; margin-left: calc\\(var\\(--pg-pos\\) \\* 100% \\+ var\\(--pg-gap\\)\\);`))
  // Slim scrollbar: 10px hit area, no bookmark swallowtail.
  assert.match(css, /\[data-slot=aui_thread-viewport\]::-webkit-scrollbar \{ width: 10px; height: 10px; \}/)
  assert.doesNotMatch(css, /left bottom \/ 50% 7px/)
  // Chat transcript scrollbar: strictly scoped to [data-slot=aui_thread-viewport], never universal/unscoped.
  assert.match(css, /\[data-slot=aui_thread-viewport\]::-webkit-scrollbar-thumb/)
  assert.doesNotMatch(css, /\*\s*::-webkit-scrollbar/)
  assert.doesNotMatch(css, /(^|[,\s{])::-webkit-scrollbar/)
  for (const m of css.matchAll(/([^\s,{]+)::-webkit-scrollbar/g)) {
    assert.equal(m[1], '[data-slot=aui_thread-viewport]', `unexpected scrollbar target: ${m[0]}`)
  }
  // Sidebar typography & project-tree hairlines (dark + light wordmark).
  assert.match(css, /\.portal-sidebar-wordmark \{ font: 500 calc\(12px \* var\(--pg-type\)\)\/1 var\(--pg-caps\); letter-spacing: 0\.32em; text-transform: uppercase; color: #a39f96; \}/)
  assert.match(css, /\.portal-sidebar \[data-slot=agent-heading\]\[data-active-agent\] \{ --portal-agent-card-rule: var\(--pg-acc-dim\); \}/)
  assert.match(css, /\[data-slot=row-button\] \[data-slot=session-title\] \{ font-size: calc\(var\(--portal-type-ui-size\) \* 1\.04\); font-weight: 500; \}/)
  assert.match(css, /\.portal-project-row \.portal-project-name \{ font-weight: 600; letter-spacing: 0\.01em; \}/)
  assert.match(css, /\.portal-project-group\[data-open\] > \.portal-project-item \.portal-project-row svg:first-child \{ color: var\(--pg-acc\); \}/)
  assert.match(css, /\.portal-project-chats \{ position: relative; margin-left: 18px; padding-left: 6px !important; \}/)
  assert.match(css, /\.portal-project-chats::before \{ content: ''; position: absolute; left: 0; top: 2px; bottom: 8px; width: 1px; background: linear-gradient\(var\(--pg-acc-dim\), color-mix\(in srgb, var\(--pg-acc-dim\) 25%, transparent\)\); \}/)
  assert.match(css, /\.portal-project-chats \.portal-session-row::before \{ content: ''; position: absolute; inset: auto; left: -6px; top: 50%; width: 8px; height: 1px; border-radius: 0; background: var\(--pg-acc-dim\); opacity: 0\.7; z-index: 0; \}/)
  assert.match(css, /\[data-pagan-mode='light'\] \.portal-sidebar-wordmark \{ color: #6f6a60; \}/)
  assert.match(css, /\[data-pagan-motion='off'\][^{]*\{ animation: none !important; \}/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)

  // Quicksilver starlight glow: defined on Silver tone, applied to key glyphs/accents, reset in light mode.
  assert.match(css, /\[data-pagan-tone='silver'\]\s*\{[^}]*--pg-star:\s*drop-shadow\([^}]*--pg-star-text:\s*0 0 6px/)
  assert.match(css, /\[data-pagan-mode='light'\] body\s*\{[^}]*--pg-star:\s*none;[^}]*--pg-star-text:\s*none;/)
  assert.match(css, /\[data-slot=global-nav-badge\]::before\s*\{[^}]*text-shadow:\s*var\(--pg-star-text\);/)
  assert.match(css, /\[data-slot=aui_response-group\]::before\s*\{[^}]*text-shadow:\s*var\(--pg-star-text\);/)
  assert.match(css, /:is\(\.portal-composer-send, \.portal-composer-stop, \.portal-composer-talk, \.portal-composer-queue\)\s*\{[^}]*filter:\s*var\(--pg-star\);/)
  assert.match(css, /\.aui-md ul > li::before\s*\{[^}]*filter:\s*var\(--pg-star\);/)

  // Side-panel & tab-header ash (dark mode) and Carrara marble (light mode), pure CSS with no :has() or fixed !important.
  const panelSel = `\\[data-tree-group\\]\\[data-window-end\\]:not\\(\\[data-window-start\\], \\[data-pane-host\\], \\[data-composer-owner\\], \\[data-zone-pane='sessions'\\]\\)`
  assert.match(css, new RegExp(`${panelSel} \\{ background: var\\(--pg-ash\\) !important; \\}`))
  assert.match(css, new RegExp(`${panelSel} > \\[data-panel-header\\]::before \\{ background: var\\(--pg-ash\\); \\}`))
  assert.match(css, /\[data-tree-group\]:not\(\[data-zone-pane='sessions'\]\) > \[data-panel-header\] \{ background-color: var\(--pg-ash\); \}/)
  assert.match(css, new RegExp(`\\[data-pagan-mode='light'\\] :is\\(\\[data-tree-group\\]\\[data-zone-pane='sessions'\\], ${panelSel}, \\[data-panel-header\\]\\) \\{\\s*background: #f1efea url\\("[^"]+"\\) center / cover !important;\\s*\\}`))
  assert.match(css, new RegExp(`\\[data-pagan-mode='light'\\] ${panelSel} > \\[data-panel-header\\]::before \\{ background: transparent; \\}`))
  assert.match(css, new RegExp(`\\[data-pagan-mode='light'\\] :is\\(\\[data-tree-group\\]\\[data-zone-pane='sessions'\\], ${panelSel}\\) \\{ box-shadow: inset 0 0 0 1px rgba\\(24, 21, 16, 0\\.05\\); \\}`))

  // #10 Tool approval card (static lean version: caduceus token, medallion crest, serif title, caps buttons, light mode).
  assert.match(css, /--pg-caduceus:\s*url\("data:image\/svg\+xml,/)
  assert.match(css, /\[data-slot=tool-approval-stack\] \[data-slot=card-stack\] > \* \{ margin-top: 18px; overflow: visible; border-radius: 2px; border-color: var\(--pg-acc\) !important; background: #030303; \}/)
  assert.match(css, /\[data-slot=tool-approval-card\] \{ position: relative; padding-top: 16px; \}/)
  assert.match(css, /\[data-slot=tool-approval-card\]::before \{ content: ''; position: absolute; left: 50%; top: -18px; width: 34px; height: 34px; transform: translateX\(-50%\); border: 1px solid var\(--pg-acc\); border-radius: 50%; background: #000; box-shadow: 0 0 0 4px #000; \}/)
  assert.match(css, /\[data-slot=tool-approval-card\]::after \{ content: ''; position: absolute; left: 50%; top: -12px; width: 22px; height: 22px; transform: translateX\(-50%\); background: var\(--pg-acc\); -webkit-mask: var\(--pg-caduceus\) center \/ contain no-repeat; mask: var\(--pg-caduceus\) center \/ contain no-repeat; \}/)
  assert.match(css, /\[data-slot=tool-approval-card\] > div:first-child \{ justify-content: center; font: 500 18px\/1 var\(--pg-serif\); letter-spacing: 0\.02em; color: #ece9e2; \}/)
  assert.match(css, /\[data-slot=tool-approval-card\] > div:first-child svg \{ display: none; \}/)
  assert.match(css, /\[data-slot=tool-approval-card\] pre, [^\n]*\[data-slot=tool-approval-target\] \{ text-align: center; color: #dfe6ea; \}/)
  assert.match(css, /\[data-slot=tool-approval-actions\] \{ justify-content: center; gap: 8px; padding-bottom: 12px; \}/)
  assert.match(css, /\[data-slot=tool-approval-actions\] \[data-slot=button\] \{ border-radius: 2px; padding: 8px 12px; font: 500 10px\/1 var\(--pg-caps\); letter-spacing: 0\.16em; text-transform: uppercase; \}/)
  assert.match(css, /\[data-slot=tool-approval-actions\] \[data-slot=button\]\[data-variant=default\] \{ background: var\(--pg-acc\); color: var\(--pg-on-acc\); \}/)
  assert.match(css, /\[data-pagan-mode='light'\] \[data-slot=tool-approval-stack\] \[data-slot=card-stack\] > \* \{ background: #faf8f3; \}/)
  assert.match(css, /\[data-pagan-mode='light'\] \[data-slot=tool-approval-card\]::before \{ background: #fff; box-shadow: 0 0 0 4px #fff; \}/)
  assert.match(css, /\[data-pagan-mode='light'\] \[data-slot=tool-approval-card\] > div:first-child \{ color: #181510; \}/)
  assert.match(css, /\[data-pagan-mode='light'\] :is\(\[data-slot=tool-approval-card\] pre, \[data-slot=tool-approval-target\]\) \{ color: #2a261f; \}/)

  // #11 Work trail styling (static lean version: italic serif thinking row, timeline rail & check nodes, mono timers, caps summary pill, light mode).
  assert.match(css, /\[data-slot=aui_thinking-disclosure\] \[data-slot=disclosure-row-toggle\] > span > span > span:first-child \{ flex: none; overflow: visible; padding-right: 2px; font: italic 400 calc\(var\(--conversation-tool-font-size\) \* 1\.18\) var\(--pg-serif\); color: #a39f96; \}/)
  assert.match(css, /\[data-slot=tool-block\]\[data-tool-row\] \{ position: relative; padding-left: 22px; \}/)
  assert.match(css, /\[data-slot=tool-block\]\[data-tool-row\]::before \{ content: ''; position: absolute; left: 6px; top: 0; bottom: 0; width: 1px; background: #2a2a31; \}/)
  assert.match(css, /\[data-slot=tool-block\]\[data-tool-row\]::after \{ content: '✓'; position: absolute; left: 0; top: calc\(var\(--conversation-line-height, 1\.5em\) \/ 2 - 7px\); width: 13px; height: 13px; border: 1px solid var\(--pg-acc-dim\); border-radius: 50%; background: #000; color: var\(--pg-acc\); font: 8px\/12px var\(--portal-font-body\); text-align: center; \}/)
  assert.match(css, /\[data-slot=tool-block\]\[data-tool-row\] \[data-slot=tool-glyph\] \{ display: none; \}/)
  assert.match(css, /\[data-slot=tool-duration\], [^\n]*\[data-slot=activity-timer\] \{ font-family: var\(--dt-font-mono\); \}/)
  assert.match(css, /\[data-slot=aui_turn-work-summary\] \[data-slot=disclosure-row-toggle\] \{ border: 1px solid var\(--pg-acc-dim\); border-radius: 999px; padding: 2px 10px; font: 500 10px\/1\.6 var\(--pg-caps\); letter-spacing: 0\.14em; text-transform: uppercase; \}/)
  assert.match(css, /\[data-pagan-mode='light'\] \[data-slot=tool-block\]\[data-tool-row\]::before \{ background: #e2ded6; \}/)
  assert.match(css, /\[data-pagan-mode='light'\] \[data-slot=tool-block\]\[data-tool-row\]::after \{ background: #fff; \}/)
  assert.match(css, /\[data-pagan-mode='light'\] \[data-slot=tool-block\] \[data-slot=tool-title\] \{ color: #6f6a60; \}/)
  assert.match(css, /\[data-pagan-mode='light'\] \[data-slot=aui_thinking-disclosure\] \[data-slot=disclosure-row-toggle\] > span > span > span:first-child \{ color: #6f6a60; \}/)

  // Heavy / retired blocks are completely gone.
  assert.doesNotMatch(css, /#pagan-fx/)
  assert.doesNotMatch(css, /data-pagan-staff/)
  assert.doesNotMatch(css, /data-pagan-live/)
  assert.doesNotMatch(css, /data-pagan-fold/)
  assert.doesNotMatch(css, /data-pagan-chats/)
  assert.doesNotMatch(css, /data-pagan-zone/)
  assert.doesNotMatch(css, /pagan-ribbon/)
  assert.doesNotMatch(css, /pagan-breathe/)
  assert.doesNotMatch(css, /pagan-pulse/)
  assert.doesNotMatch(css, /fixed !important/)
  assert.doesNotMatch(css, /::first-letter/)
  assert.doesNotMatch(css, /Speak, friend/)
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

test('long prompts pure logic: fold past five lines, never a prompt of exactly five', async () => {
  const { promptFolds, PROMPT_FOLD_LINES } = await import('../src/logic')
  assert.equal(PROMPT_FOLD_LINES, 5)
  assert.equal(promptFolds(5 * 24, 24), false)
  assert.equal(promptFolds(5 * 24 + 4, 24), false)
  assert.equal(promptFolds(6 * 24, 24), true)
  assert.equal(promptFolds(600, 0), false)
  assert.equal(sanitizePrefs({ chatsFolded: true }).chatsFolded, true)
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
  assert.equal(registered.filter(c => c.area === 'palette').length, 3)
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

test('performance guards: static astrolabe+crown backdrop, zero document.body MutationObservers, zero loops', () => {
  const orrerySrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'orrery.ts'), 'utf8')
  const overlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'overlay.ts'), 'utf8')
  for (const [name, src] of [['orrery.ts', orrerySrc], ['overlay.ts', overlaySrc]] as const) {
    assert.doesNotMatch(src, /\bcreateBudgetedLoop\b/, `${name} must not use createBudgetedLoop`)
    assert.doesNotMatch(src, /\brequestAnimationFrame\b/, `${name} must not use requestAnimationFrame`)
    assert.doesNotMatch(src, /observe\(\s*document\.body/, `${name} must not observe document.body`)
    assert.doesNotMatch(src, /subtree\s*:\s*true/, `${name} must not use subtree:true MutationObservers`)
    assert.doesNotMatch(src, /createElement\(['"]canvas['"]\)/, `${name} must not create a canvas`)
    assert.doesNotMatch(src, /addEventListener\([^,]+,\s*['"]input['"]/, `${name} must not attach input listeners`)
    assert.doesNotMatch(src, /addEventListener\([^,]+,\s*['"]scroll['"]/, `${name} must not attach scroll listeners`)
    assert.doesNotMatch(src, /\.innerText\b/, `${name} must not read innerText`)
    assert.doesNotMatch(src, /\.cloneNode\s*\(/, `${name} must not call cloneNode`)
    assert.doesNotMatch(src, /blur\s*\(/, `${name} must not use filter: blur()`)
    assert.doesNotMatch(src, /pagan-fx/, `${name} must not mount #pagan-fx`)
  }
  assert.match(orrerySrc, /contain:strict/)
  assert.doesNotMatch(orrerySrc, /watchedDock|watchDock/)
  assert.doesNotMatch(orrerySrc, /resizeObs[^;\n]*\.observe\(\s*dock\s*\)/)
  assert.match(orrerySrc, /<svg viewBox=/)
  assert.match(orrerySrc, /M53 26L4 20L11 28L53 32Z/, 'orrery.ts renders the caduceus crown inline')
})

test('Axis rook-move and Astrolabe SVG geometry: exact seat placement, crown handoff, and rook legs', async () => {
  const { AXIS, JEWEL_Y, LANDING_CROWN, STAFF_CROWN } = await import('../src/logic')
  const bundlePath = path.resolve(process.cwd(), 'desktop', 'plugin.js')
  assert.ok(fs.existsSync(bundlePath), 'expected built desktop/plugin.js')
  const code = fs.readFileSync(bundlePath, 'utf8')
  const uri = (src: string) => `data:text/javascript;base64,${Buffer.from(src, 'utf8').toString('base64')}`
  const sdk = uri(`
    const atom = v => ({ get: () => v, subscribe: () => () => {} });
    export const THEMES_AREA = 'themes', PALETTE_AREA = 'palette', APPEARANCE_AREAS = { extra: 'appearance.extra' };
    export const requestTheme = () => true, haptic = () => {}, Badge = 'span', Button = 'button', Switch = 'input';
    export const useTheme = () => ({ theme: { name: 'pagan' }, themeName: 'pagan', setTheme() {} });
    export const host = { state: { busy: atom(false) } };
  `)
  const react = uri(`export const useSyncExternalStore = (_s, g) => g(); export const useState = v => [v, () => {}]; export const useEffect = () => {};`)
  const jsx = uri(`export const jsx = (type, props) => ({ type, props }); export const jsxs = jsx; export const Fragment = 'F';`)
  const { buildAstrolabeSvg, computeRookMove, GLIDE } = await import(
    uri(
      code
        .replace(/from\s*["']@hermes\/plugin-sdk["']/g, `from "${sdk}"`)
        .replace(/from\s*["']react\/jsx-runtime["']/g, `from "${jsx}"`)
        .replace(/from\s*["']react["']/g, `from "${react}"`)
    )
  )

  const spineCrown = { x: 368, y: 10, w: STAFF_CROWN.w, h: STAFF_CROWN.h }
  const landingSeat = { x: 540, y: 220, w: LANDING_CROWN.w, h: LANDING_CROWN.h }

  // New Chat (upright = false): slides horizontally along top first (still small), then descends to seat.
  const toLanding = computeRookMove(spineCrown, landingSeat, false, AXIS.descend)
  assert.equal(toLanding.along, AXIS.slide)
  assert.equal(toLanding.total, AXIS.slide + AXIS.descend)
  assert.equal(toLanding.frames.length, 3)
  assert.equal(toLanding.frames[0]!.easing, GLIDE)
  assert.equal(toLanding.frames[1]!.offset, AXIS.slide / (AXIS.slide + AXIS.descend))
  assert.match(String(toLanding.frames[1]!.transform), /scale\(0\.5333\)/, 'stays staff-crown size during horizontal leg')
  assert.equal(toLanding.frames[2]!.transform, 'none')

  // Centered spine: skips horizontal leg cleanly (2 keyframes).
  const centeredSpine = { x: 568, y: 10, w: STAFF_CROWN.w, h: STAFF_CROWN.h }
  const centeredMove = computeRookMove(centeredSpine, landingSeat, false, AXIS.descend)
  assert.equal(centeredMove.along, 0)
  assert.equal(centeredMove.total, AXIS.descend)
  assert.equal(centeredMove.frames.length, 2)

  // First-Send (upright = true): climbs straight up first (scaling to 1), then slides horizontally to spine.
  const toSpine = computeRookMove(landingSeat, spineCrown, true, AXIS.climb)
  assert.equal(toSpine.along, AXIS.slide)
  assert.equal(toSpine.total, AXIS.climb + AXIS.slide)
  assert.equal(toSpine.frames.length, 3)
  assert.equal(toSpine.frames[1]!.offset, AXIS.climb / (AXIS.climb + AXIS.slide))
  assert.match(String(toSpine.frames[1]!.transform), /0px\) scale\(1\)/, 'reaches top at staff-crown scale before sliding')
  assert.equal(toSpine.frames[2]!.transform, 'none')

  // Astrolabe SVG: crown dead-center in landingSeat, horizon 30px below bar, hideCrown toggles opacity:0.
  const cx = landingSeat.x + landingSeat.w / 2
  const cy = landingSeat.y + landingSeat.h * JEWEL_Y
  const horizon = 510
  const svgShown = buildAstrolabeSvg(1200, 800, cx, cy, horizon, 'rgb(200, 164, 94)', 1, false)
  assert.match(svgShown, new RegExp(`transform="translate\\(${landingSeat.x}\\.00 ${landingSeat.y}\\.00\\)"`))
  assert.match(svgShown, /<g data-pagan-sky /)
  assert.match(svgShown, /<g data-pagan-crown style="transform-origin:60px 13px"/)
  assert.match(svgShown, /y1="510\.00"[^>]*y2="510\.00"/)

  const svgHidden = buildAstrolabeSvg(1200, 800, cx, cy, horizon, 'rgb(200, 164, 94)', 1, true)
  assert.match(svgHidden, /<g data-pagan-crown style="transform-origin:60px 13px;opacity:0"/)
})

test('screen transitions: Horizontal Close -> Open Aperture, microtask first-send observer, and pre-FLIP resting geometry invariant', () => {
  const orrerySrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'orrery.ts'), 'utf8')
  // Pre-FLIP resting geometry invariant: never read dock/bar rects while dock.getAnimations().length > 0,
  // and always render resting landing geometry BEFORE any entrance/FLIP starts.
  assert.match(orrerySrc, /dock\.getAnimations\(\)\.length > 0/)
  assert.match(orrerySrc, /if \(this\.dockAnimating\(dock\)\) return this\.restingSeat/)
  assert.match(orrerySrc, /this\.render\(\)\s+if \(fresh && this\.motionOn\(\)\)/)
  // Axis easings & First-Send timings
  assert.match(orrerySrc, /export const GLIDE = 'cubic-bezier\(\.65,0,\.35,1\)'/)
  assert.match(orrerySrc, /export const SETTLE = 'cubic-bezier\(\.22,1,\.36,1\)'/)
  assert.match(orrerySrc, /export const ACCEL = 'cubic-bezier\(\.55,0,1,\.45\)'/)
  assert.match(orrerySrc, /\bAXIS\.riseAt\b/)
  assert.match(orrerySrc, /\bAXIS\.climb\b/)
  assert.match(orrerySrc, /\bAXIS\.fire\b/)
  assert.match(orrerySrc, /\brookLegs\(/)
  // Space-style Horizontal Close -> Open Aperture mounted in [data-tree-group] (fallback [data-chat-surface])
  assert.match(orrerySrc, /const APERTURE_ID = 'pagan-aperture'/)
  assert.match(orrerySrc, /const TREE_GROUP = '\[data-tree-group\]'/)
  assert.match(orrerySrc, /const APERTURE_SWEEP_MS = 1100/)
  assert.match(orrerySrc, /const APERTURE_OPEN_MS = 980/)
  assert.match(orrerySrc, /target\.closest<HTMLElement>\(TREE_GROUP\) \?\? target/)
  assert.match(orrerySrc, /this\.playAperture\(container, 'sweep'\)/)
  assert.match(orrerySrc, /this\.playAperture\(this\.apertureContainer\(next\) \?\? next, 'open'\)/)
  assert.match(orrerySrc, /el\.dataset\.phase = phase/)
  assert.match(orrerySrc, /class="pg-ap-top"/)
  assert.match(orrerySrc, /class="pg-ap-bottom"/)
  assert.match(orrerySrc, /class="pg-ap-h"/)
  assert.doesNotMatch(orrerySrc, /pg-ap-tl|pg-ap-tr|pg-ap-bl|pg-ap-br|pg-ap-v/)
  assert.match(orrerySrc, /this\.apertureSweepAt = performance\.now\(\)/)
  assert.match(orrerySrc, /this\.clearAperture\(\)/)
  assert.doesNotMatch(orrerySrc, /playLandingEntrance|captureLeaving|playDoubleAperture/)
  // Microtask single-element MutationObserver on surface ONLY for zero 1-frame bottom flash on First-Send
  assert.match(orrerySrc, /obs\.observe\(surface, \{ attributes: true, attributeFilter: \['data-chat-landing'\] \}\)/)
  assert.match(orrerySrc, /this\.clearSendObserver\(\)/)
  assert.match(orrerySrc, /this\.sendFromLanding\(surface\)/)
  // First-prompt send: lift typed words (-34px, 560ms, ACCEL), fade principle aside, Astrolabe exit, upward rook-move, dock FLIP, thread reveal
  assert.match(orrerySrc, /translateY\(-34px\)/)
  assert.match(orrerySrc, /const FADE_OUT_MS = 420/)
  assert.match(orrerySrc, /scale\(1\.04\)/)
  assert.match(orrerySrc, /flyRookCrown\(surface, fromSeat, spineTarget, true, AXIS\.climb, AXIS\.riseAt/)
  assert.match(orrerySrc, /flipDock\(surface, fromBar, AXIS\.climb, AXIS\.riseAt\)/)
  assert.match(orrerySrc, /delay: AXIS\.riseAt \+ AXIS\.climb - 150/)
  assert.match(orrerySrc, /pseudoElement: '::after'/)
  assert.match(orrerySrc, /pseudoElement: '::before'/)
  // Zero 1-frame Spine of Light flash: stamp data-pagan-sending on intent, remove on arrival with spine fire, clean up in deactivate()
  assert.match(orrerySrc, /surface\.setAttribute\('data-pagan-sending', ''\)/)
  assert.match(orrerySrc, /surface\.removeAttribute\('data-pagan-sending'\)/)
  assert.match(orrerySrc, /querySelectorAll\('\[data-pagan-sending\]'\)/)
  // Movable Spine of Light handle (#pagan-spine-handle): dead-center 0.5 default, pointer/keyboard drag, clean teardown
  assert.match(orrerySrc, /const SPINE_HANDLE_ID = 'pagan-spine-handle'/)
  assert.match(orrerySrc, /const SPINE_POS_VAR = '--pg-pos'/)
  assert.match(orrerySrc, /const SPINE_DEFAULT_POS = 0\.5/)
  assert.match(orrerySrc, /parseFloat\(rootCs\.getPropertyValue\(SPINE_POS_VAR\)\) \|\| SPINE_DEFAULT_POS/)
  assert.match(orrerySrc, /document\.documentElement\.style\.setProperty\(SPINE_POS_VAR, String\(SPINE_DEFAULT_POS\)\)/)
  assert.match(orrerySrc, /document\.documentElement\.style\.setProperty\(SPINE_POS_VAR, clampStaff\(pos\)\.toFixed\(4\)\)/)
  assert.match(orrerySrc, /document\.documentElement\.style\.removeProperty\(SPINE_POS_VAR\)/)
  assert.match(orrerySrc, /el\.setAttribute\('role', 'separator'\)/)
  assert.match(orrerySrc, /el\.setAttribute\('aria-orientation', 'vertical'\)/)
  assert.match(orrerySrc, /el\.setAttribute\('aria-label', 'Move spine of light'\)/)
  assert.match(orrerySrc, /el\.addEventListener\('pointerdown'/)
  assert.match(orrerySrc, /el\.setPointerCapture\?\.\(e\.pointerId\)/)
  assert.match(orrerySrc, /el\.setAttribute\('data-dragging', ''\)/)
  assert.match(orrerySrc, /el\.addEventListener\('pointermove'/)
  assert.match(orrerySrc, /el\.addEventListener\('pointerup', stopDrag\)/)
  assert.match(orrerySrc, /el\.addEventListener\('pointercancel', stopDrag\)/)
  assert.match(orrerySrc, /el\.releasePointerCapture\(e\.pointerId\)/)
  assert.match(orrerySrc, /el\.removeAttribute\('data-dragging'\)/)
  assert.match(orrerySrc, /el\.addEventListener\('dblclick'/)
  assert.match(orrerySrc, /el\.addEventListener\('keydown'/)
  assert.match(orrerySrc, /e\.key === 'ArrowLeft'/)
  assert.match(orrerySrc, /e\.key === 'ArrowRight'/)
  assert.match(orrerySrc, /e\.key === 'Home'/)
  // Snap to one stream: persisted split pref mirrored to <html data-pagan-spine='stream'>, cleared on deactivate
  assert.match(orrerySrc, /const SPINE_MODE_ATTR = 'data-pagan-spine'/)
  // Agent badge pref mirrored to <html data-pagan-badge='show'>; pinned crown mounted beside the scroller
  assert.match(orrerySrc, /const BADGE_ATTR = 'data-pagan-badge'/)
  assert.match(orrerySrc, /root\.setAttribute\(BADGE_ATTR, 'show'\)/)
  assert.match(orrerySrc, /document\.documentElement\.removeAttribute\(BADGE_ATTR\)/)
  assert.match(orrerySrc, /const CROWN_ID = 'pagan-crown'/)
  assert.match(orrerySrc, /thread\.closest<HTMLElement>\(VIEWPORT\)\?\.parentElement/)
  assert.match(orrerySrc, /obs\.observe\(stage\)/)
  assert.match(orrerySrc, /this\.crownObs\?\.disconnect\(\)/)
  assert.match(orrerySrc, /const step = spineDrag\(raw, this\.spineSnapped\(\)\)/)
  assert.match(orrerySrc, /updatePrefs\(\{ split: !snapped \}\)/)
  assert.match(orrerySrc, /root\.setAttribute\(SPINE_MODE_ATTR, 'stream'\)/)
  assert.match(orrerySrc, /document\.documentElement\.removeAttribute\(SPINE_MODE_ATTR\)/)
  assert.match(orrerySrc, /this\.syncSpineHandle\(\)/)
  assert.match(orrerySrc, /this\.removeSpineHandle\(\)/)
  // Clean reset in deactivate()
  assert.match(orrerySrc, /this\.sendBar = null/)
  assert.match(orrerySrc, /this\.sendSeat = null/)
  assert.match(orrerySrc, /this\.clearTransients\(\)/)
  // Performance guards remain strictly intact
  assert.doesNotMatch(orrerySrc, /observe\(\s*document\.body/)
  assert.doesNotMatch(orrerySrc, /subtree\s*:\s*true/)
  assert.doesNotMatch(orrerySrc, /\bcreateBudgetedLoop\b/)
  assert.doesNotMatch(orrerySrc, /\brequestAnimationFrame\b/)
  assert.doesNotMatch(orrerySrc, /\.cloneNode\s*\(/)
  assert.doesNotMatch(orrerySrc, /\.innerText\b/)
  assert.doesNotMatch(orrerySrc, /addEventListener\([^,]+,\s*['"]input['"]/)
  assert.doesNotMatch(orrerySrc, /filter\s*:\s*blur|blur\s*\(/)
})
