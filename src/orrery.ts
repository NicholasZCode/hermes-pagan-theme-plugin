import { host, type PluginContext } from '@hermes/plugin-sdk'
import { clamp01, isPaganThemeName, JEWEL_Y, rgbOf } from './logic'
import { getPrefs, subscribePrefs } from './prefs'

/*
 * Static "Astrolabe Ring" SVG backdrop for the new-chat landing.
 *
 * Mounted inside the landing chat surface (`relative isolate overflow-hidden`) at z-index -1 so it
 * clips to that pane and paints behind Desktop's composer. Drawn once per geometry/theme change
 * with zero ongoing animation loops or per-keystroke work.
 */

const BACKDROP_ID = 'pagan-orrery'
const SURFACE = '[data-chat-surface]'
const LANDING = "[data-chat-surface][data-chat-landing='true']"
const DOCK = "[data-slot='composer-dock']"
const BAR = "[data-slot='composer-surface']"
const INPUT = '[data-slot=composer-rich-input], textarea'
const HIDDEN_PANE = '[data-pane-hidden]'
const CROWN = '#pagan-fx .crown'
/** Changes in these never move the landing: typing in the composer, the overlay's own layer. */
const QUIET = "[data-slot='composer-dock'], #pagan-fx, #pagan-orrery"
const FADE_IN_MS = 700
const FADE_OUT_MS = 450

/** True when a mutation could change which landing shows (not typing, not our own layers). */
export function landingMayChange(records: readonly MutationRecord[]): boolean {
  return records.some(r => {
    const el = r.target instanceof Element ? r.target : r.target.parentElement
    return !el || !el.closest(QUIET)
  })
}

/** The motion half that moves Desktop's nodes and the crown (overlay.ts), called at the seams. */
export interface Choreographer {
  /** A landing just appeared; returns how long the sky waits for the crown to land (ms). */
  landing(surface: HTMLElement): number
  /** Enter (or Send) on the landing: the words leave the composer now. */
  lift(input: HTMLElement, text: string): void
  /** The landing gave way to the conversation after a send; `bar` is where the command bar was. */
  send(surface: HTMLElement, bar: DOMRect | null): void
}

const n = (v: number): string => v.toFixed(2)
const op = (v: number): string => clamp01(v).toFixed(3)

function buildAstrolabeSvg(W: number, H: number, cx: number, cy: number, horizon: number, acc: string, k: number): string {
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
    ticks.push(`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${acc}" stroke-opacity="${strokeOp}" stroke-width="${strokeW}"/>`)
  }

  const cardinals: string[] = []
  const topY = Math.max(16, cy - R1 - 36)
  const botY = cy - 22
  if (botY > topY) {
    cardinals.push(`<line x1="${n(cx)}" y1="${n(topY)}" x2="${n(cx)}" y2="${n(botY)}" stroke="${acc}" stroke-opacity="${op(0.28 * k)}" stroke-width="0.9"/>`)
  }
  const hLeftStart = cx - R1 - 44
  const hLeftEnd = cx - 52
  if (hLeftEnd > hLeftStart) {
    cardinals.push(`<line x1="${n(hLeftStart)}" y1="${n(cy)}" x2="${n(hLeftEnd)}" y2="${n(cy)}" stroke="${acc}" stroke-opacity="${op(0.20 * k)}" stroke-width="0.8"/>`)
  }
  const hRightStart = cx + 52
  const hRightEnd = cx + R1 + 44
  if (hRightEnd > hRightStart) {
    cardinals.push(`<line x1="${n(hRightStart)}" y1="${n(cy)}" x2="${n(hRightEnd)}" y2="${n(cy)}" stroke="${acc}" stroke-opacity="${op(0.20 * k)}" stroke-width="0.8"/>`)
  }

  const hx1 = W * 0.12
  const hx2 = W * 0.88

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
    `<rect x="0" y="0" width="${n(W)}" height="${n(H)}" fill="url(#pg-astrolabe-halo)"/>` +
    `<g mask="url(#pg-astrolabe-mask)">` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R1)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.28 * k)}" stroke-width="1"/>` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R3)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.16 * k)}" stroke-width="0.8" stroke-dasharray="2 6"/>` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R2)}" fill="none" stroke="${acc}" stroke-opacity="${op(0.18 * k)}" stroke-width="0.8"/>` +
    ticks.join('') +
    cardinals.join('') +
    `</g>` +
    `<line x1="${n(hx1)}" y1="${n(horizon)}" x2="${n(hx2)}" y2="${n(horizon)}" stroke="url(#pg-astrolabe-horizon)" stroke-width="1"/>` +
    `</svg>`
  )
}

