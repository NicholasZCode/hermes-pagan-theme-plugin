import { createBudgetedLoop, host, type BudgetedLoop, type PluginContext } from '@hermes/plugin-sdk'
import {
  AXIS,
  chooseHost,
  clampStaff,
  clock,
  isPaganThemeName,
  JEWEL_Y,
  LANDING_CROWN,
  presenceLine,
  promptFolds,
  rookLegs,
  STAFF_CROWN,
  staffShown,
  toneOfColor,
  MUTED_LIGHT
} from './logic'

/**
 * Show or hide without touching the DOM when nothing changes. Re-setting `hidden` (or any attribute)
 * to the same value still records a mutation, and Desktop's :has() rules re-check the ancestors of
 * every mutation; doing it each frame made every frame pay a style pass.
 */
function show(el: HTMLElement | null | undefined, visible: boolean): void {
  if (el && el.hidden === visible) el.hidden = !visible
}

function setAttr(el: Element | null | undefined, name: string, on: boolean): void {
  if (el && el.hasAttribute(name) !== on) el.toggleAttribute(name, on)
}

type LayoutProp = 'left' | 'top' | 'width' | 'height' | 'marginLeft' | 'visibility'

function setStyle(el: HTMLElement | null | undefined, prop: LayoutProp, val: string): void {
  if (el && el.style[prop] !== val) el.style[prop] = val
}

function setVar(el: HTMLElement | null | undefined, name: string, val: string): void {
  if (el && el.style.getPropertyValue(name) !== val) el.style.setProperty(name, val)
}
import { nextPrinciple, PRINCIPLE_VAR, principleCssValue } from './greeting'
import { landingMayChange, paganOrrery } from './orrery'
import { getPrefs, subscribePrefs, updatePrefs } from './prefs'

/*
 * Tier III: what CSS alone can't do. One overlay layer, mounted inside the active chat pane's zone so
 * it clips to that pane, draws Mercury Pagan's staff and crown, the ouroboros presence while Hermes
 * works, the fold on long prompts, and the motion.
 *
 * The motion is one choreography, the Axis (logic.ts AXIS): the caduceus crown is a single node that
 * stands above the principle on the new-chat screen and at the head of the staff in a conversation,
 * and every transition moves it (FLIP) rather than swapping it. New chat: the old chat sinks, the
 * staff draws up into the crown, the crown travels down to its seat while the composer rises to meet
 * it, and the sky (orrery.ts) ripples out of it. Send: the words lift, the planets gather into the
 * crown as it rises and the composer sinks, the line between them becomes the staff, and a bead falls
 * into the ouroboros. The reply: the ouroboros closes into Hermes's lozenge and the text rises.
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
/** Travel (in and out), settle, and leave. */
const GLIDE = 'cubic-bezier(.65,0,.35,1)'
const SETTLE = 'cubic-bezier(.22,1,.36,1)'
const ACCEL = 'cubic-bezier(.55,0,1,.45)'
const VIEWPORT = '[data-slot=aui_thread-viewport]'
const DOCK = '[data-slot=composer-dock]'
const BAR = '[data-slot=composer-surface]'
const PROMPT_ROOT = '[data-slot=aui_user-message-root]'
const PROMPT_TEXT = `${PROMPT_ROOT} [data-slot=aui_user-message-text]`
/** The side nav's chats outside any project, under the theme's CHATS header. */
const LOOSE_CHATS = '.portal-agent-projects + .portal-session-list'

/** The stem is 3.75 units of the 120-unit crown (exactly the staff's 2px at the crown's 64px) at the
 *  staff's 85% opacity, so the staff runs on out of the crown without a step in width or tone. */
const CROWN_SVG = `<svg viewBox="0 0 120 80" fill="none" stroke="currentColor" aria-hidden="true"><path fill="currentColor" stroke="none" d="M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z"/><path fill="currentColor" stroke="none" d="M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z"/><circle cx="60" cy="13" r="6" fill="currentColor" stroke="none"/><circle cx="60" cy="13" r="11.5" stroke-width="2.2"/><path d="M60 24.5V82" stroke-width="3.75" stroke-opacity=".85"/></svg>`
/** The ouroboros as two stacked SVGs that each turn whole: rotating an element is the compositor's
 *  job, where rotating a group inside one SVG re-laid and repainted it every frame. */
