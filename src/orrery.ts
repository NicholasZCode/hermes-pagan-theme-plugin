import { host, type PluginContext } from '@hermes/plugin-sdk'
import {
  AXIS,
  clamp01,
  clampStaff,
  isPaganThemeName,
  JEWEL_Y,
  LANDING_CROWN,
  rgbOf,
  rookLegs,
  spineDrag,
  STAFF_CROWN,
  STAFF_MIN
} from './logic'
import { isExplicitNewChatTarget } from './overlay'
import { getPrefs, subscribePrefs, updatePrefs } from './prefs'

/*
 * Static "Astrolabe Ring + Caduceus Crown" SVG backdrop for the New Chat landing ONLY,
 * paired with a CSS Space-style horizontal Close -> Open Aperture on New Chat and one-shot
 * WAAPI Axis choreography on First-Send from New Chat.
 *
 * Mounted inside the landing `[data-chat-surface][data-chat-landing='true']` at z-index -1 with
 * `contain:strict` so it clips to that pane and paints behind Desktop's composer. Drawn once per
 * geometry/theme change with zero ongoing animation loops, zero `document.body` MutationObservers,
 * zero subtree MutationObservers, zero per-keystroke listeners, and zero DOM cloning.
 *
 * CRITICAL GEOMETRY INVARIANT:
 * Resting landing geometry (crown seat inside `dock::before` and horizon 30px below `bar`) is
 * ALWAYS measured while the dock is at rest BEFORE starting `flipDock()`. While `dock` has
 * active WAAPI animations (`dock.getAnimations().length > 0`), `render()` reuses the cached
 * pre-FLIP resting geometry so the Astrolabe and Crown never drift with the FLIP transform.
 */

const BACKDROP_ID = 'pagan-orrery'
const APERTURE_ID = 'pagan-aperture'
const SPINE_HANDLE_ID = 'pagan-spine-handle'
const SPINE_POS_VAR = '--pg-pos'
const SPINE_DEFAULT_POS = 0.5
/** `<html>` attribute the theme keys the one-stream layout on (absent = side-by-side split). */
const SPINE_MODE_ATTR = 'data-pagan-spine'
/** `<html>` attribute that brings Desktop's agent badge back (absent = hidden under Pagan). */
const BADGE_ATTR = 'data-pagan-badge'
/** The crown pinned at the head of the chat, mounted beside the scroller so it never scrolls away. */
const CROWN_ID = 'pagan-crown'
const VIEWPORT = "[data-slot='aui_thread-viewport']"
const SPINE_RAIL_VAR = '--pg-rail'
const SPINE_RAIL_DEFAULT = 34
const SPINE_TITLE_SPLIT = 'Drag to move the spine · Drag far left to snap into one stream · Double-click to re-centre'
const SPINE_TITLE_STREAM = 'Drag right to split the conversation again · Double-click to split at the centre'
const TREE_GROUP = '[data-tree-group]'
const SURFACE = '[data-chat-surface]'
const LANDING = "[data-chat-surface][data-chat-landing='true']"
const DOCK = "[data-slot='composer-dock']"
const BAR = "[data-slot='composer-surface']"
const INPUT = '[data-slot=composer-rich-input], textarea'
const THREAD = "[data-slot='aui_thread-content']"
const PLACEHOLDER = '[data-slot=portal-composer-placeholder]'
const HIDDEN_PANE = '[data-pane-hidden]'
const QUIET = "[data-slot='composer-dock'], #pagan-orrery"

/** Axis easings (from commit 1564c40): travel (in and out), settle, and leave. */
export const GLIDE = 'cubic-bezier(.65,0,.35,1)'
export const SETTLE = 'cubic-bezier(.22,1,.36,1)'
export const ACCEL = 'cubic-bezier(.55,0,1,.45)'

const APERTURE_SWEEP_MS = 1100
const APERTURE_OPEN_MS = 980
const FADE_OUT_MS = 420
const SPINE_MIN_WIDTH = 960

const CROWN_SVG =
  `<svg viewBox="0 0 120 80" fill="none" stroke="currentColor" aria-hidden="true" style="display:block;width:100%;height:100%">` +
  `<path fill="currentColor" stroke="none" d="M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z"/>` +
  `<path fill="currentColor" stroke="none" d="M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z"/>` +
  `<circle cx="60" cy="13" r="6" fill="currentColor" stroke="none"/>` +
  `<circle cx="60" cy="13" r="11.5" stroke-width="2.2"/>` +
  `<path d="M60 24.5V80" stroke-width="3.75" stroke-opacity="0.85"/>` +
  `</svg>`

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** True when a mutation could change which landing shows (kept exported for compatibility/tests). */
export function landingMayChange(records: readonly MutationRecord[]): boolean {
  return records.some(r => {
    const el = r.target instanceof Element ? r.target : r.target.parentElement
    return !el || !el.closest(QUIET)
  })
}

/**
 * Pure rook-move keyframes for the caduceus crown (FLIP from `from` to `to`), one axis at a time,
 * never on a diagonal. `upright = true` climbs straight up first then slides horizontally (Send);
 * `upright = false` slides horizontally along the top first then descends (New Chat).
 */
export function computeRookMove(
  from: Box,
  to: Box,
  upright: boolean,
  vertical: number
): { frames: Keyframe[]; along: number; total: number } {
  const k = from.w / Math.max(1, to.w)
  const dx = from.x + from.w / 2 - (to.x + to.w / 2)
  const along = rookLegs(dx)
  const first = upright ? vertical : along
  const total = vertical + along
  const start: Keyframe = {
    transformOrigin: '0 0',
    transform: `translate(${(from.x - to.x).toFixed(2)}px, ${(from.y - to.y).toFixed(2)}px) scale(${k.toFixed(4)})`,
    easing: GLIDE
  }
  const end: Keyframe = { transformOrigin: '0 0', transform: 'none' }
  const corner: Keyframe = upright
    ? {
        transformOrigin: '0 0',
        transform: `translate(${(from.x + from.w / 2 - to.w / 2 - to.x).toFixed(2)}px, 0px) scale(1)`,
        offset: first / total,
        easing: GLIDE
      }
    : {
        transformOrigin: '0 0',
        transform: `translate(${(to.x + to.w / 2 - from.w / 2 - to.x).toFixed(2)}px, ${(from.y - to.y).toFixed(2)}px) scale(${k.toFixed(4)})`,
        offset: first / total,
        easing: GLIDE
      }
  const frames: Keyframe[] = along ? [start, corner, end] : [start, end]
  return { frames, along, total }
}