class PaganOrrery {
  private ctx: PluginContext | null = null
  private running = false
  private cleanups: Array<() => void> = []
  choreo: Choreographer | null = null

  private surface: HTMLElement | null = null
  private backdrop: HTMLDivElement | null = null
  private resizeObs: ResizeObserver | null = null
  private watchedDock: HTMLElement | null = null
  private resizeTimer: (() => void) | null = null
  private renderKey = ''

  private barClient: DOMRect | null = null
  private sendAt = 0
  private intentAt = 0
  private landingSeen = new WeakMap<Element, boolean>()

  attach(ctx: PluginContext): void {
    this.ctx = ctx
  }

  /** True while the send fade-out plays on the backdrop. */
  sending(): boolean {
    return this.sendAt > 0 && performance.now() - this.sendAt < FADE_OUT_MS
  }

  /** A send from the new-chat screen is the Axis's: the overlay's own send light stands aside. */
  ownsSend(): boolean {
    return this.sending() || (this.intentAt > 0 && performance.now() - this.intentAt < 2500)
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
      if (this.running) this.render()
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

    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(() => this.scheduleRender())
      this.resizeObs = obs
      this.cleanups.push(() => {
        obs.disconnect()
        this.resizeObs = null
        this.watchedDock = null
      })
    }

