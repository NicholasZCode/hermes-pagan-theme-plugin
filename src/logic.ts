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

export type Tone = 'gold' | 'silver'
export type ToneChoice = 'auto' | Tone

/** The staff may sit between 30% and 70% of the conversation's width. */
export const STAFF_MIN = 0.3
export const STAFF_MAX = 0.7
/** Below this chat-pane width the staff steps aside and the conversation runs full width. */
export const STAFF_MIN_PANE_PX = 900

/** True when the painted theme is Pagan (including Desktop's mode suffixes and accent retints). */
export function isPaganThemeName(name: string | null | undefined): boolean {
  if (!name) return false
  const normalized = name.replace(/-(light|dark)$/, '')
  return normalized === THEME_NAME || normalized.startsWith(`${THEME_NAME}-accent-`)
}

/** The accent each Desktop mode paints with. Auto follows Mercury: gold in Light, silver in Dark. */
export function accentsFor(choice: ToneChoice): { light: string; dark: string } {
  if (choice === 'gold') return { light: GOLD, dark: GOLD }
  if (choice === 'silver') return { light: SILVER, dark: SILVER }
  return { light: GOLD, dark: SILVER }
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

/** The staff divides the conversation only when it is wanted, the pane is wide enough and a chat is open. */
export function staffShown(params: { enabled: boolean; paneWidth: number; landing: boolean }): boolean {
  return params.enabled && !params.landing && params.paneWidth >= STAFF_MIN_PANE_PX
}

/** `mm:ss.t`, the presence's running clock. */
export function clock(ms: number): string {
  const s = Math.max(0, ms) / 1000
  const minutes = Math.floor(s / 60)
  const seconds = (s % 60).toFixed(1).padStart(4, '0')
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
