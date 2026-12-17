/**
 * Pure decision logic for the Pagan plugin. Kept free of DOM and SDK imports so node tests can cover
 * it, and re-exported from plugin.tsx so tests can also reach it through the built bundle.
 */

export const PLUGIN_ID = 'pagan'
export const PLUGIN_LABEL = 'Pagan'
export const THEME_NAME = 'pagan'

/** Mercury Pagan v3: gold in Light, silver (Quicksilver) in Dark, both on true black. */
export const GOLD = '#c8a45e'
export const SILVER = '#cfd7de'
/**
 * Pagan paints the same dark palette for Desktop's Light and Dark settings (the list, header and side
 * panel stay ash either way), except for this one imperceptible step in `muted`. Desktop paints it as
 * `--dt-muted`, so the overlay can tell which setting is live and mark the root for the light rules.
 */
export const MUTED_DARK = '#0e0e11'
export const MUTED_LIGHT = '#0e0e12'

export type Tone = 'gold' | 'silver'
/** Sun (the default) paints gold from sunrise to sunset and silver through the night; Gold or Silver
 *  locks the accent. */
export type ToneChoice = 'sun' | Tone

/** The staff may sit between 15% and 70% of the conversation's width. */
export const STAFF_MIN = 0.15
export const STAFF_MAX = 0.7
/** Below this chat-pane width the staff steps aside and the conversation runs full width. */
export const STAFF_MIN_PANE_PX = 900

/** True when the painted theme is Pagan (including Desktop's mode suffixes and accent retints). */
export function isPaganThemeName(name: string | null | undefined): boolean {
  if (!name) return false
  const normalized = name.replace(/-(light|dark)$/, '')
  return normalized === THEME_NAME || normalized.startsWith(`${THEME_NAME}-accent-`)
}

