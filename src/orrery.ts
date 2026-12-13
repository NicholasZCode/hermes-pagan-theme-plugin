import { createBudgetedLoop, host, type BudgetedLoop, type PluginContext } from '@hermes/plugin-sdk'
import { BODIES, type Body, clamp01, easeOut, ENTRANCE_MS, isPaganThemeName, JEWEL_Y, rgbOf, SEND_MS, sendPhases, syzygyAngle } from './logic'
import { getPrefs, subscribePrefs } from './prefs'

/*
 * "As above, so below": the new-chat orrery, the sky half of the Axis choreography.
 *
 *   1. Entrance — once the caduceus crown has landed above the principle (the overlay moves it), the
 *      orbits ripple out of its jewel, the stars come out and a horizon is drawn under the composer.
 *   2. Idle — six classical planets circle the crown's jewel, mirrored in the still black under the
 *      composer. The cursor tilts the heavens; hovering a planet names it with its day and metal.
 *   3. Send — the planets swing into syzygy above the jewel, the orbits and stars go, and the planets
 *      gather into the crown as it rises to the head of the conversation (the overlay moves it, and
 *      draws the line that becomes the staff).
 *
 * One canvas, mounted inside the landing chat surface (`relative isolate overflow-hidden`) at
 * z-index -1, so it clips to that pane and paints behind Desktop's own composer. The crown is the
 * overlay's DOM node; the canvas follows wherever it is drawn, so the sky and the crown never part.
 */

const CANVAS_ID = 'pagan-orrery'
const SURFACE = '[data-chat-surface]'
const LANDING = "[data-chat-surface][data-chat-landing='true']"
const DOCK = "[data-slot='composer-dock']"
const BAR = "[data-slot='composer-surface']"
const INPUT = '[data-slot=composer-rich-input], textarea'
const HIDDEN_PANE = '[data-pane-hidden]'
const CROWN = '#pagan-fx .crown'
/** Changes in these never move the landing: typing in the composer, the overlay's own layer. */
const QUIET = "[data-slot='composer-dock'], #pagan-fx, #pagan-orrery"
/** The 300 stars twinkle over seconds: they are drawn into their own layer ~10 times a second (and
 *  whenever the sky moves), and each frame only copies that layer and draws the planets. That keeps
 *  every frame cheap enough to run the planets at the display's full rate, typing or not. */
const STAR_FRAME_MS = 100

/** True when a mutation could change which landing shows (not typing, not our own layers). */
export function landingMayChange(records: readonly MutationRecord[]): boolean {
  return records.some(r => {
    const el = r.target instanceof Element ? r.target : r.target.parentElement
    return !el || !el.closest(QUIET)
  })
}

interface Box { x: number; y: number; w: number; h: number }
interface Geo { gx: number; gy: number; bar: Box }
interface Star { x: number; y: number; s: number; tw: number }

/** The motion half that moves Desktop's nodes and the crown (overlay.ts), called at the seams. */
export interface Choreographer {
  /** A landing just appeared; returns how long the sky waits for the crown to land (ms). */
  landing(surface: HTMLElement): number
  /** Enter (or Send) on the landing: the words leave the composer now. */
  lift(input: HTMLElement, text: string): void
  /** The landing gave way to the conversation after a send; `bar` is where the command bar was. */
  send(surface: HTMLElement, bar: DOMRect | null): void
}

class PaganOrrery {
  private ctx: PluginContext | null = null
  private running = false
  private cleanups: Array<() => void> = []
  private loop: BudgetedLoop | null = null
  choreo: Choreographer | null = null

  private surface: HTMLElement | null = null
  private canvas: HTMLCanvasElement | null = null
  private g: CanvasRenderingContext2D | null = null
  private W = 0
  private H = 0
  private dpr = 1

  private stars: Star[] = []
  private angles = BODIES.map(() => Math.random() * Math.PI * 2)
  private tilt = { x: 0, y: 0 }
  private mouse = { x: -1e4, y: -1e4, in: false }
  private lastTime = 0
  private entranceAt = 0
  private geo: Geo | null = null
  private barClient: DOMRect | null = null
  private sendAt = 0
  private draft = ''
  private intentAt = 0
  private staticDrawn = false
  private stars2: HTMLCanvasElement | null = null
  private starsKey = ''
  private starsAt = 0
  private accent: { at: number; rgb: [number, number, number]; paper: boolean } | null = null
  private landingSeen = new WeakMap<Element, boolean>()

