import { createBudgetedLoop, host, type BudgetedLoop, type PluginContext } from '@hermes/plugin-sdk'
import {
  chooseHost,
  clampStaff,
  clock,
  isPaganThemeName,
  presenceLine,
  staffShown,
  toneOfColor
} from './logic'
import { getPrefs, subscribePrefs, updatePrefs } from './prefs'

/*
 * Tier III: what CSS alone can't do. One overlay layer, mounted inside the active chat pane's zone so
 * it clips to that pane, draws Mercury Pagan's staff and crown, the ouroboros presence while Hermes
 * works, and the Quicksilver motion (Send's light, the seam on New chat, the reply's landing).
 *
 * It never edits Desktop's React-owned nodes: it reads the DOM, sets `data-pagan-*` attributes that
 * the theme's CSS keys on, and animates with the Web Animations API (which leaves markup alone).
 * Desktop DOM hooks are internals, not SDK API; when one is missing the overlay simply draws less.
 */

const FX_ID = 'pagan-fx'
const SURFACE = '[data-chat-surface]'
const HIDDEN_PANE = '[data-pane-hidden]'
const RUNNING_ROW = '[data-tool-row]:has([data-slot=tool-glyph] [role=status])'
const EXPLICIT_NEW_CHAT_ARIA_RE = /^new (chat|session)( tab)?$/i
const EASE = 'cubic-bezier(.32,.72,0,1)'