const n = (v: number): string => v.toFixed(2)
const op = (v: number): string => clamp01(v).toFixed(3)

export function buildAstrolabeSvg(
  W: number,
  H: number,
  cx: number,
  cy: number,
  horizon: number,
  acc: string,
  k: number,
  hideCrown = false
): string {
  const R1 = Math.min(W, H) * 0.30
  const R2 = R1 * 0.72
  const R3 = R1 * 1.05
  const haloR = R1 * 1.4

  const ticks: string[] = []
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    const major = deg % 90 === 0
    const rIn = R1 - (major ? 10 : 5)
    const rOut = R1 + (major ? 6 : 3)
    const x1 = cx + cos * rIn
    const y1 = cy + sin * rIn
    const x2 = cx + cos * rOut
    const y2 = cy + sin * rOut
    const strokeOp = op((major ? 0.45 : 0.24) * k)
    const strokeW = major ? '1.1' : '0.8'
    ticks.push(
      `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${acc}" stroke-opacity="${strokeOp}" stroke-width="${strokeW}"/>`
    )
  }

  const cardinals: string[] = []
  const topY = Math.max(16, cy - R1 - 36)
  const botY = cy - 22
  if (botY > topY) {
    cardinals.push(
      `<line x1="${n(cx)}" y1="${n(topY)}" x2="${n(cx)}" y2="${n(botY)}" stroke="${acc}" stroke-opacity="${op(0.28 * k)}" stroke-width="0.9"/>`
    )
  }
  const hLeftStart = cx - R1 - 44
  const hLeftEnd = cx - 52
  if (hLeftEnd > hLeftStart) {
    cardinals.push(
      `<line x1="${n(hLeftStart)}" y1="${n(cy)}" x2="${n(hLeftEnd)}" y2="${n(cy)}" stroke="${acc}" stroke-opacity="${op(0.20 * k)}" stroke-width="0.8"/>`
    )
  }
  const hRightStart = cx + 52
  const hRightEnd = cx + R1 + 44
  if (hRightEnd > hRightStart) {
    cardinals.push(
      `<line x1="${n(hRightStart)}" y1="${n(cy)}" x2="${n(hRightEnd)}" y2="${n(cy)}" stroke="${acc}" stroke-opacity="${op(0.20 * k)}" stroke-width="0.8"/>`
    )
  }

  const hx1 = W * 0.12
  const hx2 = W * 0.88

  // Caduceus crown (120x80 local coords, jewel at (60, 13)) centered at (cx, cy).
  // Outer <g> holds the SVG translate so WAAPI transforms on [data-pagan-crown] stay in local coords.
  const crownTx = cx - LANDING_CROWN.w / 2
  const crownTy = cy - LANDING_CROWN.h * JEWEL_Y
  const crown =
    `<g transform="translate(${n(crownTx)} ${n(crownTy)})">` +
    `<g data-pagan-crown style="transform-origin:60px 13px${hideCrown ? ';opacity:0' : ''}" fill="none" stroke="${acc}">` +
    `<path fill="${acc}" stroke="none" d="M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z"/>` +
    `<path fill="${acc}" stroke="none" d="M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z"/>` +
    `<circle cx="60" cy="13" r="6" fill="${acc}" stroke="none"/>` +
    `<circle cx="60" cy="13" r="11.5" stroke-width="2.2"/>` +
    `<path d="M60 24.5V80" stroke-width="3.75" stroke-opacity="0.85"/>` +
    `</g></g>`

  return (
    `<svg viewBox="0 0 ${n(W)} ${n(H)}" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="display:block;width:100%;height:100%">` +
    `<defs>` +
    `<radialGradient id="pg-astrolabe-halo" gradientUnits="userSpaceOnUse" cx="${n(cx)}" cy="${n(cy)}" r="${n(haloR)}">` +
    `<stop offset="0%" stop-color="${acc}" stop-opacity="${op(0.16 * k)}"/>` +
    `<stop offset="50%" stop-color="${acc}" stop-opacity="${op(0.045 * k)}"/>` +
    `<stop offset="100%" stop-color="${acc}" stop-opacity="0"/>` +
    `</radialGradient>` +
    `<linearGradient id="pg-astrolabe-fade" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="#fff" stop-opacity="0.55"/>` +
    `<stop offset="30%" stop-color="#fff" stop-opacity="1"/>` +
    `<stop offset="68%" stop-color="#fff" stop-opacity="0.75"/>` +
    `<stop offset="100%" stop-color="#fff" stop-opacity="0"/>` +
    `</linearGradient>` +
    `<mask id="pg-astrolabe-mask"><rect x="0" y="0" width="${n(W)}" height="${n(H)}" fill="url(#pg-astrolabe-fade)"/></mask>` +
    `<linearGradient id="pg-astrolabe-horizon" gradientUnits="userSpaceOnUse" x1="${n(hx1)}" y1="${n(horizon)}" x2="${n(hx2)}" y2="${n(horizon)}">` +
    `<stop offset="0%" stop-color="${acc}" stop-opacity="0"/>` +
    `<stop offset="50%" stop-color="${acc}" stop-opacity="${op(0.45 * k)}"/>` +
    `<stop offset="100%" stop-color="${acc}" stop-opacity="0"/>` +
    `</linearGradient>` +
    `</defs>` +
    `<g data-pagan-sky style="transform-origin:${n(cx)}px ${n(cy)}px">` +
    `<rect x="0" y="0" width="${n(W)}" height="${n(H)}" fill="url(#pg-astrolabe-halo)"/>` +
    `<g mask="url(#pg-astrolabe-mask)">` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R1)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.28 * k)}" stroke-width="1"/>` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R3)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.16 * k)}" stroke-width="0.8" stroke-dasharray="2 6"/>` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R2)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.18 * k)}" stroke-width="0.8"/>` +
    ticks.join('') +
    cardinals.join('') +
    `</g>` +
    `<line x1="${n(hx1)}" y1="${n(horizon)}" x2="${n(hx2)}" y2="${n(horizon)}" stroke="url(#pg-astrolabe-horizon)" stroke-width="1"/>` +
    `</g>` +
    crown +
    `</svg>`
  )
}

class PaganOrrery {
  private ctx: PluginContext | null = null
  private running = false
  private cleanups: Array<() => void> = []