  attach(ctx: PluginContext): void {
    this.ctx = ctx
  }

  /** True while the send plays out on the canvas. */
  sending(): boolean {
    return this.sendAt > 0 && performance.now() - this.sendAt < SEND_MS
  }

  /** A send from the new-chat screen is the Axis's: the overlay's own send light stands aside. */
  ownsSend(): boolean {
    return this.sending() || (this.intentAt > 0 && performance.now() - this.intentAt < 2500)
  }

  start(): () => void {
    if (typeof document === 'undefined' || !this.ctx) return () => {}
    const root = document.documentElement
    const sync = () => (this.isActive() ? this.activate() : this.deactivate())
    const observer = new MutationObserver(sync)
    observer.observe(root, { attributes: true, attributeFilter: ['data-hermes-theme', 'data-shell'] })
    const offPrefs = subscribePrefs(() => {
      this.staticDrawn = false
      this.loop?.wake()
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
    this.loop = createBudgetedLoop(now => this.frame(now), {
      fps: 60,
      idleWhen: () => !this.running || !this.canvas || (!this.motionOn() && this.staticDrawn && !this.sending())
    })
    this.cleanups.push(() => this.loop?.dispose())

    const body = new MutationObserver(records => { if (landingMayChange(records)) this.sync() })
    body.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-chat-landing', 'data-pane-hidden'] })
    this.cleanups.push(() => body.disconnect())
    this.cleanups.push(ctx.addEventListener(window, 'resize', () => this.resize()))
    this.cleanups.push(
      ctx.addEventListener(window, 'pointermove', (event: Event) => {
        if (!this.surface || !(event instanceof PointerEvent)) return
        const r = this.surface.getBoundingClientRect()
        this.mouse.x = event.clientX - r.left
        this.mouse.y = event.clientY - r.top
        this.mouse.in = this.mouse.x >= 0 && this.mouse.y >= 0 && this.mouse.x <= r.width && this.mouse.y <= r.height
      }, { passive: true })
    )
    // What was sent, and that it was: Desktop clears the composer before the landing gives way.
    this.cleanups.push(
      ctx.addEventListener(document, 'input', (event: Event) => {
        const el = event.target instanceof Element ? event.target.closest(INPUT) : null
        if (el && el.closest(LANDING)) this.draft = ((el as HTMLElement).innerText ?? (el as HTMLTextAreaElement).value ?? '').trim()
      }, true)
    )
    this.cleanups.push(
      ctx.addEventListener(window, 'keydown', (event: Event) => {
        if (!(event instanceof KeyboardEvent) || event.key !== 'Enter' || event.shiftKey || event.isComposing) return
        if (event.target instanceof Element && event.target.closest(LANDING)) this.intent(event.target.closest<HTMLElement>(INPUT))
      }, true)
    )
    this.cleanups.push(
      ctx.addEventListener(window, 'click', (event: Event) => {
        const send = event.target instanceof Element ? event.target.closest(`${LANDING} .portal-composer-send`) : null
        if (send) this.intent(send.closest(LANDING)?.querySelector<HTMLElement>(INPUT) ?? null)
      }, true)
    )
    if (host?.state?.busy?.subscribe) {
      this.cleanups.push(host.state.busy.subscribe(value => { if (value && this.surface?.dataset.chatLanding === 'true' && !this.intentAt) this.intentAt = performance.now() }))
    }
    this.sync()
  }

  private deactivate(): void {
    if (!this.running) return
    this.running = false
    for (const fn of this.cleanups.splice(0)) fn()
    this.loop = null
    this.unmount()
  }

  /** Enter or Send on the landing: remember it, and let the words leave the composer right away. */
  private intent(input: HTMLElement | null): void {
    const typed = input ? ((input as HTMLTextAreaElement).value ?? input.innerText ?? '') : ''
    const text = typed.trim() || this.draft
    if (!text) return
    this.intentAt = performance.now()
    this.draft = text
    if (input && this.motionOn()) this.choreo?.lift(input, text)
  }

  /* ───────────────────────────── which pane, and when ───────────────────────────── */

  private pickLanding(): HTMLElement | null {
    const visible = [...document.querySelectorAll<HTMLElement>(LANDING)].filter(el => {
      const r = el.getBoundingClientRect()
      return !el.closest(HIDDEN_PANE) && !el.closest('#pagan-fx') && r.width > 0 && r.height > 0
    })
    return visible.find(el => el.dataset.sessionAnchor === 'workspace') ?? visible[0] ?? null
  }

  private sync(): void {
    if (!this.running) return
    // A landing we were on just gave way to a conversation: if it was a send, the Axis plays there.
    if (this.surface && this.surface.isConnected && this.surface.dataset.chatLanding !== 'true' && !this.sending()) {
      const sent = this.intentAt > 0 && performance.now() - this.intentAt < 2500
      this.landingSeen.set(this.surface, false)
      if (sent && this.motionOn() && this.geo) {
        this.sendAt = performance.now()
        this.draft = ''
        this.intentAt = 0
        this.choreo?.send(this.surface, this.barClient)
        this.loop?.wake()
        this.ctx?.setTimeout(() => this.sync(), SEND_MS + 40)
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
    if (fresh) this.entrance()
    this.loop?.wake()
  }

  private mount(surface: HTMLElement): void {
    if (this.canvas && this.surface === surface && this.canvas.isConnected) return
    this.unmount()
    const canvas = document.createElement('canvas')
    canvas.id = CANVAS_ID
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none'
    surface.prepend(canvas)
    this.surface = surface
    this.canvas = canvas
    this.g = canvas.getContext('2d')
    this.staticDrawn = false
    this.resize()
  }

  private unmount(): void {
    this.canvas?.remove()
    this.canvas = null
    this.g = null
    this.surface = null
    this.geo = null
    this.barClient = null
    this.sendAt = 0
    this.starsAt = 0
  }

  private resize(): void {
    if (!this.canvas || !this.surface) return
    const r = this.surface.getBoundingClientRect()
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.W = r.width
    this.H = r.height
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr))
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr))
    if (!this.stars.length) {
      this.stars = Array.from({ length: 300 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.4 + 0.5, tw: Math.random() * 6 }))
    }
    this.staticDrawn = false
    this.loop?.wake()
  }

  private rel(el: Element): Box {
    const a = el.getBoundingClientRect()
    const s = this.surface!.getBoundingClientRect()
    return { x: a.left - s.left, y: a.top - s.top, w: a.width, h: a.height }
  }

  /** The crown's jewel, wherever the overlay has drawn the crown (it moves; the sky follows). */
  private jewel(): { x: number; y: number } | null {
    const crown = document.querySelector<HTMLElement>(CROWN)
    if (!crown || crown.hidden || !this.surface) return null
    const r = crown.getBoundingClientRect()
    if (r.width < 1) return null
    const s = this.surface.getBoundingClientRect()
    return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height * JEWEL_Y }
  }

  /* ───────────────────────────── 1 · entrance ───────────────────────────── */

  private entrance(): void {
    if (!this.motionOn() || !this.surface) {
      this.entranceAt = 0
      return
    }
    // The crown lands first (overlay); the sky ripples out of it when it does.
    const wait = this.choreo?.landing(this.surface) ?? 0
    this.entranceAt = performance.now() + wait
  }

  /* ───────────────────────────── drawing ───────────────────────────── */

  private frame(now: number): void {
    const g = this.g
    if (!this.running || !g || !this.surface || !this.canvas) return
    if (!this.canvas.isConnected) {
      this.sync()
      return
    }
    const r = this.surface.getBoundingClientRect()
    if (Math.abs(r.width - this.W) > 0.5 || Math.abs(r.height - this.H) > 0.5) this.resize()

    const motion = this.motionOn()
    const t = performance.now()
    const dt = this.lastTime ? Math.min(50, now - this.lastTime) : 16
    this.lastTime = now

    // The composer's place, read while the landing stands still, held through the send.
    const sendMs = this.sendAt ? t - this.sendAt : -1
    if (sendMs < 0 || !this.geo) {
      const dock = this.surface.querySelector<HTMLElement>(DOCK)
      const bar = this.surface.querySelector(BAR)
      if (!dock || !bar) return
      const still = !dock.getAnimations?.().length
      if (still || !this.geo) {
        const d = this.rel(dock)
        this.geo = { gx: d.x + d.w / 2, gy: d.y + 80 * JEWEL_Y, bar: this.rel(bar) }
        this.barClient = bar.getBoundingClientRect()
      }
    }
    const { bar } = this.geo
    const at = this.jewel()
    const gx = at?.x ?? this.geo.gx
    const gy = at?.y ?? this.geo.gy
    const sending = sendMs >= 0
    const send = sendPhases(sending ? sendMs : 0)
    const p = this.entranceAt && motion ? clamp01((t - this.entranceAt) / ENTRANCE_MS) : 1
    // The accent, re-read once a second rather than forcing a style pass every frame.
    if (!this.accent || t - this.accent.at > 1000) {
      let rgb = rgbOf(getComputedStyle(document.documentElement).getPropertyValue('--theme-primary')) ?? [200, 164, 94]
      // On paper (Desktop's Light setting) the accent is taken down to ink depth, as the CSS does:
      // gold to bronze, quicksilver to pewter; the faint orbits get more weight.
      const paper = document.documentElement.dataset.paganMode === 'light'
      if (paper) {
        const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
        const k = Math.min(1, Math.sqrt(0.16 / Math.max(lum, 0.01)))
        rgb = rgb.map(c => Math.round(c * k)) as [number, number, number]
      }
      this.accent = { at: t, rgb, paper }
    }
    const [ar, ag, ab] = this.accent.rgb
    const paper = this.accent.paper
    const acc = `rgb(${ar}, ${ag}, ${ab})`
    const W = this.W
    const H = this.H
    const horizon = bar.y + bar.h + 28
    const orbitsA = sending ? send.orbits : 1
    const starsA = sending ? send.stars : 1
    const gather = sending ? send.gather : 1
    const align = sending ? send.align : 0

    const tx = this.mouse.in && motion && !sending ? this.mouse.x / W - 0.5 : 0
    const ty = this.mouse.in && motion && !sending ? this.mouse.y / H - 0.5 : 0
    this.tilt.x += (tx - this.tilt.x) * 0.05
    this.tilt.y += (ty - this.tilt.y) * 0.05

    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, this.canvas.width, this.canvas.height)
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    g.globalAlpha = 1
    const ink = (a: number) => `rgba(${ar}, ${ag}, ${ab}, ${clamp01(a).toFixed(3)})`

    // Stars come out from the crown outward; their reflections lie below the horizon. Redrawn into
    // their own layer only when the sky has changed (or a twinkle step is due), then copied.
    const key = `${this.canvas.width}x${this.canvas.height}|${Math.round(horizon)}|${Math.round(this.tilt.x * 400)}|${ar},${ag},${ab}`
    const settled = p >= 1 && !sending
    if (!this.stars2 || key !== this.starsKey || !settled || (motion && t - this.starsAt >= STAR_FRAME_MS) || this.starsAt === 0) {
      if (!this.stars2) this.stars2 = document.createElement('canvas')
      const layer = this.stars2
      if (layer.width !== this.canvas.width || layer.height !== this.canvas.height) {
        layer.width = this.canvas.width
        layer.height = this.canvas.height
      }
      const sg = layer.getContext('2d')
      if (sg) {
        sg.setTransform(1, 0, 0, 1, 0, 0)
        sg.clearRect(0, 0, layer.width, layer.height)
        sg.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
        const maxD = Math.hypot(W, H)
        sg.fillStyle = acc
        for (const s of this.stars) {
          const sx = s.x * W
          const sy = s.y * horizon
          const reveal = clamp01(p * 1.7 - (Math.hypot(sx - gx, sy - gy) / maxD) * 1.4) * starsA
          if (reveal <= 0) continue
          const a = (motion ? 0.45 + 0.4 * Math.sin(t / 900 + s.tw) : 0.6) * reveal
          const x = sx - this.tilt.x * 14 * s.s
          sg.globalAlpha = a
          sg.fillRect(x, sy, s.s, s.s)
          const ry = horizon + (horizon - sy) * 0.55
          if (ry < H) {
            sg.globalAlpha = a * 0.28
            sg.fillRect(x + (motion ? Math.sin(ry * 0.08 + t / 700) * 1.5 : 0), ry, s.s * 1.6, s.s * 0.6)
          }
        }
      }
      this.starsKey = key
      this.starsAt = t
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.drawImage(this.stars2, 0, 0)
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    g.globalAlpha = 1

    // The horizon.
    const hw = W * easeOut(p * 1.3) * orbitsA
    if (hw > 0) {
      const hg = g.createLinearGradient(W / 2 - hw / 2, 0, W / 2 + hw / 2, 0)
      hg.addColorStop(0, ink(0))
      hg.addColorStop(0.5, ink(0.35))
      hg.addColorStop(1, ink(0))
      g.fillStyle = hg
      g.fillRect(W / 2 - hw / 2, horizon, hw, 1)
    }

    // The orbits ripple out of the jewel, and their planets.
    const flat = 0.26 + this.tilt.y * 0.22
    const rot = this.tilt.x * 0.35
    const r0 = Math.min(W, H) * 0.075
    const step = Math.min(W * 0.06, H * 0.07)
    const items: Array<{ body: Body; X: number; Y: number; depth: number; op: number }> = []
    BODIES.forEach((body, i) => {
      const op = clamp01(p * 2.2 - i * 0.2)
      const rx = (r0 + step * (i + 1)) * (0.3 + 0.7 * easeOut(op))
      const ry = rx * flat
      if (op > 0 && orbitsA > 0) {
        g.save()
        g.translate(gx, gy)
        g.rotate(rot)
        g.strokeStyle = ink((paper ? 0.4 : 0.24) * op * orbitsA)
        g.lineWidth = 0.9
        g.beginPath()
        g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
        g.stroke()
        g.restore()
      }
      if (motion && !sending) this.angles[i]! += (dt / 1000) * ((2 * Math.PI) / body.period)
      const ang = syzygyAngle(this.angles[i]!, align)
      const x = Math.cos(ang) * rx * gather
      const y = Math.sin(ang) * ry * gather
      items.push({
        body,
        X: gx + x * Math.cos(rot) - y * Math.sin(rot),
        Y: gy + x * Math.sin(rot) + y * Math.cos(rot),
        depth: Math.sin(ang),
        op: op * (sending ? clamp01(gather * 1.4) : 1)
      })
    })
    items.sort((a, b) => a.depth - b.depth)
    let hover: (typeof items)[number] | null = null
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const it of items) {
      if (it.op <= 0) continue
      const near = this.mouse.in && !sending && Math.hypot(this.mouse.x - it.X, this.mouse.y - it.Y) < 22
      if (near) hover = it
      const size = 20 + it.depth * 5 + (near ? 8 : 0)
      let alpha = Math.min(1, it.op * (0.55 + (it.depth + 1) * 0.22 + (near ? 0.3 : 0) + align * 0.4))
      // Planets passing behind the principle dim, so its words stay legible.
      if (!near && !sending && it.Y > gy + 40 && it.Y < bar.y && Math.abs(it.X - gx) < bar.w / 2 + 20) alpha *= 0.25
      g.globalAlpha = alpha
      g.font = `${size}px 'Cormorant Garamond', serif`
      g.fillStyle = acc
      g.shadowColor = acc
      g.shadowBlur = near || align > 0.5 ? 14 : 0
      g.fillText(it.body.glyph, it.X, it.Y)
      g.shadowBlur = 0
      if (near) {
        g.strokeStyle = ink(0.6)
        g.beginPath()
        g.arc(it.X, it.Y, 16, 0, Math.PI * 2)
        g.stroke()
      }
      const ry = horizon + (horizon - it.Y) * 0.55
      if (!sending && ry > horizon && ry < H) {
        g.globalAlpha = it.op * 0.22
        g.save()
        g.translate(it.X, ry)
        g.scale(1, -0.6)
        g.font = `${size * 0.9}px 'Cormorant Garamond', serif`
        g.fillText(it.body.glyph, 0, 0)
        g.restore()
      }
    }
    if (hover) {
      g.globalAlpha = 1
      g.font = `500 ${Math.round(11 * 1.2)}px 'Cinzel', 'Cormorant Garamond', serif`
      g.fillStyle = acc
      g.shadowColor = '#000'
      g.shadowBlur = 6
      g.fillText(`${hover.body.name} · ${hover.body.day} · ${hover.body.metal}`.toUpperCase(), hover.X, hover.Y + 26)
      g.shadowBlur = 0
    }
    g.globalAlpha = 1
    if (sending && sendMs >= SEND_MS) {
      this.unmount()
      this.sync()
      return
    }
    if (!motion) this.staticDrawn = true
  }
}

export const paganOrrery = new PaganOrrery()