/** The accent each Desktop mode paints with: the tone in both Light and Dark. */
export function accentsFor(choice: Tone): { light: string; dark: string } {
  return choice === 'silver' ? { light: SILVER, dark: SILVER } : { light: GOLD, dark: GOLD }
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const h = m[1]!.length === 3 ? [...m[1]!].map(c => c + c).join('') : m[1]!
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

function parseColor(value: string): [number, number, number] | null {
  const v = value.trim()
  if (v.startsWith('#')) return parseHex(v)
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

/**
 * Silver or gold, read from the accent Desktop actually painted (`--theme-primary`). Silver is the
 * near-neutral one; it alone gets the starlight glow. Unreadable values count as gold.
 */
export function toneOfColor(value: string | null | undefined): Tone {
  const rgb = value ? parseColor(value) : null
  if (!rgb) return 'gold'
  const [r, g, b] = rgb.map(c => c / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const saturation = max === 0 ? 0 : (max - min) / max
  return saturation < 0.16 ? 'silver' : 'gold'
}

export function clampStaff(value: number): number {
  if (!Number.isFinite(value)) return 0.5
  return Math.min(STAFF_MAX, Math.max(STAFF_MIN, value))
}

/** Dragging the pointer this far left (share of the conversation's width) snaps the spine to the
 *  left edge and the conversation becomes one vertical stream. */
export const SPINE_SNAP_AT = 0.06
/** Dragging a snapped spine back right past the staff's left stop restores the split. */
export const SPINE_UNSNAP_AT = STAFF_MIN

/**
 * One drag step of the Spine of Light. `raw` is the pointer's share of the conversation's width;
 * `snapped` is the current state. The gap between SNAP_AT and UNSNAP_AT keeps it from flickering.
 */
export function spineDrag(raw: number, snapped: boolean): { snapped: boolean; pos: number } {
  if (!Number.isFinite(raw)) return { snapped, pos: 0.5 }
  if (snapped) return raw >= SPINE_UNSNAP_AT ? { snapped: false, pos: clampStaff(raw) } : { snapped: true, pos: STAFF_MIN }
  return raw <= SPINE_SNAP_AT ? { snapped: true, pos: STAFF_MIN } : { snapped: false, pos: clampStaff(raw) }
}

/** The staff divides the conversation only when it is wanted, the pane is wide enough and a chat is open. */
export function staffShown(params: { enabled: boolean; paneWidth: number; landing: boolean }): boolean {
  return params.enabled && !params.landing && params.paneWidth >= STAFF_MIN_PANE_PX
}

/** `mm:ss.t`, the presence's running clock. */
export function clock(ms: number): string {
  // Whole seconds: the presence is refreshed four times a second, not every frame.
  const s = Math.floor(Math.max(0, ms) / 1000)
  const minutes = Math.floor(s / 60)
  const seconds = String(s % 60).padStart(2, '0')
  return `${String(minutes).padStart(2, '0')}:${seconds}`
}

export interface PresenceInputs {
  /** An approval card is waiting. */
  blocked: boolean
  /** The running tool row's own title, e.g. "Running ss -tulpn" (null when no step is running). */
  runningStep: string | null
  /** Reply text is streaming. */
  streaming: boolean
  /** Finished steps so far this turn. */
  doneSteps: number
}

/**
 * The presence's voiced line, in Mercury's words where Desktop gives no more than state, and in the
 * running step's own words when there is one (Desktop already phrases them: "Reading …", "Running …").
 */
export function presenceLine(p: PresenceInputs): string {
  if (p.blocked) return 'Needs you'
  const step = p.runningStep?.replace(/\s+/g, ' ').trim()
  if (step) return `${step.length > 64 ? `${step.slice(0, 63).trimEnd()}` : step.replace(/[.…]+$/, '')}…`
  if (p.streaming) return 'Writing it up…'
  return p.doneSteps ? 'Weighing what he found…' : 'Considering…'
}

export interface HostCandidate<T> {
  host: T
  hidden: boolean
  containsOrigin: boolean
  containsFocus: boolean
  primary: boolean
}

/** One chat pane hosts the overlays: the visible one the user acted in, focused, primary, or first. */
export function chooseHost<T>(candidates: ReadonlyArray<HostCandidate<T>>): T | null {
  const visible = candidates.filter(c => !c.hidden)
  const pick =
    visible.find(c => c.containsOrigin) ??
    visible.find(c => c.containsFocus) ??
    visible.find(c => c.primary) ??
    visible[0]
  return pick ? pick.host : null
}

/* ───────────────────────── the new-chat orrery (orrery.ts) ───────────────────────── */

/** The sky's entrance once the crown has landed: orbits ripple out, stars and horizon follow. */
export const ENTRANCE_MS = 1400
/** How long the orrery's canvas outlives the landing after a send. */
export const SEND_MS = 1300

/**
 * The Axis choreography (ms). One mark, one line: the caduceus crown is the new chat's mark and the
 * head of the staff, and it moves like a rook, one axis at a time, never on a diagonal.
 *
 *   New chat (from the landing appearing): the old chat sinks and the staff draws up into the crown;
 *   the crown slides across the head of the chat to the centre, then descends to its seat above the
 *   principle as the composer rises to meet it; then the sky ripples out of it.
 *   Send (from the conversation appearing): your words lift, the planets align and gather into the
 *   crown as it climbs straight up and the composer sinks; at the top it slides across to the
 *   staff's place, and only then does the staff fire down from it, and a bead fall into the ouroboros.
 */
export const AXIS = {
  /** New chat: the crown waits for the old staff to draw up into it. */
  travelDelay: 460,
  /** One leg along the head of the chat (skipped when the staff stands at the centre). */
  slide: 380,
  /** New chat: the crown's descent to its seat. */
  descend: 620,
  coldSkyAt: 250,
  /** Send: the climb starts, and how long it takes. */
  riseAt: 380,
  climb: 600,
  /** Send: the staff firing down from the crown once it has arrived. */
  fire: 380,
  beadMs: 620
} as const

/** A rook's move: the leg along the head of the chat only when there is somewhere to go. */
export function rookLegs(dx: number, along: number = AXIS.slide): number {
  return Math.abs(dx) < 4 ? 0 : along
}

/** Where the crown's jewel (the orb the planets circle) sits, as a fraction of the crown's height. */
export const JEWEL_Y = 13 / 80
/** Where the staff leaves the crown, as a fraction of the crown's height. */
export const STEM_Y = 24.5 / 80
/** The crown on the new-chat screen, and at the head of the staff. */
export const LANDING_CROWN = { w: 120, h: 80 } as const
export const STAFF_CROWN = { w: 64, h: 42 } as const

export interface Body { glyph: string; name: string; day: string; metal: string; period: number }

/** The six wanderers around Mercury, by their old days and metals (period in seconds per orbit). */
export const BODIES: readonly Body[] = [
  { glyph: '☽', name: 'Moon', day: 'Monday', metal: 'Silver', period: 9 },
  { glyph: '♀', name: 'Venus', day: 'Friday', metal: 'Copper', period: 18 },
  { glyph: '☉', name: 'Sun', day: 'Sunday', metal: 'Gold', period: 28 },
  { glyph: '♂', name: 'Mars', day: 'Tuesday', metal: 'Iron', period: 44 },
  { glyph: '♃', name: 'Jupiter', day: 'Thursday', metal: 'Tin', period: 70 },
  { glyph: '♄', name: 'Saturn', day: 'Saturday', metal: 'Lead', period: 110 }
]

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
export const easeOut = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3)

/** Syzygy: the angle a planet swings to at `t` (0..1), taking the short way to straight above. */
export function syzygyAngle(angle: number, t: number, target = -Math.PI / 2): number {
  const goal = target + Math.round((angle - target) / (2 * Math.PI)) * 2 * Math.PI
  return angle + (goal - angle) * easeOut(t)
}

export const easeIn = (t: number): number => Math.pow(clamp01(t), 3)

/**
 * The sky during an Axis send, `ms` after the conversation appeared: the planets align first, the
 * orbits and horizon go, the stars fade, then the planets gather into the rising crown (1 = in
 * orbit, 0 = inside the crown).
 */
export function sendPhases(ms: number): { align: number; orbits: number; stars: number; gather: number } {
  return {
    align: easeOut(ms / 560),
    orbits: 1 - easeOut(ms / 600),
    stars: 1 - easeOut((ms - 300) / 900),
    gather: 1 - easeIn((ms - 520) / 700)
  }
}

/** Long prompts fold to this many lines, with SHOW ALL under them. */
export const PROMPT_FOLD_LINES = 5

/** True when a prompt `fullHeight` px tall runs past the fold (half a line of slack, so a prompt
 *  of exactly five lines never folds to hide nothing). */
export function promptFolds(fullHeight: number, lineHeight: number): boolean {
  if (!(lineHeight > 0) || !Number.isFinite(fullHeight)) return false
  return fullHeight > lineHeight * (PROMPT_FOLD_LINES + 0.5)
}

/** `#rgb`, `#rrggbb` or `rgb(a)(…)` as channels; null when unreadable. */
export function rgbOf(value: string | null | undefined): [number, number, number] | null {
  const v = (value ?? '').trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v)
  if (hex) {
    const h = hex[1]!.length === 3 ? [...hex[1]!].map(c => c + c).join('') : hex[1]!
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v)
  return m ? [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3]))] : null
}