  private surface: HTMLElement | null = null
  private backdrop: HTMLDivElement | null = null
  private resizeObs: ResizeObserver | null = null
  private resizeTimer: (() => void) | null = null
  private sendingGuardTimer: (() => void) | null = null
  private sendObs: MutationObserver | null = null
  private sendObsTimer: (() => void) | null = null
  private syncTimers: Array<() => void> = []
  private transitionTimers: Array<() => void> = []
  private renderKey = ''

  /** Cached pre-FLIP resting geometry on the current landing (never overwritten during FLIP). */
  private restingSeat: Box | null = null
  private restingHorizon: number | null = null

  private sendAt = 0
  private intentAt = 0
  private sendBar: DOMRect | null = null
  private sendSeat: Box | null = null
  private sendPrinciple = ''
  private crownInFlight = false
  private transients = new Set<HTMLElement>()
  private landingSeen = new WeakMap<Element, boolean>()
  private apertureEl: HTMLDivElement | null = null
  private apertureTimer: (() => void) | null = null
  private apertureSweepAt = 0
  private spineHandle: HTMLDivElement | null = null
  private crown: HTMLDivElement | null = null
  private crownThread: HTMLElement | null = null
  private crownObs: ResizeObserver | null = null

  attach(ctx: PluginContext): void {
    this.ctx = ctx
  }

  /** True while the send fade-out plays on the backdrop. */
  sending(): boolean {
    return this.sendAt > 0 && performance.now() - this.sendAt < FADE_OUT_MS
  }

  start(): () => void {
    if (typeof document === 'undefined' || !this.ctx) return () => {}
    const root = document.documentElement
    const sync = () => {
      if (this.isActive()) {
        if (!this.running) this.activate()
        else this.render()
      } else {
        this.deactivate()
      }
    }
    const observer = new MutationObserver(sync)
    observer.observe(root, {
      attributes: true,
      attributeFilter: ['data-hermes-theme', 'data-shell', 'data-pagan-mode', 'data-pagan-tone', 'style']
    })
    const offPrefs = subscribePrefs(() => {
      if (!this.running) return
      this.applySpineMode()
      this.render()
    })
    sync()
    return () => {
      observer.disconnect()
      offPrefs()
      this.deactivate()
    }
  }

  private isActive(): boolean {
    const root = document.documentElement
    return root.dataset.shell === 'portal' && isPaganThemeName(root.dataset.hermesTheme)
  }

  private motionOn(): boolean {
    if (!getPrefs().motion) return false
    return !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  }

  private activate(): void {
    if (this.running || !this.ctx) return
    this.running = true
    const ctx = this.ctx
    this.applySpineMode()

    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(() => this.scheduleRender())
      this.resizeObs = obs
      this.cleanups.push(() => {
        obs.disconnect()
        this.resizeObs = null
      })
    }

    this.cleanups.push(ctx.addEventListener(window, 'resize', () => this.scheduleRender()))
    this.cleanups.push(
      ctx.addEventListener(
        window,
        'keydown',
        (event: Event) => {
          if (!(event instanceof KeyboardEvent)) return
          if (
            event.key === 'Enter' &&
            !event.shiftKey &&
            !event.isComposing &&
            event.target instanceof Element &&
            event.target.closest(LANDING)
          ) {
            this.intent(event.target.closest<HTMLElement>(INPUT))
            this.scheduleSync()
            return
          }
          if (!event.altKey && !event.shiftKey && (event.ctrlKey || event.metaKey)) {
            const key = event.key.toLowerCase()
            if (key === 'n' || key === 't') {
              this.triggerNewChatSweep()
              this.scheduleSync()
            }
          }
        },
        true
      )
    )
    this.cleanups.push(
      ctx.addEventListener(
        window,
        'click',
        (event: Event) => {
          const send = event.target instanceof Element ? event.target.closest(`${LANDING} .portal-composer-send`) : null
          if (send) {
            this.intent(send.closest(LANDING)?.querySelector<HTMLElement>(INPUT) ?? null)
            this.scheduleSync()
            return
          }
          if (isExplicitNewChatTarget(event.target)) {
            this.triggerNewChatSweep()
            this.scheduleSync()
          }
        },
        true
      )
    )
    this.cleanups.push(
      ctx.addEventListener(window, 'hermes:new-session-shortcut', () => {
        this.triggerNewChatSweep()
        this.scheduleSync()
      })
    )

    if (host?.state?.focusedStoredSessionId?.subscribe) {
      this.cleanups.push(host.state.focusedStoredSessionId.subscribe(() => this.scheduleSync()))
    }
    if (host?.state?.activeSessionId?.subscribe) {
      this.cleanups.push(host.state.activeSessionId.subscribe(() => this.scheduleSync()))
    }
    if (host?.state?.focusedSessionId?.subscribe) {
      this.cleanups.push(host.state.focusedSessionId.subscribe(() => this.scheduleSync()))
    }
    if (host?.state?.busy?.subscribe) {
      this.cleanups.push(
        host.state.busy.subscribe(value => {
          if (value && this.surface?.dataset.chatLanding === 'true' && !this.intentAt) {
            this.intentAt = performance.now()
          }
          this.scheduleSync()
        })
      )
    }