const CROWN_SVG = `<svg viewBox="0 0 120 80" fill="none" stroke="currentColor" aria-hidden="true"><path fill="currentColor" stroke="none" d="M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z"/><path fill="currentColor" stroke="none" d="M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z"/><circle cx="60" cy="13" r="6" fill="currentColor" stroke="none"/><circle cx="60" cy="13" r="11.5" stroke-width="2.2"/><path d="M60 24.5V82" stroke-width="2"/></svg>`
const OURO_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="pagan-qs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f7f9"/><stop offset=".5" stop-color="#8e9aa4"/><stop offset="1" stop-color="#e6ecf0"/></linearGradient></defs><g class="spin"><circle cx="20" cy="20" r="14" fill="none" stroke="url(#pagan-qs)" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="78 10"/><circle cx="30.6" cy="10.8" r="2.7" fill="currentColor"/></g><circle class="scales" cx="20" cy="20" r="9.5" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="1.5 3" opacity=".55"/></svg>`

/** True when a clicked element is an explicit "new chat / new chat tab" control. */
export function isExplicitNewChatTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false
  if (target.closest('.portal-new-session-main, .new-session-option, .portal-session-tab button')) return true
  const button = target.closest('button, [role="menuitem"], [role="option"]')
  const label = (button?.getAttribute('aria-label') || '').trim()
  return EXPLICIT_NEW_CHAT_ARIA_RE.test(label)
}

interface Box { x: number; y: number; w: number; h: number }

class PaganOverlay {
  private ctx: PluginContext | null = null
  private cleanups: Array<() => void> = []
  private loop: BudgetedLoop | null = null
  private running = false

  private hostEl: HTMLElement | null = null
  private zone: HTMLElement | null = null
  private fx: HTMLDivElement | null = null
  private parts: Record<string, HTMLElement> = {}

  private origin: Element | null = null
  private dirtyFrames = 0
  private busy = false
  private busyAt = 0
  private line = ''
  private lastDraft = ''
  private dragging = false
  private pos = 0.5

  attach(ctx: PluginContext): void {
    this.ctx = ctx
  }

  /** Follow the painted theme: run while Pagan is on screen, tear everything down otherwise. */
  start(): () => void {
    if (typeof document === 'undefined' || !this.ctx) return () => {}
    const ctx = this.ctx
    const root = document.documentElement
    const sync = () => (this.isActive() ? this.activate() : this.deactivate())
    const observer = new MutationObserver(() => {
      sync()
      this.paintRoot()
    })
    observer.observe(root, { attributes: true, attributeFilter: ['data-hermes-theme', 'data-shell', 'style'] })
    const offPrefs = subscribePrefs(() => {
      this.paintRoot()
      this.kick()
    })
    sync()
    return () => {
      observer.disconnect()
      offPrefs()
      this.deactivate()
      void ctx
    }
  }

  private isActive(): boolean {
    const root = document.documentElement
    return root.dataset.shell === 'portal' && isPaganThemeName(root.dataset.hermesTheme)
  }

  private activate(): void {
    if (this.running || !this.ctx) return
    this.running = true
    const ctx = this.ctx
    this.busy = Boolean(host?.state?.busy?.get?.())
    this.busyAt = Date.now()
    this.pos = getPrefs().staffPos
    this.paintRoot()

    this.loop = createBudgetedLoop(() => this.frame(), {
      fps: 30,
      idleWhen: () => !this.running || (!this.busy && this.dirtyFrames <= 0 && !this.dragging)
    })
    this.cleanups.push(() => this.loop?.dispose())

    const body = new MutationObserver(() => this.kick())
    body.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-chat-landing', 'data-pane-hidden', 'aria-current'] })
    this.cleanups.push(() => body.disconnect())

    this.cleanups.push(ctx.addEventListener(window, 'resize', () => this.kick()))
    this.cleanups.push(ctx.addEventListener(document, 'scroll', () => this.kick(), { capture: true, passive: true }))
    this.cleanups.push(
      ctx.addEventListener(document, 'input', (event: Event) => {
        const target = event.target instanceof Element ? event.target.closest('[data-slot=composer-rich-input], textarea') : null
        if (target) this.lastDraft = (target as HTMLElement).innerText ?? (target as HTMLTextAreaElement).value ?? ''
      }, true)
    )
    this.cleanups.push(
      ctx.addEventListener(window, 'click', (event: Event) => {
        if (event.target instanceof Element && event.target.closest(SURFACE)) this.origin = event.target
        if (isExplicitNewChatTarget(event.target)) this.seam()
      }, true)
    )
    this.cleanups.push(
      ctx.addEventListener(window, 'keydown', (event: Event) => {
        if (!(event instanceof KeyboardEvent) || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return
        const key = event.key.toLowerCase()
        if (key === 'n' || key === 't') this.seam()
      }, true)
    )
    this.cleanups.push(ctx.addEventListener(window, 'hermes:new-session-shortcut', () => this.seam()))

    if (host?.state?.busy?.subscribe) {
      this.cleanups.push(
        host.state.busy.subscribe(value => {
          const next = Boolean(value)
          if (next === this.busy) return
          this.busy = next
          if (next) {
            this.busyAt = Date.now()
            this.line = ''
            this.kick()
            this.ctx?.setTimeout(() => this.sendLight(), 0)
          } else {
            this.kick()
            this.ctx?.setTimeout(() => this.landReply(), 160)
          }
        })
      )
    }
    this.kick()
  }

  private deactivate(): void {
    if (!this.running) return
    this.running = false
    for (const fn of this.cleanups.splice(0)) fn()
    this.loop = null
    this.unmount()
    for (const el of document.querySelectorAll('[data-pagan-staff], [data-pagan-live]')) {
      el.removeAttribute('data-pagan-staff')
      el.removeAttribute('data-pagan-live')
    }
    const root = document.documentElement
    root.removeAttribute('data-pagan-tone')
    root.removeAttribute('data-pagan-motion')
    root.style.removeProperty('--pg-pos')
  }

  private motionOn(): boolean {
    if (!getPrefs().motion) return false
    return !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  }

  /** Root attributes the CSS keys on: tone (silver gets starlight), motion, staff position. */
  private paintRoot(): void {
    if (!this.running) return
    const root = document.documentElement
    const tone = toneOfColor(root.style.getPropertyValue('--theme-primary') || getComputedStyle(root).getPropertyValue('--theme-primary'))
    if (root.dataset.paganTone !== tone) root.dataset.paganTone = tone
    const motion = this.motionOn() ? 'on' : 'off'
    if (root.dataset.paganMotion !== motion) root.dataset.paganMotion = motion
    if (!this.dragging) this.pos = getPrefs().staffPos
    const pos = String(this.pos)
    if (root.style.getPropertyValue('--pg-pos') !== pos) root.style.setProperty('--pg-pos', pos)
  }

  private kick(frames = 8): void {
    if (!this.running) return
    this.dirtyFrames = Math.max(this.dirtyFrames, frames)
    this.loop?.wake()
  }

  /* ───────────────────────────── layout, every frame while needed ───────────────────────────── */

  private resolveHost(): HTMLElement | null {
    const active = document.activeElement
    const origin = this.origin?.isConnected ? this.origin : null
    const candidates = [...document.querySelectorAll<HTMLElement>(SURFACE)].map(el => {
      const r = el.getBoundingClientRect()
      return {
        host: el,
        hidden: Boolean(el.closest(HIDDEN_PANE)) || r.width < 1 || r.height < 1,
        containsOrigin: Boolean(origin && el.contains(origin)),
        containsFocus: Boolean(active && active !== document.body && el.contains(active)),
        primary: el.dataset.sessionAnchor === 'workspace'
      }
    })
    return chooseHost(candidates)
  }

  private mount(surface: HTMLElement): void {
    const zone = surface.closest<HTMLElement>('[data-tree-group]')
    const container = zone && getComputedStyle(zone).position !== 'static' ? zone : surface
    if (this.fx && this.zone === container && this.fx.isConnected) return
    this.unmount()
    const fx = document.createElement('div')
    fx.id = FX_ID
    fx.innerHTML =
      `<i class="staff"></i><i class="flow"></i><i class="foot"></i>` +
      `<button type="button" class="grab" title="Drag to move the staff" aria-label="Move Hermes’s staff"></button>` +
      `<button type="button" class="crown" title="Re-centre the staff" aria-label="Re-centre Hermes’s staff">${CROWN_SVG}</button>` +
      `<div class="presence" hidden aria-hidden="true"><span class="ouro">${OURO_SVG}</span><div><div class="who"><span class="name">Hermes</span><span>·</span><span class="time"></span></div><div class="act"></div></div></div>`
    container.appendChild(fx)
    this.fx = fx
    this.zone = container
    this.parts = Object.fromEntries(
      ['staff', 'flow', 'foot', 'grab', 'crown', 'presence', 'ouro', 'time', 'act'].map(n => [n, fx.querySelector<HTMLElement>(`.${n}`)!])
    )
    this.wireStaff()
  }

  private unmount(): void {
    this.fx?.remove()
    this.fx = null
    this.zone = null
    this.parts = {}
    this.line = ''
  }

  private rel(el: Element): Box {
    const a = el.getBoundingClientRect()
    const z = this.zone!.getBoundingClientRect()
    return { x: a.left - z.left, y: a.top - z.top, w: a.width, h: a.height }
  }

  /** The column the conversation's turns are laid in (inside the thread's side padding). */
  private column(surface: HTMLElement): Box | null {
    const content = surface.querySelector('[data-slot=aui_thread-content]')
    if (!content || !this.zone) return null
    const box = this.rel(content)
    const cs = getComputedStyle(content)
    const pl = parseFloat(cs.paddingLeft) || 0
    const pr = parseFloat(cs.paddingRight) || 0
    return { x: box.x + pl, y: box.y, w: Math.max(0, box.w - pl - pr), h: box.h }
  }

  private staffX(surface: HTMLElement): number | null {
    const col = this.column(surface)
    return col ? col.x + col.w * this.pos : null
  }

  private frame(): void {
    if (!this.running) return
    this.dirtyFrames -= 1
    const surface = this.resolveHost()
    for (const el of document.querySelectorAll<HTMLElement>('[data-pagan-staff], [data-pagan-live]')) {
      if (el !== surface) {
        el.removeAttribute('data-pagan-staff')
        el.removeAttribute('data-pagan-live')
      }
    }
    if (!surface) {
      this.unmount()
      this.hostEl = null
      return
    }
    this.hostEl = surface
    this.mount(surface)
    const prefs = getPrefs()
    const landing = surface.dataset.chatLanding === 'true'
    const showStaff = staffShown({ enabled: prefs.staff, paneWidth: surface.getBoundingClientRect().width, landing })
    surface.toggleAttribute('data-pagan-staff', showStaff)

    const blocked = Boolean(surface.querySelector('[data-slot=tool-approval-card]'))
    const live = this.busy && prefs.presence && !landing
    surface.toggleAttribute('data-pagan-live', live)
    const fx = this.fx!
    fx.toggleAttribute('data-busy', this.busy)
    fx.toggleAttribute('data-blocked', blocked)

    const viewport = surface.querySelector('[data-slot=aui_thread-viewport]')
    const composer = surface.querySelector('[data-slot=composer-surface]') ?? surface.querySelector('[data-slot=composer-dock]')
    const header = this.zone?.querySelector('[data-panel-header]')
    const vp = viewport ? this.rel(viewport) : this.rel(surface)
    const top = header ? Math.max(0, this.rel(header).y + this.rel(header).h) : vp.y
    const bottom = (composer ? this.rel(composer).y : vp.y + vp.h) - 18
    const x = this.staffX(surface)

    for (const n of ['staff', 'flow', 'foot', 'grab', 'crown']) this.parts[n]!.hidden = !showStaff || x === null
    if (showStaff && x !== null) {
      const height = `${Math.max(0, bottom - top)}px`
      Object.assign(this.parts.staff!.style, { left: `${x}px`, top: `${top}px`, height })
      Object.assign(this.parts.grab!.style, { left: `${x}px`, top: `${top}px`, height })
      Object.assign(this.parts.flow!.style, { left: `${x}px`, top: `${top}px` })
      fx.style.setProperty('--pg-fall', `${Math.max(0, bottom - top - 120)}px`)
      Object.assign(this.parts.foot!.style, { left: `${x}px`, top: `${bottom}px` })
      Object.assign(this.parts.crown!.style, { left: `${x}px`, top: `${Math.max(0, top - 40)}px` })
    }

    this.layoutPresence(surface, live, blocked, showStaff ? x : null)
  }

  private layoutPresence(surface: HTMLElement, live: boolean, blocked: boolean, staffX: number | null): void {
    const presence = this.parts.presence!
    if (!live) {
      presence.hidden = true
      this.line = ''
      this.parts.act!.replaceChildren()
      return
    }
    const groups = surface.querySelectorAll('[data-slot=aui_message-group]')
    const group = groups[groups.length - 1]
    const anchor = group?.querySelector('[data-slot=aui_response-group]')
    if (!group) {
      presence.hidden = true
      return
    }
    presence.hidden = false
    const a = anchor ? this.rel(anchor) : (() => { const g = this.rel(group); return { x: g.x, y: g.y + g.h, w: g.w, h: 0 } })()
    presence.style.left = `${staffX !== null ? staffX - 21 : a.x}px`
    presence.style.top = `${a.y + 8}px`

    const running = [...group.querySelectorAll(RUNNING_ROW)].pop()
    const rows = group.querySelectorAll('[data-tool-row]').length
    const next = presenceLine({
      blocked,
      runningStep: running?.querySelector('[data-slot=tool-title]')?.textContent ?? null,
      // The streaming marker flags the whole running turn, so "writing" is read from reply text appearing.
      streaming: Boolean(group.querySelector('.aui-md')?.textContent?.trim()),
      doneSteps: rows - (running ? 1 : 0)
    })
    if (next !== this.line) this.say(next)
    this.parts.time!.textContent = blocked ? 'waiting for you' : clock(Date.now() - this.busyAt)
  }

  private say(text: string): void {
    this.line = text
    const act = this.parts.act!
    for (const old of act.querySelectorAll('span:not(.out)')) {
      old.classList.add('out')
      this.ctx?.setTimeout(() => old.remove(), 600)
    }
    const span = document.createElement('span')
    span.textContent = text
    act.appendChild(span)
  }

  /* ───────────────────────────── the staff: drag and re-centre ───────────────────────────── */

  private wireStaff(): void {
    const grab = this.parts.grab!
    const crown = this.parts.crown!
    const setPos = (value: number, save: boolean) => {
      this.pos = clampStaff(value)
      document.documentElement.style.setProperty('--pg-pos', String(this.pos))
      if (save) updatePrefs({ staffPos: this.pos })
      this.kick()
    }
    grab.addEventListener('pointerdown', event => {
      const surface = this.hostEl
      const col = surface && this.column(surface)
      if (!col || !this.zone) return
      event.preventDefault()
      grab.setPointerCapture(event.pointerId)
      this.dragging = true
      const zoneLeft = this.zone.getBoundingClientRect().left
      const move = (e: PointerEvent) => setPos((e.clientX - zoneLeft - col.x) / Math.max(1, col.w), false)
      const up = () => {
        this.dragging = false
        grab.removeEventListener('pointermove', move)
        grab.removeEventListener('pointerup', up)
        grab.removeEventListener('pointercancel', up)
        setPos(this.pos, true)
      }
      grab.addEventListener('pointermove', move)
      grab.addEventListener('pointerup', up)
      grab.addEventListener('pointercancel', up)
    })
    grab.addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      setPos(this.pos + (event.key === 'ArrowLeft' ? -0.02 : 0.02), true)
    })
    crown.addEventListener('click', () => {
      setPos(0.5, true)
      const c = this.rel(crown)
      this.radiate(c.x + c.w / 2, c.y + 8)
    })
  }

  /* ───────────────────────────── Quicksilver motion ───────────────────────────── */

  private dot(cls: string, style: Record<string, string>): HTMLElement {
    const el = document.createElement('i')
    el.className = cls
    Object.assign(el.style, style)
    this.fx!.appendChild(el)
    return el
  }

  private anim(el: Element | null | undefined, frames: Keyframe[], ms: number, opts: KeyframeAnimationOptions = {}): Animation | null {
    if (!el || !this.motionOn() || typeof (el as HTMLElement).animate !== 'function') return null
    return (el as HTMLElement).animate(frames, { duration: ms, easing: EASE, fill: 'forwards', ...opts })
  }

  private later(ms: number, fn: () => void): void {
    this.ctx?.setTimeout(fn, ms)
  }

  private radiate(x: number, y: number): void {
    if (!this.fx || !this.motionOn()) return
    const ping = this.dot('ping', { left: `${x}px`, top: `${y}px` })
    this.anim(ping, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(5)', opacity: 0 }], 900, { easing: 'ease-out' })
    this.anim(this.parts.crown, [{}, { filter: 'drop-shadow(0 0 14px var(--pg-acc)) brightness(1.6)', offset: 0.3 }, {}], 1200, { fill: 'none' })
    this.later(1000, () => ping.remove())
  }

  /** Send: two lights run along the command bar's edge to the staff, and a bead climbs it to the crown. */
  private sendLight(): void {
    if (!this.running || !this.motionOn()) return
    const surface = this.resolveHost()
    if (!surface) return
    this.mount(surface)
    const bar = surface.querySelector('[data-slot=composer-surface]')
    if (!bar || !this.fx) return
    const b = this.rel(bar)
    const showStaff = surface.hasAttribute('data-pagan-staff') || staffShown({ enabled: getPrefs().staff, paneWidth: surface.getBoundingClientRect().width, landing: false })
    const x = (showStaff ? this.staffX(surface) : null) ?? b.x + b.w / 2

    const input = surface.querySelector('[data-slot=composer-rich-input]')
    if (input && this.lastDraft.trim()) {
      const r = this.rel(input)
      const ghost = this.dot('ghost', { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, font: getComputedStyle(input).font })
      ghost.textContent = this.lastDraft.trim()
      this.anim(ghost, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-26px)', filter: 'blur(6px)' }], 900, { easing: 'ease-out' })
      this.later(900, () => ghost.remove())
    }
    this.lastDraft = ''
    const left = this.dot('edge', { left: `${b.x + 14}px`, top: `${b.y - 1}px` })
    const right = this.dot('edge', { left: `${b.x + b.w - 94}px`, top: `${b.y - 1}px` })
    this.anim(left, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translateX(${x - b.x - 54}px)`, opacity: 1 }], 800)
    this.anim(right, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translateX(${x - (b.x + b.w - 94) - 40}px)`, opacity: 1 }], 800)
    this.anim(bar, [{}, { borderColor: 'var(--pg-acc)', boxShadow: '0 0 16px -2px color-mix(in srgb, var(--pg-acc) 45%, transparent)', offset: 0.45 }, {}], 1600, { fill: 'none' })

    this.later(780, () => {
      left.remove()
      right.remove()
      if (!this.fx) return
      const spark = this.dot('spark', { left: `${x}px`, top: `${b.y}px` })
      this.anim(spark, [{ transform: 'scale(.3)' }, { transform: 'scale(1.5)', offset: 0.4 }, { transform: 'scale(.4)', opacity: 0 }], 500)
      if (!showStaff || this.parts.crown!.hidden) {
        this.later(500, () => spark.remove())
        return
      }
      const topY = this.rel(this.parts.crown!).y + 8
      const climb = b.y - topY
      const trail = this.dot('trail', { left: `${x}px`, top: `${topY}px`, height: `${climb}px` })
      const bead = this.dot('bead', { left: `${x}px`, top: `${b.y}px` })
      this.anim(trail, [{ transform: 'scaleY(0)', opacity: 1 }, { transform: 'scaleY(1)', opacity: 0.9, offset: 0.7 }, { transform: 'scaleY(1)', opacity: 0 }], 1100)
      this.anim(bead, [{ transform: 'none' }, { transform: `translateY(${-climb}px)` }], 760, { easing: 'cubic-bezier(.5,0,.2,1)' })
      this.later(760, () => {
        bead.remove()
        this.radiate(x, topY)
        this.later(300, () => this.dropToPresence())
      })
      this.later(1700, () => {
        trail.remove()
        spark.remove()
      })
    })
  }

  /** The drop falls from the crown into the ouroboros as he wakes. */
  private dropToPresence(): void {
    const ouro = this.parts.ouro
    if (!this.fx || !ouro || this.parts.presence!.hidden || this.parts.crown!.hidden) return
    const r = this.rel(ouro)
    const x = r.x + r.w / 2
    const top = this.rel(this.parts.crown!).y + 8
    const fall = r.y + r.h / 2 - top
    if (fall <= 0) return
    const bead = this.dot('bead', { left: `${x}px`, top: `${top}px` })
    this.anim(bead, [{ transform: 'none' }, { transform: `translateY(${fall}px)` }], 700, { easing: 'cubic-bezier(.6,0,.4,1)' })
    this.later(700, () => {
      bead.remove()
      this.anim(ouro, [{ transform: 'scale(.4)', filter: 'brightness(3) blur(2px)' }, { transform: 'none' }], 600, { fill: 'none' })
      this.radiate(x, r.y + r.h / 2)
    })
  }

  /** The reply lands: its paragraphs rise in turn, a flare on the capital, a sheen down the text. */
  private landReply(): void {
    if (!this.running || !this.motionOn() || this.busy) return
    const surface = this.hostEl ?? this.resolveHost()
    const groups = surface?.querySelectorAll('[data-slot=aui_message-group]')
    const md = groups?.[groups.length - 1]?.querySelector('.aui-md')
    if (!surface || !md || !this.fx) return
    ;[...md.children].slice(0, 8).forEach((child, i) =>
      this.anim(child, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 600, { delay: i * 120, fill: 'backwards' })
    )
    const first = md.firstElementChild
    const m = this.rel(md)
    if (first) {
      const p = this.rel(first)
      const flare = this.dot('flare', { left: `${p.x + 22}px`, top: `${p.y + 22}px` })
      this.anim(flare, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, offset: 0.25 }, { opacity: 0, transform: 'scale(1.4)' }], 1600, { easing: 'ease-out' })
      this.later(1700, () => flare.remove())
    }
    const sheen = this.dot('sheen', { left: `${m.x - 8}px`, top: `${m.y}px`, width: `${m.w + 16}px`, height: '80px' })
    this.anim(sheen, [{ transform: 'translateY(-40px)', opacity: 1 }, { transform: `translateY(${Math.max(0, m.h)}px)`, opacity: 0 }], 1600, { delay: 300 })
    this.later(2000, () => sheen.remove())
    this.anim(surface.querySelector('[data-slot=composer-surface]'), [{}, { boxShadow: '0 0 34px -10px color-mix(in srgb, var(--pg-acc) 60%, transparent)', offset: 0.4 }, {}], 1800, { delay: 300, fill: 'none' })
  }

  /** New chat: a seam of light down the staff and the old conversation parts to either side. */
  private seam(): void {
    if (!this.running || !this.motionOn()) return
    const surface = this.resolveHost()
    const viewport = surface?.querySelector<HTMLElement>('[data-slot=aui_thread-viewport]')
    if (!surface || !viewport || surface.dataset.chatLanding === 'true') return
    this.mount(surface)
    if (!this.fx) return
    const v = this.rel(viewport)
    const x = (surface.hasAttribute('data-pagan-staff') ? this.staffX(surface) : null) ?? v.x + v.w / 2
    const scrollTop = viewport.scrollTop
    const halves = (['l', 'r'] as const).map(side => {
      const half = document.createElement('b')
      half.className = 'half'
      Object.assign(half.style, {
        left: `${v.x}px`, top: `${v.y}px`, width: `${v.w}px`, height: `${v.h}px`,
        clipPath: side === 'l' ? `inset(0 ${v.x + v.w - x}px 0 0)` : `inset(0 0 0 ${x - v.x}px)`
      })
      const copy = viewport.cloneNode(true) as HTMLElement
      copy.removeAttribute('data-slot')
      copy.inert = true
      copy.style.cssText = 'position:absolute;inset:0;overflow:hidden'
      half.appendChild(copy)
      this.fx!.appendChild(half)
      copy.scrollTop = scrollTop
      return half
    })
    const line = this.dot('seam', { left: `${x}px`, top: `${v.y}px`, height: `${v.h}px` })
    this.anim(line, [{ transform: 'scaleY(0)', opacity: 1 }, { transform: 'scaleY(1)', opacity: 1, offset: 0.5 }, { transform: 'scaleY(1)', opacity: 0 }], 1300)
    this.later(380, () => {
      this.anim(halves[0], [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-60px)', opacity: 0, filter: 'blur(8px)' }], 1000)
      this.anim(halves[1], [{ transform: 'none', opacity: 1 }, { transform: 'translateX(60px)', opacity: 0, filter: 'blur(8px)' }], 1000)
    })
    this.later(1500, () => {
      halves.forEach(h => h.remove())
      line.remove()
    })
  }
}

export const paganOverlay = new PaganOverlay()
