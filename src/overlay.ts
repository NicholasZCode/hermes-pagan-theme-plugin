import { host, type PluginContext } from '@hermes/plugin-sdk'
import { nextPrinciple, PRINCIPLE_VAR, principleCssValue } from './greeting'
import { isPaganThemeName, MUTED_LIGHT, toneOfColor } from './logic'
import { getPrefs, subscribePrefs } from './prefs'

/*
 * Lean root-attribute & New Chat principle manager for Pagan.
 *
 * Watches only `document.documentElement` (no `document.body` MutationObserver, no animation loops,
 * no scroll/resize/interval handlers). Stamps `data-pagan-tone`, `data-pagan-mode`,
 * `data-pagan-motion`, and `--pg-principle` on `<html>`, and rotates the Hermetic principle on
 * explicit New Chat transitions.
 */

const EXPLICIT_NEW_CHAT_ARIA_RE = /^new (chat|session)( tab)?$/i

/** True when a clicked element is an explicit "new chat / new chat tab" control. */
export function isExplicitNewChatTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false
  if (target.closest('.portal-new-session-main, .new-session-option, .portal-session-tab button')) return true
  const button = target.closest('button, [role="menuitem"], [role="option"]')
  const label = (button?.getAttribute('aria-label') || '').trim()
  return EXPLICIT_NEW_CHAT_ARIA_RE.test(label)
}

class PaganOverlay {
  private ctx: PluginContext | null = null
  private cleanups: Array<() => void> = []
  private running = false
  private principle: string | null = null
  private storedId: string | null = null

  attach(ctx: PluginContext): void {
    this.ctx = ctx
  }

  /** Follow the painted theme: run while Pagan is on screen, tear everything down otherwise. */
  start(): () => void {
    if (typeof document === 'undefined' || !this.ctx) return () => {}
    const root = document.documentElement
    const sync = () => (this.isActive() ? this.activate() : this.deactivate())
    const observer = new MutationObserver(() => {
      sync()
      this.paintRoot()
    })
    observer.observe(root, { attributes: true, attributeFilter: ['data-hermes-theme', 'data-shell', 'style'] })
    const offPrefs = subscribePrefs(() => {
      this.paintRoot()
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

  private activate(): void {
    if (this.running || !this.ctx) return
    this.running = true
    const ctx = this.ctx
    this.storedId = host?.state?.focusedStoredSessionId?.get?.() ?? null
    if (!this.principle) this.principle = nextPrinciple()
    this.paintRoot()

    this.cleanups.push(
      ctx.addEventListener(window, 'click', (event: Event) => {
        if (isExplicitNewChatTarget(event.target)) this.rotatePrinciple()
      }, true)
    )
    this.cleanups.push(
      ctx.addEventListener(window, 'keydown', (event: Event) => {
        if (!(event instanceof KeyboardEvent)) return
        if (event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return
        const key = event.key.toLowerCase()
        if (key === 'n' || key === 't') this.rotatePrinciple()
      }, true)
    )
    this.cleanups.push(ctx.addEventListener(window, 'hermes:new-session-shortcut', () => this.rotatePrinciple()))

    if (host?.state?.focusedStoredSessionId?.subscribe) {
      this.cleanups.push(
        host.state.focusedStoredSessionId.subscribe(value => {
          const next = value ?? null
          if (this.storedId !== null && next === null) this.rotatePrinciple()
          this.storedId = next
        })
      )
    }
  }

  private deactivate(): void {
    if (!this.running) return
    this.running = false
    for (const fn of this.cleanups.splice(0)) fn()
    const root = document.documentElement
    root.removeAttribute('data-pagan-tone')
    root.removeAttribute('data-pagan-mode')
    root.removeAttribute('data-pagan-motion')
    root.style.removeProperty(PRINCIPLE_VAR)
  }

  private motionOn(): boolean {
    if (!getPrefs().motion) return false
    return !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  }

  /** Stamp root attributes & `--pg-principle` (guarded against unchanged writes). */
  private paintRoot(): void {
    if (!this.running) return
    const root = document.documentElement
    const tone = toneOfColor(root.style.getPropertyValue('--theme-primary') || getComputedStyle(root).getPropertyValue('--theme-primary'))
    if (root.dataset.paganTone !== tone) root.dataset.paganTone = tone
    const mode = root.style.getPropertyValue('--dt-muted').trim().toLowerCase() === MUTED_LIGHT ? 'light' : 'dark'
    if (root.dataset.paganMode !== mode) root.dataset.paganMode = mode
    const motion = this.motionOn() ? 'on' : 'off'
    if (root.dataset.paganMotion !== motion) root.dataset.paganMotion = motion
    const principle = this.principle ? principleCssValue(this.principle) : ''
    if (principle && root.style.getPropertyValue(PRINCIPLE_VAR) !== principle) {
      root.style.setProperty(PRINCIPLE_VAR, principle)
    }
  }

  /** Rotate to a fresh Hermetic principle (never the one just shown). */
  private rotatePrinciple(): void {
    if (!this.running) return
    this.principle = nextPrinciple(this.principle)
    this.paintRoot()
  }
}

export const paganOverlay = new PaganOverlay()