    this.sync()
    this.scheduleSync()
  }

  private deactivate(): void {
    if (!this.running) return
    this.running = false
    this.intentAt = 0
    this.sendBar = null
    this.sendSeat = null
    this.sendPrinciple = ''
    this.clearSendObserver()
    this.clearSendingGuard()
    for (const el of document.querySelectorAll('[data-pagan-sending]')) {
      el.removeAttribute('data-pagan-sending')
    }
    this.clearTransients()
    this.clearAperture()
    this.apertureSweepAt = 0
    document.getElementById(APERTURE_ID)?.remove()
    this.removeSpineHandle()
    document.getElementById(SPINE_HANDLE_ID)?.remove()
    document.documentElement.style.removeProperty(SPINE_POS_VAR)
    document.documentElement.removeAttribute(SPINE_MODE_ATTR)
    document.documentElement.removeAttribute(BADGE_ATTR)
    document.getElementById(CROWN_ID)?.remove()
    this.clearSyncTimers()
    this.resizeTimer?.()
    this.resizeTimer = null
    for (const fn of this.cleanups.splice(0)) fn()
    this.unmount()
  }

  private clearSendObserver(): void {
    this.sendObs?.disconnect()
    this.sendObs = null
    this.sendObsTimer?.()
    this.sendObsTimer = null
  }

  private clearSendingGuard(): void {
    this.sendingGuardTimer?.()
    this.sendingGuardTimer = null
  }

  private clearSyncTimers(): void {
    for (const cancel of this.syncTimers.splice(0)) cancel()
  }

  private clearTransients(): void {
    for (const cancel of this.transitionTimers.splice(0)) cancel()
    for (const el of this.transients) el.remove()
    this.transients.clear()
    this.crownInFlight = false
  }

  private clearAperture(): void {
    this.apertureTimer?.()
    this.apertureTimer = null
    this.apertureEl?.remove()
    this.apertureEl = null
  }

  private later(ms: number, fn: () => void): void {
    if (!this.ctx) return
    let cancel: (() => void) | null = null
    cancel = this.ctx.setTimeout(() => {
      if (cancel) {
        const idx = this.transitionTimers.indexOf(cancel)
        if (idx >= 0) this.transitionTimers.splice(idx, 1)
      }
      if (!this.running) return
      fn()
    }, ms)
    this.transitionTimers.push(cancel)
  }

  private anim(
    el: Element | null | undefined,
    frames: Keyframe[],
    ms: number,
    opts: KeyframeAnimationOptions = {}
  ): Animation | null {
    if (!el || !this.motionOn() || typeof (el as HTMLElement).animate !== 'function') return null
    return (el as HTMLElement).animate(frames, { duration: ms, easing: GLIDE, fill: 'forwards', ...opts })
  }

  private play(el: Element | null | undefined, frames: Keyframe[], ms: number, opts: KeyframeAnimationOptions): void {
    try {
      this.anim(el, frames, ms, opts)
    } catch {
      // Pseudo-element animation unsupported: the theme's own CSS stands.
    }
  }

  /** Brief one-shot checks after session/new-chat transitions so React's landing commit is caught cleanly. */
  private scheduleSync(): void {
    if (!this.running || !this.ctx) return
    this.clearSyncTimers()
    for (const delay of [16, 100]) {
      const cancel = this.ctx.setTimeout(() => {
        if (!this.running) return
        this.sync()
      }, delay)
      this.syncTimers.push(cancel)
    }
  }

  private dockAnimating(dock: HTMLElement | null): boolean {
    return Boolean(dock && typeof dock.getAnimations === 'function' && dock.getAnimations().length > 0)
  }

  /** Resting crown seat inside `dock::before` (surface-relative). Never reads while dock is FLIP-animating. */
  private measureSeat(surface: HTMLElement): Box | null {
    const dock = surface.querySelector<HTMLElement>(DOCK)
    if (!dock) return null
    if (this.dockAnimating(dock)) return this.restingSeat
    const sr = surface.getBoundingClientRect()
    const dr = dock.getBoundingClientRect()
    if (dr.width <= 0) return null
    const room = getComputedStyle(dock, '::before')
    if (room.content === 'none' || room.display === 'none') return null
    const dockCs = getComputedStyle(dock)
    const padTop = parseFloat(dockCs.paddingTop) || 0
    const marginTop = parseFloat(room.marginTop) || 0
    const w = parseFloat(room.width) || LANDING_CROWN.w
    const h = parseFloat(room.height) || LANDING_CROWN.h
    return {
      x: dr.left - sr.left + dr.width / 2 - w / 2,
      y: dr.top - sr.top + padTop + marginTop,
      w,
      h
    }
  }

  /** Resting horizon line 30px below the composer bar (surface-relative). Never reads while dock is FLIP-animating. */
  private measureHorizon(surface: HTMLElement, H: number): number {
    const dock = surface.querySelector<HTMLElement>(DOCK)
    if (dock && this.dockAnimating(dock) && this.restingHorizon !== null) {
      return this.restingHorizon
    }
    const sr = surface.getBoundingClientRect()
    const bar = surface.querySelector<HTMLElement>(BAR)
    const br = bar ? bar.getBoundingClientRect() : null
    return br && br.height > 0 ? br.bottom - sr.top + 30 : H * 0.62
  }

  /** Pinned crown box (64x42, 10px below the top of the chat scroller, centered on the spine at `--pg-pos`). */
  private spineCrownBox(surface: HTMLElement): Box | null {
    const sr = surface.getBoundingClientRect()
    if (sr.width < SPINE_MIN_WIDTH) return null
    const thread = surface.querySelector<HTMLElement>(THREAD)
    if (!thread) return null
    const tr = thread.getBoundingClientRect()
    if (tr.width <= 0) return null
    const cs = getComputedStyle(thread)
    const pl = parseFloat(cs.paddingLeft) || 16
    const pr = parseFloat(cs.paddingRight) || 16
    const rootCs = getComputedStyle(document.documentElement)
    const pos = parseFloat(rootCs.getPropertyValue(SPINE_POS_VAR)) || SPINE_DEFAULT_POS
    const spineX = this.spineSnapped()
      ? tr.left - sr.left + (parseFloat(rootCs.getPropertyValue(SPINE_RAIL_VAR)) || SPINE_RAIL_DEFAULT)
      : tr.left - sr.left + pl + Math.max(0, tr.width - pl - pr) * pos
    const vr = (thread.closest<HTMLElement>(VIEWPORT) ?? thread).getBoundingClientRect()
    const topY = Math.max(10, vr.top - sr.top + 10)
    return {
      x: spineX - STAFF_CROWN.w / 2,
      y: topY,
      w: STAFF_CROWN.w,
      h: STAFF_CROWN.h
    }
  }

  /** Read the active Hermetic principle text from `--pg-principle` on `<html>`. */
  private readPrincipleText(): string {
    const raw = document.documentElement.style.getPropertyValue('--pg-principle').trim()
    if (!raw) return 'As above, so below; as below, so above.'
    return raw.replace(/^["']|["']$/g, '').replace(/\\"/g, '"').replace(/\\\\/g, '\\')
  }

  /** Enter or Send on the landing: read text once, capture resting seat & bar rect, lift words, fade principle. */
  private intent(input: HTMLElement | null): void {
    const typed = input ? ((input as HTMLTextAreaElement).value ?? input.textContent ?? '') : ''
    const trimmed = typed.trim()
    if (!trimmed) return
    this.intentAt = performance.now()
    if (!this.motionOn()) return

    const surface = this.surface ?? input?.closest<HTMLElement>(LANDING) ?? null
    if (!surface || !surface.isConnected) return

    // Stamp data-pagan-sending BEFORE Desktop flips data-chat-landing so the pure-CSS Spine & Crown
    // stay hidden until the flying crown arrives and fires the spine.
    surface.setAttribute('data-pagan-sending', '')
    this.clearSendingGuard()
    if (this.ctx) {
      this.sendingGuardTimer = this.ctx.setTimeout(() => {
        this.sendingGuardTimer = null
        surface.removeAttribute('data-pagan-sending')
      }, 3000)
    }

    // Capture resting landing seat & bar rect BEFORE anything moves.
    const bar = surface.querySelector<HTMLElement>(BAR)
    const br = bar ? bar.getBoundingClientRect() : null
    this.sendBar = br && br.height > 0 ? br : null
    this.sendSeat = this.restingSeat ?? this.measureSeat(surface)
    this.sendPrinciple = this.readPrincipleText()

    // Short-lived, single-element MutationObserver ONLY on `this.surface` (NEVER document.body, NEVER subtree).
    // Fires on the exact microtask Desktop flips data-chat-landing !== 'true' BEFORE paint so flipDock() holds
    // the composer at its landing Y on frame 0 with ZERO bottom flash.
    this.clearSendObserver()
    if (typeof MutationObserver !== 'undefined') {
      const obs = new MutationObserver(() => {
        if (!this.running || !surface.isConnected) {
          this.clearSendObserver()
          return
        }
        if (surface.dataset.chatLanding !== 'true' && !this.sending()) {
          this.clearSendObserver()
          this.landingSeen.set(surface, false)
          this.sendAt = performance.now()
          this.intentAt = 0
          this.sendFromLanding(surface)
        }
      })
      obs.observe(surface, { attributes: true, attributeFilter: ['data-chat-landing'] })
      this.sendObs = obs
      if (this.ctx) {
        this.sendObsTimer = this.ctx.setTimeout(() => {
          this.clearSendObserver()
        }, 2500)
      }
    }

    // Fade the principle (dock::after) aside immediately on landing.
    const dock = surface.querySelector<HTMLElement>(DOCK)
    if (dock) {
      this.play(
        dock,
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(-10px)' }
        ],
        360,
        { easing: ACCEL, fill: 'forwards', pseudoElement: '::after' }
      )
    }

    if (!input) return
    const sr = surface.getBoundingClientRect()
    const ir = input.getBoundingClientRect()
    if (ir.width <= 0 || ir.height <= 0) return

    const el = document.createElement('div')
    const cs = getComputedStyle(input)
    el.setAttribute('aria-hidden', 'true')
    el.textContent = trimmed
    el.style.position = 'absolute'
    el.style.pointerEvents = 'none'
    el.style.zIndex = '40'
    el.style.whiteSpace = 'pre-wrap'
    el.style.overflow = 'hidden'
    el.style.boxSizing = 'border-box'
    el.style.left = `${(ir.left - sr.left).toFixed(1)}px`
    el.style.top = `${(ir.top - sr.top + (parseFloat(cs.paddingTop) || 0)).toFixed(1)}px`
    el.style.width = `${ir.width.toFixed(1)}px`
    el.style.maxHeight = `${Math.max(ir.height, 24).toFixed(1)}px`
    el.style.fontFamily = cs.fontFamily
    el.style.fontSize = cs.fontSize
    el.style.fontWeight = cs.fontWeight
    el.style.lineHeight = cs.lineHeight
    el.style.letterSpacing = cs.letterSpacing
    el.style.color = cs.color
    el.style.paddingLeft = cs.paddingLeft
    el.style.paddingRight = cs.paddingRight
    surface.appendChild(el)
    this.transients.add(el)
    this.anim(
      el,
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateY(-34px)' }
      ],
      560,
      { easing: ACCEL, fill: 'forwards' }
    )
    this.later(600, () => {
      el.remove()
      this.transients.delete(el)
    })
    this.play(surface.querySelector(PLACEHOLDER), [{ opacity: 0 }, { opacity: 1 }], 400, {
      delay: 650,
      fill: 'backwards'
    })
  }

  /** Slide the composer dock from `from` (client rect) to where Desktop just laid it out, cleanly matching widths. */
  private flipDock(surface: HTMLElement, from: DOMRect | null, ms: number, delay: number): void {
    const dock = surface.querySelector<HTMLElement>(DOCK)
    const bar = surface.querySelector<HTMLElement>(BAR)
    if (!dock || !bar || !from || !this.motionOn() || typeof dock.animate !== 'function') return
    const w1 = dock.getBoundingClientRect().width
    const w0 = from.width + (w1 - bar.getBoundingClientRect().width)
    // Measure the bar at the old width (no paint in between), so a re-centred dock lands exactly.
    const inline = dock.style.width
    dock.style.width = `${w0}px`
    const m = bar.getBoundingClientRect()
    dock.style.width = inline
    const dx = from.left - m.left
    const dy = from.top - m.top
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && Math.abs(w0 - w1) <= 1) return
    this.anim(
      dock,
      [
        { transform: `translate(${dx}px, ${dy}px)`, width: `${w0}px` },
        { transform: 'translate(0, 0)', width: `${w1}px` }
      ],
      ms,
      { delay, easing: GLIDE, fill: 'backwards' }
    )
  }

  /** Expanding ring at the crown's jewel on arrival. */
  private pingJewel(surface: HTMLElement, x: number, y: number, acc: string): void {
    if (!this.running || !this.motionOn() || !surface.isConnected) return
    const ping = document.createElement('div')
    ping.setAttribute('aria-hidden', 'true')
    ping.style.cssText =
      `position:absolute;left:${n(x - 5)}px;top:${n(y - 5)}px;width:10px;height:10px;` +
      `border-radius:50%;border:1.5px solid ${acc};pointer-events:none;z-index:41;box-sizing:border-box`
    surface.appendChild(ping)
    this.transients.add(ping)
    this.anim(
      ping,
      [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(5)', opacity: 0 }
      ],
      900,
      { easing: 'ease-out', fill: 'forwards' }
    )
    this.later(950, () => {
      ping.remove()
      this.transients.delete(ping)
    })
  }

  /** Spawn a transient flying caduceus crown positioned at `to`, animated via rook-move from `from`. */
  private flyRookCrown(
    surface: HTMLElement,
    from: Box,
    to: Box,
    upright: boolean,
    vertical: number,
    delay: number,
    acc: string,
    onArrive: () => void
  ): { along: number; total: number } {
    const { frames, along, total } = computeRookMove(from, to, upright, vertical)
    const flyer = document.createElement('div')
    flyer.setAttribute('aria-hidden', 'true')
    flyer.style.cssText =
      `position:absolute;left:${n(to.x)}px;top:${n(to.y)}px;width:${n(to.w)}px;height:${n(to.h)}px;` +
      `pointer-events:none;z-index:40;color:${acc};will-change:transform`
    flyer.innerHTML = CROWN_SVG
    surface.appendChild(flyer)
    this.transients.add(flyer)
    this.crownInFlight = true
    this.anim(flyer, frames, total, { delay, easing: 'linear', fill: 'backwards' })
    this.later(delay + total, () => {
      flyer.remove()
      this.transients.delete(flyer)
      this.crownInFlight = false
      onArrive()
    })
    return { along, total }
  }

  private setStaticCrownVisible(visible: boolean): void {
    const crown = this.backdrop?.querySelector<SVGGElement>('[data-pagan-crown]')
    if (crown) crown.style.opacity = visible ? '' : '0'
  }

  private scheduleRender(): void {
    if (!this.running || !this.ctx) return
    this.resizeTimer?.()
    this.resizeTimer = this.ctx.setTimeout(() => {
      this.resizeTimer = null
      if (!this.running) return
      this.render()
    }, 32)
  }

  private pickLanding(): HTMLElement | null {
    const visible = [...document.querySelectorAll<HTMLElement>(LANDING)].filter(el => {
      const r = el.getBoundingClientRect()
      return !el.closest(HIDDEN_PANE) && r.width > 0 && r.height > 0
    })
    return visible.find(el => el.dataset.sessionAnchor === 'workspace') ?? visible[0] ?? null
  }

  /** Axis first-send transition when landing gives way to conversation. */
  private sendFromLanding(surface: HTMLElement): void {
    this.clearSendingGuard()
    const fromBar = this.sendBar
    const fromSeat = this.sendSeat ?? this.restingSeat
    const principleText = this.sendPrinciple
    this.sendBar = null
    this.sendSeat = null
    this.sendPrinciple = ''

    const { acc } = this.readAccent()

    // Hide static Astrolabe crown so the flying crown takes over cleanly, and fade out the Astrolabe Ring.
    this.setStaticCrownVisible(false)
    const sky = this.backdrop?.querySelector<SVGGElement>('[data-pagan-sky]') ?? this.backdrop
    this.anim(
      sky,
      [
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(1.04)' }
      ],
      FADE_OUT_MS,
      { easing: ACCEL, fill: 'forwards' }
    )

    // Fade a transient copy of the principle aside across the React commit.
    if (fromSeat && principleText) {
      const width = Math.min(620, Math.max(fromSeat.w, (fromBar?.width ?? 600) + 10))
      const p = document.createElement('div')
      p.setAttribute('aria-hidden', 'true')
      p.textContent = principleText
      p.style.cssText =
        `position:absolute;left:${n(fromSeat.x + fromSeat.w / 2 - width / 2)}px;top:${n(fromSeat.y + fromSeat.h + 12)}px;` +
        `width:${n(width)}px;padding:0 24px;box-sizing:border-box;text-align:center;pointer-events:none;z-index:39;` +
        `font:italic 400 31px/1.25 var(--pg-serif);letter-spacing:0.005em;color:currentColor`
      surface.appendChild(p)
      this.transients.add(p)
      this.anim(
        p,
        [
          { opacity: 0.9, transform: 'none' },
          { opacity: 0, transform: 'translateY(-10px)' }
        ],
        360,
        { easing: ACCEL, fill: 'forwards' }
      )
      this.later(400, () => {
        p.remove()
        this.transients.delete(p)
      })
    }

    // Composer dock FLIP-glides smoothly down from the landing bar rect to the bottom of the chat.
    this.flipDock(surface, fromBar, AXIS.climb, AXIS.riseAt)

    // Conversation thread fades cleanly in as the crown reaches the top.
    const thread = surface.querySelector<HTMLElement>(THREAD)
    this.play(thread, [{ opacity: 0 }, { opacity: 1 }], 450, {
      delay: AXIS.riseAt + AXIS.climb - 150,
      easing: 'ease-out',
      fill: 'backwards'
    })

    // Transient flying caduceus crown does the upward rook-move to the spine head, then hands off
    // seamlessly to the pinned crown (#pagan-crown) at the head of the chat.
    const spineTarget = this.spineCrownBox(surface)
    if (fromSeat && spineTarget && thread) {
      this.flyRookCrown(surface, fromSeat, spineTarget, true, AXIS.climb, AXIS.riseAt, acc, () => {
        // Reveal the pinned crown & spine and fire the spine in the exact same task that removes the flying crown.
        surface.removeAttribute('data-pagan-sending')
        this.syncSpineHandle()
        this.play(
          thread,
          [
            { transformOrigin: 'top', transform: 'scaleY(0)' },
            { transformOrigin: 'top', transform: 'scaleY(1)' }
          ],
          AXIS.fire,
          { easing: SETTLE, fill: 'backwards', pseudoElement: '::before' }
        )
        this.pingJewel(surface, spineTarget.x + spineTarget.w / 2, spineTarget.y + spineTarget.h * JEWEL_Y, acc)
      })
    } else {
      surface.removeAttribute('data-pagan-sending')
      this.syncSpineHandle()
    }

    // Unmount the faded-out Astrolabe backdrop after FADE_OUT_MS while any flying crown completes.
    this.later(FADE_OUT_MS + 20, () => {
      this.unmount()
      this.sync()
    })
  }

  private pickVisibleSurface(): HTMLElement | null {
    const visible = [...document.querySelectorAll<HTMLElement>(SURFACE)].filter(el => {
      const r = el.getBoundingClientRect()
      return !el.closest(HIDDEN_PANE) && r.width > 0 && r.height > 0
    })
    return visible.find(el => el.dataset.sessionAnchor === 'workspace') ?? visible[0] ?? null
  }

  private apertureContainer(surface?: HTMLElement | null): HTMLElement | null {
    const target = surface ?? this.pickVisibleSurface()
    if (!target) return null
    return target.closest<HTMLElement>(TREE_GROUP) ?? target
  }

  private resetSpinePos(): void {
    document.documentElement.style.setProperty(SPINE_POS_VAR, String(SPINE_DEFAULT_POS))
  }

  private readSpinePos(): number {
    const raw =
      document.documentElement.style.getPropertyValue(SPINE_POS_VAR) ||
      getComputedStyle(document.documentElement).getPropertyValue(SPINE_POS_VAR)
    const parsed = parseFloat(raw)
    return Number.isFinite(parsed) ? parsed : SPINE_DEFAULT_POS
  }

  private setSpinePos(pos: number): void {
    document.documentElement.style.setProperty(SPINE_POS_VAR, clampStaff(pos).toFixed(4))
  }

  /** Snapped to the left edge: the conversation runs as one vertical stream. */
  private spineSnapped(): boolean {
    return !getPrefs().split
  }

  /** Snap (one stream) or un-snap (side by side). Persisted, so the choice survives new chats and restarts. */
  private setSpineSnapped(snapped: boolean): void {
    if (this.spineSnapped() === snapped) return
    updatePrefs({ split: !snapped })
  }

  /** Mirror the `split` and `agentBadge` prefs onto `<html>` for the theme's CSS (same-value writes skipped). */
  private applySpineMode(): void {
    const root = document.documentElement
    const badge = getPrefs().agentBadge
    if (badge !== root.hasAttribute(BADGE_ATTR)) {
      if (badge) root.setAttribute(BADGE_ATTR, 'show')
      else root.removeAttribute(BADGE_ATTR)
    }
    const snapped = this.spineSnapped()
    if (snapped !== root.hasAttribute(SPINE_MODE_ATTR)) {
      if (snapped) root.setAttribute(SPINE_MODE_ATTR, 'stream')
      else root.removeAttribute(SPINE_MODE_ATTR)
    }
    const handle = this.spineHandle
    if (handle) {
      const title = snapped ? SPINE_TITLE_STREAM : SPINE_TITLE_SPLIT
      if (handle.title !== title) handle.title = title
    }
  }

  private pickOpenThread(): HTMLElement | null {
    const surface = this.pickVisibleSurface()
    if (!surface || surface.dataset.chatLanding === 'true') return null
    return surface.querySelector<HTMLElement>(THREAD)
  }

  private createSpineHandle(): HTMLDivElement {
    const el = document.createElement('div')
    el.id = SPINE_HANDLE_ID
    el.setAttribute('role', 'separator')
    el.setAttribute('aria-orientation', 'vertical')
    el.setAttribute('aria-label', 'Move spine of light')
    el.tabIndex = 0
    el.title = this.spineSnapped() ? SPINE_TITLE_STREAM : SPINE_TITLE_SPLIT

    let dragging = false
    let innerLeft = 0
    let innerWidth = 1

    el.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.button !== 0) return
      const thread = el.parentElement
      if (!thread) return
      e.preventDefault()
      dragging = true
      const rect = thread.getBoundingClientRect()
      innerLeft = rect.left + 16
      innerWidth = Math.max(1, rect.width - 32)
      el.setAttribute('data-dragging', '')
      el.setPointerCapture?.(e.pointerId)
    })

    el.addEventListener('pointermove', (e: PointerEvent) => {
      if (!dragging) return
      const raw = (e.clientX - innerLeft) / innerWidth
      const step = spineDrag(raw, this.spineSnapped())
      if (!step.snapped) this.setSpinePos(step.pos)
      this.setSpineSnapped(step.snapped)
    })

    const stopDrag = (e: PointerEvent) => {
      if (!dragging) return
      dragging = false
      el.removeAttribute('data-dragging')
      if (el.hasPointerCapture?.(e.pointerId)) {
        el.releasePointerCapture(e.pointerId)
      }
    }
    el.addEventListener('pointerup', stopDrag)
    el.addEventListener('pointercancel', stopDrag)

    el.addEventListener('dblclick', () => {
      this.resetSpinePos()
      this.setSpineSnapped(false)
    })

    el.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (this.spineSnapped()) return
        const pos = this.readSpinePos()
        if (pos <= STAFF_MIN + 1e-4) this.setSpineSnapped(true)
        else this.setSpinePos(pos - 0.02)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (this.spineSnapped()) {
          this.setSpinePos(STAFF_MIN)
          this.setSpineSnapped(false)
        } else {
          this.setSpinePos(this.readSpinePos() + 0.02)
        }
      } else if (e.key === 'Home') {
        e.preventDefault()
        this.resetSpinePos()
        this.setSpineSnapped(false)
      }
    })

    return el
  }

  private syncSpineHandle(): void {
    if (!this.running) return
    const thread = this.pickOpenThread()
    if (!thread) {
      this.removeSpineHandle()
      return
    }
    if (!(this.spineHandle && this.spineHandle.parentElement === thread && this.spineHandle.isConnected)) {
      this.spineHandle?.remove()
      this.spineHandle = null
      document.getElementById(SPINE_HANDLE_ID)?.remove()
      const handle = this.createSpineHandle()
      thread.appendChild(handle)
      this.spineHandle = handle
    }
    this.syncCrown(thread)
  }

  private removeSpineHandle(): void {
    this.spineHandle?.remove()
    this.spineHandle = null
    this.removeCrown()
  }

  /** Mount the pinned crown beside the chat scroller (its non-scrolling parent) and keep it on the column. */
  private syncCrown(thread: HTMLElement): void {
    const stage = thread.closest<HTMLElement>(VIEWPORT)?.parentElement ?? null
    if (!stage) {
      this.removeCrown()
      return
    }
    if (this.crown && this.crown.parentElement === stage && this.crown.isConnected) {
      if (this.crownThread !== thread) {
        this.crownThread = thread
        this.measureCrown()
      }
      return
    }
    this.removeCrown()
    document.getElementById(CROWN_ID)?.remove()
    const el = document.createElement('div')
    el.id = CROWN_ID
    el.setAttribute('aria-hidden', 'true')
    stage.appendChild(el)
    this.crown = el
    this.crownThread = thread
    this.measureCrown()
    // One observer on the stage only: it fires when the pane is resized, never while a reply streams.
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(() => this.measureCrown())
      obs.observe(stage)
      this.crownObs = obs
    }
  }

  /** Write the conversation column's left edge and width (relative to the stage) for the crown's CSS. */
  private measureCrown(): void {
    const el = this.crown
    const thread = this.crownThread
    const stage = el?.parentElement
    if (!el || !thread || !stage || !thread.isConnected) return
    const sr = stage.getBoundingClientRect()
    const tr = thread.getBoundingClientRect()
    if (tr.width <= 0) return
    const left = `${(tr.left - sr.left).toFixed(1)}px`
    const width = `${tr.width.toFixed(1)}px`
    if (el.style.getPropertyValue('--pg-col-left') !== left) el.style.setProperty('--pg-col-left', left)
    if (el.style.getPropertyValue('--pg-col-w') !== width) el.style.setProperty('--pg-col-w', width)
  }

  private removeCrown(): void {
    this.crownObs?.disconnect()
    this.crownObs = null
    this.crown?.remove()
    this.crown = null
    this.crownThread = null
  }

  private triggerNewChatSweep(): void {
    if (!this.running) return
    this.resetSpinePos()
    if (!this.motionOn()) return
    const container = this.apertureContainer()
    if (!container) return
    this.apertureSweepAt = performance.now()
    this.playAperture(container, 'sweep')
  }

  /** Space-style horizontal Close -> Open (or Open-only) Aperture mounted in [data-tree-group] (fallback [data-chat-surface]). */
  private playAperture(container: HTMLElement, phase: 'sweep' | 'open'): void {
    if (!this.running || !this.motionOn() || !container.isConnected) return
    this.clearAperture()
    container.querySelector(`#${APERTURE_ID}`)?.remove()
    const el = document.createElement('div')
    el.id = APERTURE_ID
    el.dataset.phase = phase
    el.setAttribute('aria-hidden', 'true')
    el.innerHTML =
      '<div class="pg-ap-top"></div>' +
      '<div class="pg-ap-bottom"></div>' +
      '<div class="pg-ap-h"></div>'
    container.appendChild(el)
    this.apertureEl = el
    const ms = phase === 'sweep' ? APERTURE_SWEEP_MS : APERTURE_OPEN_MS
    if (this.ctx) {
      this.apertureTimer = this.ctx.setTimeout(() => {
        this.apertureTimer = null
        if (this.apertureEl === el) this.apertureEl = null
        el.remove()
      }, ms)
    }
  }

  private sync(): void {
    if (!this.running) return
    // A landing we were on just gave way to a conversation: if it was a send, play the Axis first-send transition.
    if (this.surface && this.surface.isConnected && this.surface.dataset.chatLanding !== 'true' && !this.sending()) {
      const surface = this.surface
      const sent = this.intentAt > 0 && performance.now() - this.intentAt < 2500
      this.clearSendObserver()
      this.landingSeen.set(surface, false)
      if (sent && this.motionOn()) {
        this.sendAt = performance.now()
        this.intentAt = 0
        this.sendFromLanding(surface)
        return
      }
      this.intentAt = 0
      this.sendBar = null
      this.sendSeat = null
      this.sendPrinciple = ''
      this.clearSendingGuard()
      surface.removeAttribute('data-pagan-sending')
    }
    if (this.sending()) return
    for (const el of document.querySelectorAll<HTMLElement>(SURFACE)) {
      if (el.dataset.chatLanding !== 'true') this.landingSeen.set(el, false)
    }
    const next = this.pickLanding()
    if (!next) {
      this.unmount()
      this.syncSpineHandle()
      return
    }
    this.removeSpineHandle()
    const fresh = this.landingSeen.get(next) !== true
    this.landingSeen.set(next, true)
    this.mount(next)
    if (fresh) {
      this.restingSeat = null
      this.restingHorizon = null
      this.resetSpinePos()
    }
    // FIRST: measure resting landing geometry & render static Astrolabe SVG BEFORE any entrance effect.
    this.render()
    if (fresh && this.motionOn()) {
      const sweeping = this.apertureSweepAt > 0 && performance.now() - this.apertureSweepAt < APERTURE_SWEEP_MS
      if (!sweeping) {
        this.playAperture(this.apertureContainer(next) ?? next, 'open')
      }
    }
  }

  private mount(surface: HTMLElement): void {
    if (this.backdrop && this.surface === surface && this.backdrop.isConnected) return
    this.unmount()
    const el = document.createElement('div')
    el.id = BACKDROP_ID
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText = 'position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden;contain:strict'
    surface.prepend(el)
    this.surface = surface
    this.backdrop = el
    this.renderKey = ''
    this.restingSeat = null
    this.restingHorizon = null
    this.resizeObs?.observe(surface)
  }

  private unmount(): void {
    this.resizeTimer?.()
    this.resizeTimer = null
    if (this.resizeObs && this.surface) {
      this.resizeObs.unobserve(this.surface)
    }
    this.backdrop?.remove()
    this.backdrop = null
    this.surface = null
    this.sendAt = 0
    this.renderKey = ''
    this.restingSeat = null
    this.restingHorizon = null
  }

  private readAccent(): { acc: string; paper: boolean } {
    const root = document.documentElement
    const raw = root.style.getPropertyValue('--theme-primary') || getComputedStyle(root).getPropertyValue('--theme-primary')
    const fallback: [number, number, number] = root.dataset.paganTone === 'silver' ? [184, 196, 208] : [200, 164, 94]
    let rgb = rgbOf(raw) ?? fallback
    const paper = root.dataset.paganMode === 'light'
    if (paper) {
      const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
      const scale = Math.min(1, Math.sqrt(0.16 / Math.max(lum, 0.01)))
      rgb = rgb.map(c => Math.round(c * scale)) as [number, number, number]
    }
    return { acc: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`, paper }
  }

  private render(): void {
    if (!this.running || !this.surface || !this.backdrop || !this.backdrop.isConnected) return
    const sr = this.surface.getBoundingClientRect()
    const W = Math.round(sr.width)
    const H = Math.round(sr.height)
    if (W < 1 || H < 1) return

    const dock = this.surface.querySelector<HTMLElement>(DOCK)
    const animating = this.dockAnimating(dock)
    // NEVER read dock/bar rects while a FLIP animation is running; wait or reuse pre-FLIP resting rect.
    if (animating && !this.restingSeat) {
      const firstAnim = dock?.getAnimations?.()[0]
      firstAnim?.finished?.then(() => {
        if (this.running) this.render()
      }).catch(() => {})
      return
    }

    const seat = animating ? this.restingSeat : this.measureSeat(this.surface)
    if (!animating) this.restingSeat = seat

    const cx = seat ? seat.x + seat.w / 2 : W / 2
    const cy = seat ? seat.y + seat.h * JEWEL_Y : H * 0.5

    const horizon = this.measureHorizon(this.surface, H)
    if (!animating) this.restingHorizon = horizon

    const { acc, paper } = this.readAccent()
    const k = paper ? 1.25 : 1
    const key = `${W}x${H}|${Math.round(cx)},${Math.round(cy)}|${Math.round(horizon)}|${acc}|${paper ? 1 : 0}`
    if (key === this.renderKey) return
    this.renderKey = key
    this.backdrop.innerHTML = buildAstrolabeSvg(W, H, cx, cy, horizon, acc, k, this.crownInFlight)
  }
}

export const paganOrrery = new PaganOrrery()