    const body = new MutationObserver(records => {
      if (landingMayChange(records)) this.sync()
    })
    body.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-chat-landing', 'data-pane-hidden']
    })
    this.cleanups.push(() => body.disconnect())

    this.cleanups.push(
      ctx.addEventListener(window, 'keydown', (event: Event) => {
        if (!(event instanceof KeyboardEvent) || event.key !== 'Enter' || event.shiftKey || event.isComposing) return
        if (event.target instanceof Element && event.target.closest(LANDING)) {
          this.intent(event.target.closest<HTMLElement>(INPUT))
        }
      }, true)
    )
    this.cleanups.push(
      ctx.addEventListener(window, 'click', (event: Event) => {
        const send = event.target instanceof Element ? event.target.closest(`${LANDING} .portal-composer-send`) : null
        if (send) this.intent(send.closest(LANDING)?.querySelector<HTMLElement>(INPUT) ?? null)
      }, true)
    )
    if (host?.state?.busy?.subscribe) {
      this.cleanups.push(
        host.state.busy.subscribe(value => {
          if (value && this.surface?.dataset.chatLanding === 'true' && !this.intentAt) {
            this.intentAt = performance.now()
            this.barClient = this.surface.querySelector(BAR)?.getBoundingClientRect() ?? null
          }
        })
      )
    }
    this.sync()
  }

  private deactivate(): void {
    if (!this.running) return
    this.running = false
    this.resizeTimer?.()
    this.resizeTimer = null
    for (const fn of this.cleanups.splice(0)) fn()
    this.unmount()
  }

  /** Enter or Send on the landing: read the draft once, capture the bar box, and lift the words. */
  private intent(input: HTMLElement | null): void {
    const typed = input ? ((input as HTMLTextAreaElement).value ?? input.textContent ?? '') : ''
    const text = typed.trim()
    if (!text) return
    this.intentAt = performance.now()
    const landing = input?.closest<HTMLElement>(LANDING) ?? this.surface
    this.barClient = landing?.querySelector(BAR)?.getBoundingClientRect() ?? null
    if (input && this.motionOn()) this.choreo?.lift(input, text)
  }

  private scheduleRender(): void {
    if (!this.running || !this.ctx) return
    this.resizeTimer?.()
    this.resizeTimer = this.ctx.setTimeout(() => {
      this.resizeTimer = null
      this.render()
    }, 32)
  }

  private pickLanding(): HTMLElement | null {
    const visible = [...document.querySelectorAll<HTMLElement>(LANDING)].filter(el => {
      const r = el.getBoundingClientRect()
      return !el.closest(HIDDEN_PANE) && !el.closest('#pagan-fx') && r.width > 0 && r.height > 0
    })
    return visible.find(el => el.dataset.sessionAnchor === 'workspace') ?? visible[0] ?? null
  }

  private sync(): void {
    if (!this.running) return
    // A landing we were on just gave way to a conversation: if it was a send, play the fade-out and Axis handover.
    if (this.surface && this.surface.isConnected && this.surface.dataset.chatLanding !== 'true' && !this.sending()) {
      const sent = this.intentAt > 0 && performance.now() - this.intentAt < 2500
      this.landingSeen.set(this.surface, false)
      if (sent && this.motionOn()) {
        this.sendAt = performance.now()
        this.intentAt = 0
        this.choreo?.send(this.surface, this.barClient)
        if (this.backdrop && typeof this.backdrop.animate === 'function') {
          this.backdrop.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: FADE_OUT_MS,
            easing: 'cubic-bezier(0.55, 0, 1, 0.45)',
            fill: 'forwards'
          })
        }
        this.ctx?.setTimeout(() => {
          this.unmount()
          this.sync()
        }, FADE_OUT_MS + 20)
        return
      }
      this.intentAt = 0
    }
    if (this.sending()) return
    for (const el of document.querySelectorAll<HTMLElement>(SURFACE)) {
      if (el.dataset.chatLanding !== 'true') this.landingSeen.set(el, false)
    }
    const next = this.pickLanding()
    if (!next) {
      this.unmount()
      return
    }
    const fresh = this.landingSeen.get(next) !== true
    this.landingSeen.set(next, true)
    this.mount(next)
    if (fresh) {
      const wait = this.choreo?.landing(next) ?? 0
      this.render()
      if (this.motionOn() && this.backdrop && typeof this.backdrop.animate === 'function') {
        this.backdrop.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: FADE_IN_MS,
          delay: wait,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards'
        })
      }
    } else {
      this.render()
    }
  }

  private mount(surface: HTMLElement): void {
    if (this.backdrop && this.surface === surface && this.backdrop.isConnected) return
    this.unmount()
    const el = document.createElement('div')
    el.id = BACKDROP_ID
    el.setAttribute('aria-hidden', 'true')
    el.style.cssText = 'position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden'
    surface.prepend(el)
    this.surface = surface
    this.backdrop = el
    this.renderKey = ''
    this.resizeObs?.observe(surface)
    this.watchDock()
  }

  private watchDock(): void {
    if (!this.resizeObs || !this.surface) return
    const dock = this.surface.querySelector<HTMLElement>(DOCK)
    if (dock === this.watchedDock) return
    if (this.watchedDock) this.resizeObs.unobserve(this.watchedDock)
    if (dock) this.resizeObs.observe(dock)
    this.watchedDock = dock
  }

  private unmount(): void {
    this.resizeTimer?.()
    this.resizeTimer = null
    if (this.resizeObs) {
      if (this.surface) this.resizeObs.unobserve(this.surface)
      if (this.watchedDock) this.resizeObs.unobserve(this.watchedDock)
      this.watchedDock = null
    }
    this.backdrop?.remove()
    this.backdrop = null
    this.surface = null
    this.barClient = null
    this.sendAt = 0
    this.renderKey = ''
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
    this.watchDock()
    const sr = this.surface.getBoundingClientRect()
    const W = Math.round(sr.width)
    const H = Math.round(sr.height)
    if (W < 1 || H < 1) return

    let cx = W / 2
    let cy = H * 0.36
    const crown = document.querySelector<HTMLElement>(CROWN)
    const crownRect = crown && !crown.hidden ? crown.getBoundingClientRect() : null
    if (crownRect && crownRect.width >= 1) {
      cx = crownRect.left - sr.left + crownRect.width / 2
      cy = crownRect.top - sr.top + crownRect.height * JEWEL_Y
    } else {
      const dock = this.surface.querySelector<HTMLElement>(DOCK)
      if (dock) {
        const dr = dock.getBoundingClientRect()
        if (dr.width > 0) {
          cx = dr.left - sr.left + dr.width / 2
          cy = dr.top - sr.top + 14
        }
      }
    }

    const bar = this.surface.querySelector<HTMLElement>(BAR)
    const barRect = bar ? bar.getBoundingClientRect() : null
    const horizon = barRect && barRect.height > 0 ? barRect.bottom - sr.top + 30 : H * 0.62

    const { acc, paper } = this.readAccent()
    const k = paper ? 1.25 : 1
    const key = `${W}x${H}|${Math.round(cx)},${Math.round(cy)}|${Math.round(horizon)}|${acc}|${paper ? 1 : 0}`
    if (key === this.renderKey) return
    this.renderKey = key
    this.backdrop.innerHTML = buildAstrolabeSvg(W, H, cx, cy, horizon, acc, k)
  }
}

export const paganOrrery = new PaganOrrery()