const OURO_SVG = `<svg class="spin" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="pagan-qs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f7f9"/><stop offset=".5" stop-color="#8e9aa4"/><stop offset="1" stop-color="#e6ecf0"/></linearGradient></defs><circle cx="20" cy="20" r="14" fill="none" stroke="url(#pagan-qs)" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="78 10"/><circle cx="30.6" cy="10.8" r="2.7" fill="currentColor"/></svg><svg class="scales" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="9.5" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="1.5 3" opacity=".55"/></svg>`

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
  private watchedContent: HTMLElement | null = null
  private busy = false
  private busyAt = 0
  private line = ''
  private lastDraft = ''
  private dragging = false
  private pos = 0.5
  private principle: string | null = null
  private storedId: string | null = null

  /** The staff and the presence wait for the Axis send to hand over (performance.now() times). */
  private holds = { staff: 0, presence: 0 }
  /** The chat just left by New chat: where its crown and command bar were. */
  private leaving: { at: number; crown: Box | null; bar: DOMRect | null } | null = null
  /** The crown's seat on the landing, read while nothing is moving the dock. */
  private seat: Box | null = null
  private presenceGhost: HTMLElement | null = null
  /** His reply text showed while he worked (so it is already read, and doesn't rise again). */
  private streamed = false

  /** Prompts that run past the fold, and the ones you've opened (by Desktop's message id). */
  private folds = new WeakMap<Element, boolean>()
  private foldWatch: ResizeObserver | null = null
  private openPrompts = new Set<string>()
  /** The presence clock's one text node, edited in place. Setting textContent swaps in a new node
   *  every tick, and an inserted node makes the browser re-check every :has() rule up the page
   *  (Desktop's and the theme's): ~1,000 elements restyled 30 times a second while he worked. */
  private clockText: Text | null = null
  /** Permanent <span> and Text node inside .act so say() updates text in place without childList churn. */
  private actSpan: HTMLSpanElement | null = null
  private actText: Text | null = null
  /** The command bar the staff ends at: its height changing (a longer draft) moves the staff's foot. */
  private barWatch: ResizeObserver | null = null
  private watchedBar: Element | null = null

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
    this.storedId = host?.state?.focusedStoredSessionId?.get?.() ?? null
    if (!this.principle) this.principle = nextPrinciple()
    this.paintRoot()

    this.loop = createBudgetedLoop(() => this.frame(), {
      fps: 30,
      idleWhen: () => !this.running || (this.dirtyFrames <= 0 && !this.dragging && performance.now() > Math.max(this.holds.staff, this.holds.presence))
    })
    this.cleanups.push(() => this.loop?.dispose())
    // While he works, the staff and the presence follow the turn four times a second (and at once
    // when the turn's size changes, through the size watcher). Laying out every frame instead forced
    // a style pass per frame, which Desktop's stylesheet makes costly: the whole app stuttered.
    this.cleanups.push(ctx.setInterval(() => { if (this.busy) this.kick(1) }, 250))

    paganOrrery.choreo = {
      landing: surface => this.landing(surface),
      lift: (input, text) => this.lift(input, text),
      send: (surface, bar) => this.sendFromLanding(surface, bar)
    }
    this.cleanups.push(() => { paganOrrery.choreo = null })

    if (typeof ResizeObserver !== 'undefined') {
      const bars = new ResizeObserver(() => this.kick(2))
      this.barWatch = bars
      this.cleanups.push(() => {
        bars.disconnect()
        this.barWatch = null
        this.watchedBar = null
        this.watchedContent = null
      })
      const watch = new ResizeObserver(entries => {
        for (const entry of entries) this.measureFold(entry.target as HTMLElement)
      })
      this.foldWatch = watch
      this.cleanups.push(() => {
        watch.disconnect()
        this.foldWatch = null
        this.folds = new WeakMap()
      })
    }

    // Typing in the composer, and the overlay's own layer, never move the staff: ignoring them keeps
    // every keystroke free of an extra layout pass. The composer growing is watched by size instead.
    const body = new MutationObserver(records => { if (landingMayChange(records)) this.kick() })
    body.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-chat-landing', 'data-pane-hidden', 'aria-current'] })
    this.cleanups.push(() => body.disconnect())

    this.cleanups.push(ctx.addEventListener(window, 'resize', () => this.kick()))
    this.cleanups.push(ctx.addEventListener(document, 'scroll', () => this.kick(), { capture: true, passive: true }))
    // SHOW ALL / SHOW LESS under a folded prompt. The prompt is Desktop's edit button (it opens the
    // editor on click and primes it on pointerdown), so a hit on the fold line is kept from it.
    for (const type of ['pointerdown', 'mousedown']) {
      this.cleanups.push(
        ctx.addEventListener(window, type, (event: Event) => {
          if (!this.foldHit(event)) return
          event.preventDefault()
          event.stopPropagation()
        }, true)
      )
    }
    this.cleanups.push(
      ctx.addEventListener(window, 'click', (event: Event) => {
        const fold = this.foldHit(event)
        if (fold) {
          event.preventDefault()
          event.stopPropagation()
          this.toggleFold(fold)
          return
        }
        if (this.onChatsHeader(event)) {
          event.preventDefault()
          event.stopPropagation()
          updatePrefs({ chatsFolded: !getPrefs().chatsFolded })
          return
        }
        if (event.target instanceof Element) {
          const sendBtn = event.target.closest('.portal-composer-send, .portal-composer-queue')
          if (sendBtn) {
            const input = sendBtn.closest(SURFACE)?.querySelector<HTMLElement>('[data-slot=composer-rich-input], textarea')
            if (input) this.lastDraft = ((input as HTMLTextAreaElement).value ?? input.textContent ?? '').trim()
          }
          if (event.target.closest(SURFACE)) this.origin = event.target
        }
        if (isExplicitNewChatTarget(event.target)) this.newChat()
      }, true)
    )
    this.cleanups.push(
      ctx.addEventListener(window, 'keydown', (event: Event) => {
        if (!(event instanceof KeyboardEvent)) return
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.target instanceof Element) {
          const input = event.target.closest<HTMLElement>('[data-slot=composer-rich-input], textarea')
          if (input) this.lastDraft = ((input as HTMLTextAreaElement).value ?? input.textContent ?? '').trim()
        }
        if (event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return
        const key = event.key.toLowerCase()
        if (key === 'n' || key === 't') this.newChat()
      }, true)
    )
    this.cleanups.push(ctx.addEventListener(window, 'hermes:new-session-shortcut', () => this.newChat()))
    // A new draft reached any other way (sidebar, palette, closing the open chat) still gets a fresh principle.
    if (host?.state?.focusedStoredSessionId?.subscribe) {
      this.cleanups.push(
        host.state.focusedStoredSessionId.subscribe(value => {
          const next = value ?? null
          if (this.storedId !== null && next === null) this.rotatePrinciple()
          this.storedId = next
        })
      )
    }

    if (host?.state?.busy?.subscribe) {
      this.cleanups.push(
        host.state.busy.subscribe(value => {
          const next = Boolean(value)
          if (next === this.busy) return
          this.busy = next
          if (next) {
            this.busyAt = Date.now()
            this.streamed = false
            this.line = ''
            this.kick()
            this.ctx?.setTimeout(() => this.sendLight(), 0)
          } else {
            // Land in the same task Desktop goes idle, before a frame can paint the reply unheralded.
            this.keepPresence()
            if (!this.landReply()) this.ctx?.setTimeout(() => this.landReply(), 160)
            this.kick()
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
    root.removeAttribute('data-pagan-mode')
    root.removeAttribute('data-pagan-motion')
    root.removeAttribute('data-pagan-chats')
    for (const el of document.querySelectorAll('[data-pagan-count]')) el.removeAttribute('data-pagan-count')
    for (const el of document.querySelectorAll('[data-pagan-fold]')) el.removeAttribute('data-pagan-fold')
    for (const el of document.querySelectorAll('[data-pagan-zone]')) el.removeAttribute('data-pagan-zone')
    this.holds = { staff: 0, presence: 0 }
    this.leaving = null
    this.seat = null
    root.style.removeProperty('--pg-pos')
    root.style.removeProperty(PRINCIPLE_VAR)
  }

  private motionOn(): boolean {
    if (!getPrefs().motion) return false
    return !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  }

  /** Root attributes the CSS keys on: tone (silver gets starlight), light/dark, motion, staff position. */
  private paintRoot(): void {
    if (!this.running) return
    const root = document.documentElement
    const tone = toneOfColor(root.style.getPropertyValue('--theme-primary') || getComputedStyle(root).getPropertyValue('--theme-primary'))
    if (root.dataset.paganTone !== tone) root.dataset.paganTone = tone
    // Desktop's Light / Dark / System setting, read from the palette it painted (see MUTED_LIGHT).
    const mode = root.style.getPropertyValue('--dt-muted').trim().toLowerCase() === MUTED_LIGHT ? 'light' : 'dark'
    if (root.dataset.paganMode !== mode) root.dataset.paganMode = mode
    const chats = getPrefs().chatsFolded ? 'folded' : 'open'
    if (root.dataset.paganChats !== chats) root.dataset.paganChats = chats
    const motion = this.motionOn() ? 'on' : 'off'
    if (root.dataset.paganMotion !== motion) root.dataset.paganMotion = motion
    if (!this.dragging) this.pos = getPrefs().staffPos
    const pos = String(this.pos)
    if (root.style.getPropertyValue('--pg-pos') !== pos) root.style.setProperty('--pg-pos', pos)
    const principle = this.principle ? principleCssValue(this.principle) : ''
    if (principle && root.style.getPropertyValue(PRINCIPLE_VAR) !== principle) root.style.setProperty(PRINCIPLE_VAR, principle)
  }

  /** A fresh Hermetic principle under the ☿ on the new-chat screen (never the one just shown). */
  private rotatePrinciple(): void {
    if (!this.running) return
    this.principle = nextPrinciple(this.principle)
    this.paintRoot()
  }

  private newChat(): void {
    this.rotatePrinciple()
    this.leaveChat()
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
    const candidates = [...document.querySelectorAll<HTMLElement>(SURFACE)].filter(el => !el.closest(`#${FX_ID}`)).map(el => {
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
    this.clockText = document.createTextNode('')
    this.parts.time!.appendChild(this.clockText)
    this.actSpan = document.createElement('span')
    this.actText = document.createTextNode('')
    this.actSpan.appendChild(this.actText)
    this.parts.act!.appendChild(this.actSpan)
    this.wireStaff()
  }

  private unmount(): void {
    this.fx?.remove()
    this.fx = null
    this.zone = null
    this.parts = {}
    this.clockText = null
    this.actSpan = null
    this.actText = null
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

  /** A click on the CHATS header: it is the list's own ::before, so the hit lands on the list itself. */
  private onChatsHeader(event: Event): boolean {
    if (!(event instanceof MouseEvent) || !(event.target instanceof HTMLElement) || !event.target.matches(LOOSE_CHATS)) return false
    const list = event.target
    const head = getComputedStyle(list, '::before')
    const height = (parseFloat(head.height) || 0) + (parseFloat(head.marginBottom) || 0) + (parseFloat(getComputedStyle(list).paddingTop) || 0)
    return event.clientY - list.getBoundingClientRect().top <= Math.max(height, 12)
  }

  /** How many chats the folded CHATS header stands for. */
  private countChats(): void {
    for (const list of document.querySelectorAll<HTMLElement>(LOOSE_CHATS)) {
      const n = String(list.querySelectorAll('[data-slot=row-button]').length)
      if (list.dataset.paganCount !== n) list.dataset.paganCount = n
    }
  }

  /** Stamp data-pagan-zone="chat" / "panel" on [data-tree-group] so CSS avoids top-level :has(). */
  private stampZones(): void {
    for (const el of document.querySelectorAll<HTMLElement>('[data-tree-group]')) {
      const isSessions = el.getAttribute('data-zone-pane') === 'sessions'
      const hasChat = Boolean(el.querySelector(SURFACE))
      let want: 'chat' | 'panel' | null = null
      if (!isSessions && hasChat) {
        want = 'chat'
      } else if (
        !isSessions &&
        !hasChat &&
        el.hasAttribute('data-window-end') &&
        !el.hasAttribute('data-window-start') &&
        !el.hasAttribute('data-pane-host') &&
        !el.hasAttribute('data-composer-owner')
      ) {
        want = 'panel'
      }
      if (want === null) {
        if (el.hasAttribute('data-pagan-zone')) el.removeAttribute('data-pagan-zone')
      } else if (el.getAttribute('data-pagan-zone') !== want) {
        el.setAttribute('data-pagan-zone', want)
      }
    }
  }

  private frame(): void {
    if (!this.running) return
    this.countChats()
    this.stampZones()
    this.dirtyFrames -= 1
    const surface = this.resolveHost()
    for (const el of document.querySelectorAll<HTMLElement>('[data-pagan-staff], [data-pagan-live]')) {
      // (The old chat's copy, sinking in the overlay, keeps its staff layout.)
      if (el !== surface && !el.closest(`#${FX_ID}`)) {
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
    setAttr(surface, 'data-pagan-staff', showStaff)

    const blocked = Boolean(surface.querySelector('[data-slot=tool-approval-card]'))
    const live = this.busy && prefs.presence && !landing
    setAttr(surface, 'data-pagan-live', live)
    const fx = this.fx!
    setAttr(fx, 'data-busy', this.busy)
    setAttr(fx, 'data-blocked', blocked)
    setAttr(fx, 'data-landing', landing)
    this.foldPrompts(surface)
    const now = performance.now()

    const viewport = surface.querySelector('[data-slot=aui_thread-viewport]')
    // The dock holds the command bar and everything stacked on it (open-file strips, todos, the
    // queue): the staff never runs down into any of it.
    const composer = surface.querySelector(DOCK) ?? surface.querySelector(BAR)
    if (composer !== this.watchedBar && this.barWatch) {
      if (this.watchedBar) this.barWatch.unobserve(this.watchedBar)
      if (composer) this.barWatch.observe(composer)
      this.watchedBar = composer
    }
    // The conversation's own size (a reply streaming in): the staff's foot follows it.
    const content = surface.querySelector<HTMLElement>('[data-slot=aui_thread-content]')
    if (content !== this.watchedContent && this.barWatch) {
      if (this.watchedContent) this.barWatch.unobserve(this.watchedContent)
      if (content) this.barWatch.observe(content)
      this.watchedContent = content
    }
    const header = this.zone?.querySelector('[data-panel-header]')
    const vp = viewport ? this.rel(viewport) : this.rel(surface)
    const top = header ? Math.max(0, this.rel(header).y + this.rel(header).h) : vp.y
    // And it ends with the conversation: under his last reply when that ends above the dock.
    const groups = surface.querySelectorAll('[data-slot=aui_message-group]')
    const lastGroup = groups[groups.length - 1]
    const lastTurn = lastGroup?.querySelector('[data-slot=aui_response-group]') ?? lastGroup
    const floor = (composer ? this.rel(composer).y : vp.y + vp.h) - 18
    const bottom = lastTurn ? Math.min(floor, this.rel(lastTurn).y + this.rel(lastTurn).h + 14) : floor
    const x = this.staffX(surface)

    const staffHeld = now < this.holds.staff
    for (const n of ['staff', 'flow', 'foot', 'grab']) show(this.parts[n]!, !(!showStaff || x === null || staffHeld))
    const crown = this.parts.crown!
    const seat = landing ? this.landingSeat(surface) : null
    show(crown, !(landing ? !seat : !showStaff || x === null))
    if (seat) {
      // On the new-chat screen the crown is the mark above the principle (the dock's ::before keeps its room).
      setStyle(crown, 'left', `${seat.x + seat.w / 2}px`)
      setStyle(crown, 'top', `${seat.y}px`)
      setStyle(crown, 'width', `${seat.w}px`)
      setStyle(crown, 'height', `${seat.h}px`)
      setStyle(crown, 'marginLeft', `${-seat.w / 2}px`)
      if (crown.tabIndex !== -1) crown.tabIndex = -1
    } else if (showStaff && x !== null) {
      // The crown stands inside the chat, under the tab header, and the staff hangs from it.
      const crownTop = top + 10
      const staffTop = crownTop + 38
      const height = `${Math.max(0, bottom - staffTop)}px`
      const leftPx = `${x}px`
      const staffTopPx = `${staffTop}px`
      setStyle(this.parts.staff, 'left', leftPx)
      setStyle(this.parts.staff, 'top', staffTopPx)
      setStyle(this.parts.staff, 'height', height)
      setStyle(this.parts.grab, 'left', leftPx)
      setStyle(this.parts.grab, 'top', staffTopPx)
      setStyle(this.parts.grab, 'height', height)
      setStyle(this.parts.flow, 'left', leftPx)
      setStyle(this.parts.flow, 'top', staffTopPx)
      setVar(fx, '--pg-fall', `${Math.max(0, bottom - staffTop - 120)}px`)
      setStyle(this.parts.foot, 'left', leftPx)
      setStyle(this.parts.foot, 'top', `${bottom}px`)
      setStyle(crown, 'left', leftPx)
      setStyle(crown, 'top', `${crownTop}px`)
      setStyle(crown, 'width', '')
      setStyle(crown, 'height', '')
      setStyle(crown, 'marginLeft', '')
      if (crown.tabIndex !== 0) crown.tabIndex = 0
    }

    this.layoutPresence(surface, live, blocked, showStaff ? x : null)
  }

  private layoutPresence(surface: HTMLElement, live: boolean, blocked: boolean, staffX: number | null): void {
    const presence = this.parts.presence!
    if (!live) {
      show(presence, false)
      this.line = ''
      if (this.actText && this.actText.data !== '') this.actText.data = ''
      return
    }
    const groups = surface.querySelectorAll('[data-slot=aui_message-group]')
    const group = groups[groups.length - 1]
    const anchor = group?.querySelector('[data-slot=aui_response-group]')
    if (!group) {
      show(presence, false)
      return
    }
    show(presence, true)
    // Laid out but unseen until the Axis bead reaches it, so the bead knows where to fall.
    const visibility = performance.now() < this.holds.presence ? 'hidden' : ''
    setStyle(presence, 'visibility', visibility)
    const a = anchor ? this.rel(anchor) : (() => { const g = this.rel(group); return { x: g.x, y: g.y + g.h, w: g.w, h: 0 } })()
    setStyle(presence, 'left', `${staffX !== null ? staffX - 21 : a.x}px`)
    setStyle(presence, 'top', `${a.y + 8}px`)

    const running = [...group.querySelectorAll(RUNNING_ROW)].pop()
    const rows = group.querySelectorAll('[data-tool-row]').length
    const next = presenceLine({
      blocked,
      runningStep: running?.querySelector('[data-slot=tool-title]')?.textContent ?? null,
      // The streaming marker flags the whole running turn, so "writing" is read from reply text appearing.
      streaming: Boolean(group.querySelector('.aui-md')?.textContent?.trim()),
      doneSteps: rows - (running ? 1 : 0)
    })
    if (group.querySelector('.aui-md')?.textContent?.trim()) this.streamed = true
    if (next !== this.line) this.say(next)
    const time = blocked ? 'waiting for you' : clock(Date.now() - this.busyAt)
    if (this.clockText && this.clockText.data !== time) this.clockText.data = time
  }

  private say(text: string): void {
    this.line = text
    if (this.actText && this.actText.data !== text) this.actText.data = text
    if (this.actSpan && this.motionOn()) {
      this.anim(this.actSpan, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 320, { fill: 'none' })
    }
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
    if (!this.running || !this.motionOn() || paganOrrery.ownsSend()) return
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

  /* ───────────────────────────── the Axis ───────────────────────────── */

  /** Where the crown sits on the landing: the dock's ::before is its (empty) room. Read while the
   *  dock stands still: a FLIP in flight would carry the seat along with it. */
  private landingSeat(surface: HTMLElement): Box | null {
    const dock = surface.querySelector<HTMLElement>(DOCK)
    if (!dock) return null
    if (this.seat && dock.getAnimations?.().length) return this.seat
    const room = getComputedStyle(dock, '::before')
    if (!room.content || room.content === 'none' || room.display === 'none') return (this.seat = null)
    const d = this.rel(dock)
    const top = d.y + (parseFloat(getComputedStyle(dock).paddingTop) || 0) + (parseFloat(room.marginTop) || 0)
    const w = parseFloat(room.width) || LANDING_CROWN.w
    const h = parseFloat(room.height) || LANDING_CROWN.h
    this.seat = { x: d.x + d.w / 2 - w / 2, y: top, w, h }
    return this.seat
  }

  /** The crown's own box in the zone (its layout box, without any FLIP transform). */
  private crownBox(): Box | null {
    const crown = this.parts.crown
    if (!crown || crown.hidden) return null
    const w = parseFloat(crown.style.width) || STAFF_CROWN.w
    const h = parseFloat(crown.style.height) || STAFF_CROWN.h
    return { x: (parseFloat(crown.style.left) || 0) - w / 2, y: parseFloat(crown.style.top) || 0, w, h }
  }

  /** Move the crown from `from` to wherever it now stands (FLIP: Desktop's layout is already final),
   *  like a rook: along one axis, then the other, never on a diagonal. `upright` climbs or descends
   *  first and slides along the top after (Send); otherwise it slides along the top first and then
   *  descends (New chat). The size changes on the vertical leg. Returns the whole move's length. */
  private rookCrown(from: Box, upright: boolean, vertical: number, delay: number): number {
    const to = this.crownBox()
    if (!to) return 0
    const k = from.w / Math.max(1, to.w)
    const dx = (from.x + from.w / 2) - (to.x + to.w / 2)
    const along = rookLegs(dx)
    const first = upright ? vertical : along
    const total = vertical + along
    const start = { transformOrigin: '0 0', transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${k})`, easing: GLIDE }
    const end = { transformOrigin: '0 0', transform: 'none' }
    // The corner: Send turns at the head of the chat (full size there), New chat above the seat (still small).
    const corner = upright
      ? { transform: `translate(${from.x + from.w / 2 - to.w / 2 - to.x}px, 0px) scale(1)` }
      : { transform: `translate(${to.x + to.w / 2 - from.w / 2 - to.x}px, ${from.y - to.y}px) scale(${k})` }
    const frames: Keyframe[] = along
      ? [start, { transformOrigin: '0 0', ...corner, offset: first / total, easing: GLIDE }, end]
      : [start, end]
    this.anim(this.parts.crown, frames, total, { delay, easing: 'linear', fill: 'backwards' })
    return total
  }

  /** Slide the command bar from where it was (`from`, client) to where Desktop just put it. */
  private flipDock(surface: HTMLElement, from: DOMRect | null, ms: number, delay: number): void {
    const dock = surface.querySelector<HTMLElement>(DOCK)
    const bar = surface.querySelector<HTMLElement>(BAR)
    if (!dock || !bar || !from || !this.motionOn()) return
    const w1 = dock.getBoundingClientRect().width
    const w0 = from.width + (w1 - bar.getBoundingClientRect().width)
    // Measure the bar at the old width (no paint in between), so a re-centred dock lands exactly.
    const inline = dock.style.width
    dock.style.width = `${w0}px`
    const m = bar.getBoundingClientRect()
    dock.style.width = inline
    this.anim(dock, [
      { transform: `translate(${from.left - m.left}px, ${from.top - m.top}px)`, width: `${w0}px` },
      { transform: 'translate(0, 0)', width: `${w1}px` }
    ], ms, { delay, easing: GLIDE, fill: 'backwards' })
  }

  private play(el: Element | null | undefined, frames: Keyframe[], ms: number, opts: KeyframeAnimationOptions): void {
    try {
      this.anim(el, frames, ms, opts)
    } catch {
      // Pseudo-element animation unsupported: the theme's own CSS stands.
    }
  }

  /** The principle comes into focus under the crown. */
  private revealPrinciple(surface: HTMLElement, delay: number): void {
    this.play(surface.querySelector(DOCK), [
      { opacity: 0, letterSpacing: '0.24em', filter: 'blur(5px)' },
      { opacity: 1, letterSpacing: '0.005em', filter: 'blur(0)' }
    ], 800, { delay, easing: SETTLE, fill: 'backwards', pseudoElement: '::after' })
  }

  /** New chat: the old conversation sinks and dims, the staff draws up into the crown. The crown's
   *  journey to the landing starts when the landing appears (landing()). */
  private leaveChat(): void {
    if (!this.running || !this.motionOn()) return
    const surface = this.resolveHost()
    const viewport = surface?.querySelector<HTMLElement>(VIEWPORT)
    if (!surface || !viewport || surface.dataset.chatLanding === 'true') return
    this.mount(surface)
    if (!this.fx) return
    this.leaving = { at: performance.now(), crown: this.crownBox(), bar: surface.querySelector(BAR)?.getBoundingClientRect() ?? null }
    const old = this.cloneTranscript(surface, viewport)
    this.anim(old, [{ opacity: 1, transform: 'none', filter: 'none' }, { opacity: 0, transform: 'translateY(22px) scale(.985)', filter: 'blur(5px)' }], 620, { easing: ACCEL })
    this.later(700, () => old.remove())
    const staff = this.parts.staff!
    if (!staff.hidden) {
      const line = this.dot('axis', { left: staff.style.left, top: staff.style.top, height: staff.style.height })
      this.anim(line, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }], 520, { easing: ACCEL })
      this.later(560, () => line.remove())
    }
  }

  /** A copy of the conversation over itself, laid out as it was (the staff layout and the prompt
   *  widths key on ancestors and content a bare copy would lose). */
  private cloneTranscript(surface: HTMLElement, viewport: HTMLElement): HTMLElement {
    const v = this.rel(viewport)
    const box = document.createElement('b')
    box.className = 'old'
    Object.assign(box.style, { left: `${v.x}px`, top: `${v.y}px`, width: `${v.w}px`, height: `${v.h}px` })
    let at: HTMLElement = surface.cloneNode(false) as HTMLElement
    at.removeAttribute('id')
    at.removeAttribute('data-session-anchor')
    at.removeAttribute('data-pagan-live')
    at.style.position = 'absolute'
    at.style.inset = '0'
    box.appendChild(at)
    const chain: HTMLElement[] = []
    for (let e = viewport.parentElement; e && e !== surface; e = e.parentElement) chain.unshift(e)
    for (const e of chain) {
      const c = e.cloneNode(false) as HTMLElement
      c.removeAttribute('id')
      at.appendChild(c)
      at = c
    }
    const copy = viewport.cloneNode(true) as HTMLElement
    copy.removeAttribute('data-slot')
    copy.style.cssText = 'position:absolute;inset:0;overflow:hidden'
    at.appendChild(copy)
    box.inert = true
    box.setAttribute('aria-hidden', 'true')
    this.fx!.appendChild(box)
    copy.scrollTop = viewport.scrollTop
    const widths = [...viewport.querySelectorAll('[data-slot=aui_user-bubble-actions]')].map(e => e.getBoundingClientRect().width)
    copy.querySelectorAll<HTMLElement>('[data-slot=aui_user-bubble-actions]').forEach((e, i) => { if (widths[i]) e.style.width = `${widths[i]}px` })
    return box
  }

  /** A landing appeared (orrery.ts): the crown comes to its seat; returns when the sky may open. */
  private landing(surface: HTMLElement): number {
    if (!this.running) return 0
    const left = this.leaving && performance.now() - this.leaving.at < 900 ? this.leaving : null
    this.leaving = null
    this.seat = null
    this.origin = null
    this.frame()
    if (!this.motionOn() || this.parts.crown?.hidden) return 0
    if (left) {
      // From a chat: the crown slides along the head of the chat to the centre, then descends to its
      // seat as the composer rises to meet it.
      let along = 0
      if (left.crown) {
        along = this.rookCrown(left.crown, false, AXIS.descend, AXIS.travelDelay) - AXIS.descend
      } else {
        this.anim(this.parts.crown, [{ opacity: 0, transform: 'translateY(-14px) scale(.92)' }, { opacity: 1, transform: 'none' }], 700, { delay: AXIS.travelDelay, easing: SETTLE, fill: 'backwards' })
      }
      const arrive = AXIS.travelDelay + along + AXIS.descend
      this.flipDock(surface, left.bar, AXIS.descend, AXIS.travelDelay + along)
      this.revealPrinciple(surface, arrive - 100)
      this.later(arrive, () => this.pingJewel())
      return arrive
    }
    // Cold (first open, the sidebar, a new tab): the crown settles into place and the sky follows.
    this.anim(this.parts.crown, [{ opacity: 0, transform: 'translateY(-14px) scale(.92)' }, { opacity: 1, transform: 'none' }], 900, { easing: SETTLE, fill: 'backwards' })
    this.revealPrinciple(surface, 200)
    return AXIS.coldSkyAt
  }

  private pingJewel(): void {
    const c = this.crownBox()
    if (c) this.radiate(c.x + c.w / 2, c.y + c.h * JEWEL_Y)
  }

  /** Enter on the landing: your words lift out of the composer (Desktop has just emptied it). */
  private lift(input: HTMLElement, text: string): void {
    const surface = input.closest<HTMLElement>(SURFACE)
    if (!this.running || !this.motionOn() || !surface) return
    this.mount(surface)
    if (!this.fx) return
    const r = this.rel(input)
    const cs = getComputedStyle(input)
    const ghost = this.dot('ghost', { left: `${r.x}px`, top: `${r.y + (parseFloat(cs.paddingTop) || 0)}px`, width: `${r.w}px`, font: cs.font, lineHeight: cs.lineHeight })
    ghost.textContent = text
    this.anim(ghost, [{ opacity: 1, transform: 'none', filter: 'none' }, { opacity: 0, transform: 'translateY(-34px)', filter: 'blur(5px)' }], 560, { easing: ACCEL })
    this.later(600, () => ghost.remove())
    // Desktop's placeholder returns the moment the composer clears; it waits for the words to go.
    this.play(surface.querySelector('[data-slot=portal-composer-placeholder]'), [{ opacity: 0 }, { opacity: 1 }], 400, { delay: 650, fill: 'backwards' })
  }

  /** The landing gave way to the conversation after a send (orrery.ts). The crown rises to the head
   *  of the chat as the composer sinks, the line between them becomes the staff, and a bead falls
   *  from the crown into the ouroboros. */
  private sendFromLanding(surface: HTMLElement, bar: DOMRect | null): void {
    if (!this.running || !this.motionOn()) return
    this.mount(surface)
    if (!this.fx) return
    const seat = this.seat
    const dockBox = seat ? { x: seat.x + seat.w / 2, y: seat.y + seat.h } : null
    const now = performance.now()
    // Held until the crown has climbed and slid into place (re-set below once the move is known).
    this.holds = { staff: now + 60_000, presence: now + 60_000 }
    this.origin = null
    this.frame()

    // The principle steps aside (Desktop drops it with the landing).
    if (seat && dockBox && this.principle) {
      const width = Math.min(620, Math.max(seat.w, (bar?.width ?? 600) + 10))
      const p = this.dot('prin', { left: `${dockBox.x - width / 2}px`, top: `${dockBox.y + 12}px`, width: `${width}px` })
      p.textContent = this.principle
      this.anim(p, [{ opacity: 1, filter: 'none' }, { opacity: 0, transform: 'translateY(-10px)', filter: 'blur(4px)' }], 360, { easing: ACCEL })
      this.later(400, () => p.remove())
    }
    // The composer sinks while the crown climbs; the conversation shows as the crown reaches the top.
    this.flipDock(surface, bar, AXIS.climb, AXIS.riseAt)
    this.play(surface.querySelector('[data-slot=aui_thread-content]'), [{ opacity: 0 }, { opacity: 1 }], 450, { delay: AXIS.riseAt + AXIS.climb - 150, easing: 'ease-out', fill: 'backwards' })

    const crown = this.crownBox()
    if (!seat || !crown) {
      this.holds = { staff: 0, presence: 0 }
      return
    }
    // Straight up, then along the head of the chat to the staff's place; then the staff fires.
    const arrive = AXIS.riseAt + this.rookCrown(seat, true, AXIS.climb, AXIS.riseAt)
    // The staff stays held until the callback below lets it go, in the same task that starts its fire
    // animation (a frame between the two would flash it at full length).
    this.holds = { staff: now + 60_000, presence: now + 60_000 }
    this.later(arrive + 30, () => {
      this.holds.staff = 0
      this.holds.presence = performance.now() + AXIS.fire + AXIS.beadMs + 200
      this.frame()
      this.pingJewel()
      const staff = this.parts.staff!
      if (staff.hidden) {
        this.holds.presence = 0
        return
      }
      this.anim(staff, [{ transformOrigin: 'top', transform: 'scaleY(0)' }, { transformOrigin: 'top', transform: 'scaleY(1)' }], AXIS.fire, { easing: SETTLE, fill: 'backwards' })
      this.anim(this.parts.foot, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'none' }], 300, { delay: AXIS.fire - 60, easing: SETTLE, fill: 'backwards' })
      this.later(AXIS.fire, () => this.dropToPresence(AXIS.beadMs))
    })
  }

  /** The drop falls from the crown into the ouroboros as he wakes. */
  private dropToPresence(ms = 700): void {
    const ouro = this.parts.ouro
    this.frame()
    if (!this.fx || !ouro || this.parts.presence!.hidden || this.parts.crown!.hidden) return
    const r = this.rel(ouro)
    const c = this.crownBox()!
    const x0 = c.x + c.w / 2
    const top = c.y + c.h * JEWEL_Y
    const x = r.x + r.w / 2
    const fall = r.y + r.h / 2 - top
    if (fall <= 0) return
    const bead = this.dot('bead', { left: `${x0}px`, top: `${top}px` })
    this.anim(bead, [{ transform: 'none', opacity: 0 }, { opacity: 1, offset: 0.1 }, { transform: `translate(${x - x0}px, ${fall}px)`, opacity: 1 }], ms, { easing: 'cubic-bezier(.6,0,.4,1)' })
    this.later(ms, () => {
      bead.remove()
      this.holds.presence = 0
      this.frame()
      this.anim(ouro, [{ transform: 'scale(.3)', filter: 'brightness(3) blur(2px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 700, { easing: SETTLE, fill: 'backwards' })
      this.anim(this.parts.presence!.lastElementChild, [{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], 600, { delay: 200, fill: 'backwards' })
      this.radiate(x, r.y + r.h / 2)
    })
  }

  /** He's done: a copy of the ouroboros stays put while Desktop swaps in the reply, and the room his
   *  presence held at the head of the reply closes smoothly instead of snapping shut. */
  private keepPresence(): void {
    const presence = this.parts.presence
    this.presenceGhost?.remove()
    this.presenceGhost = null
    if (!this.fx || !presence || presence.hidden || presence.style.visibility === 'hidden' || !this.motionOn()) return
    const ghost = presence.cloneNode(true) as HTMLElement
    ghost.classList.add('ghosted')
    this.fx.appendChild(ghost)
    this.presenceGhost = ghost
    this.later(1400, () => ghost.remove())
    const groups = this.hostEl?.querySelectorAll('[data-slot=aui_message-group]')
    const group = groups?.[groups.length - 1]?.querySelector<HTMLElement>('[data-slot=aui_response-group]') ?? null
    if (group) this.anim(group, [{ paddingTop: getComputedStyle(group).paddingTop }, {}], 520, { easing: GLIDE, fill: 'none' })
  }

  /** The reply lands: the ouroboros closes into Hermes's lozenge on the staff as a bead runs down to
   *  it, and (unless you watched it stream in) his paragraphs rise in turn. False when the reply
   *  isn't on screen yet. */
  private landReply(): boolean {
    const ghost = this.presenceGhost
    if (!this.running || !this.motionOn() || this.busy) {
      ghost?.remove()
      this.presenceGhost = null
      return true
    }
    const surface = this.hostEl ?? this.resolveHost()
    const groups = surface?.querySelectorAll('[data-slot=aui_message-group]')
    const group = groups?.[groups.length - 1]?.querySelector<HTMLElement>('[data-slot=aui_response-group]')
    const md = group?.querySelector('.aui-md')
    if (!surface || !group || !this.fx || !md?.textContent?.trim()) return false
    this.presenceGhost = null
    // The surface still carries the live attribute until the next frame; measure without its room.
    surface.removeAttribute('data-pagan-live')
    const x = surface.hasAttribute('data-pagan-staff') ? this.staffX(surface) : null
    let start = 0
    if (ghost && x !== null) {
      const g = this.rel(group)
      const ouro = ghost.querySelector('.ouro')
      const o = ouro ? this.rel(ouro) : this.rel(ghost)
      // The lozenge sits at the group's top, which the closing room doesn't move.
      const lz = { x, y: g.y + 7 }
      this.anim(ghost, [
        { transformOrigin: '21px 21px', transform: 'none', opacity: 1 },
        { transformOrigin: '21px 21px', transform: `translate(${lz.x - (o.x + o.w / 2)}px, ${lz.y - (o.y + o.h / 2)}px) scale(.2)`, opacity: 0 }
      ], 520, { easing: GLIDE })
      this.later(520, () => {
        ghost.remove()
        this.radiate(lz.x, lz.y)
      })
      const c = this.crownBox()
      if (c) {
        const top = c.y + c.h * JEWEL_Y
        const bead = this.dot('bead', { left: `${x}px`, top: `${top}px` })
        this.anim(bead, [{ transform: 'none', opacity: 0 }, { opacity: 1, offset: 0.1 }, { transform: `translateY(${lz.y - top}px)`, opacity: 1 }], 520, { easing: GLIDE })
        this.later(540, () => bead.remove())
      }
      this.play(group, [{ opacity: 0 }, { opacity: 1 }], 400, { delay: 450, fill: 'backwards', pseudoElement: '::after' })
      this.play(group, [{ opacity: 0 }, { opacity: 1 }], 600, { delay: 300, fill: 'backwards', pseudoElement: '::before' })
      start = 560
    } else {
      ghost?.remove()
    }
    if (!this.streamed) {
      ;[...md.children].slice(0, 8).forEach((child, i) =>
        this.anim(child, [{ opacity: 0, transform: 'translateY(10px)', filter: 'blur(3px)' }, { opacity: 1, transform: 'none', filter: 'none' }], 650, { delay: start + i * 130, easing: SETTLE, fill: 'backwards' })
      )
    }
    this.streamed = false
    return true
  }

  /* ───────────────────────────── long prompts fold ───────────────────────────── */

  private foldPrompts(surface: HTMLElement): void {
    for (const text of surface.querySelectorAll<HTMLElement>(PROMPT_TEXT)) {
      if (!this.folds.has(text)) {
        this.folds.set(text, false)
        if (this.foldWatch) this.foldWatch.observe(text)
        else this.measureFold(text)
      }
      this.stampFold(text)
    }
  }

  private measureFold(text: HTMLElement): void {
    if (!text.isConnected) {
      this.foldWatch?.unobserve(text)
      return
    }
    const cs = getComputedStyle(text)
    const line = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.5
    this.folds.set(text, promptFolds(text.scrollHeight, line))
    this.stampFold(text)
  }

  private stampFold(text: HTMLElement): void {
    const root = text.closest<HTMLElement>(PROMPT_ROOT)
    if (!root) return
    const id = root.dataset.messageId ?? ''
    const want = this.folds.get(text) ? (id && this.openPrompts.has(id) ? 'open' : 'closed') : null
    if (want === null) {
      if (root.hasAttribute('data-pagan-fold')) root.removeAttribute('data-pagan-fold')
    } else if (root.dataset.paganFold !== want) {
      root.dataset.paganFold = want
    }
  }

  /** A click on a folded prompt's SHOW ALL / SHOW LESS line (the text's wrapper's ::after, so the
   *  hit lands on the wrapper itself, below the text). */
  private foldHit(event: Event): HTMLElement | null {
    if (!(event instanceof MouseEvent) || !(event.target instanceof HTMLElement)) return null
    const root = event.target.closest<HTMLElement>(`${PROMPT_ROOT}[data-pagan-fold]`)
    const text = root ? [...event.target.children].find(c => c.matches('[data-slot=aui_user-message-text]')) : null
    if (!root || !text) return null
    return event.clientY >= text.getBoundingClientRect().bottom ? root : null
  }

  private toggleFold(root: HTMLElement): void {
    const id = root.dataset.messageId ?? ''
    const open = root.dataset.paganFold !== 'open'
    if (id) {
      if (open) this.openPrompts.add(id)
      else this.openPrompts.delete(id)
    }
    root.dataset.paganFold = open ? 'open' : 'closed'
    this.kick()
  }
}

export const paganOverlay = new PaganOverlay()
