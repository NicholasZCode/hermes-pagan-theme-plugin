import {
  APPEARANCE_AREAS,
  type HermesPlugin,
  PALETTE_AREA,
  type PaletteContribution,
  type PluginContext,
  requestTheme,
  THEMES_AREA
} from '@hermes/plugin-sdk'
import { PLUGIN_ID, PLUGIN_LABEL, THEME_NAME } from './logic'
import { paganOverlay } from './overlay'
import { bindPrefsStorage, getPrefs, subscribePrefs, updatePrefs } from './prefs'
import { buildPaganTheme } from './theme'
import { PaganAppearanceCard, PaganSettingsPage } from './ui'

export {
  accentsFor,
  chooseHost,
  clampStaff,
  clock,
  isPaganThemeName,
  presenceLine,
  staffShown,
  toneOfColor
} from './logic'
export { isExplicitNewChatTarget } from './overlay'
export { sanitizePrefs } from './prefs'
export { buildPaganTheme, PAGAN_CUSTOM_CSS } from './theme'

function paletteCommands(): Array<{ id: string; area: string; data: PaletteContribution }> {
  const apply = () => requestTheme(THEME_NAME)
  const commands: PaletteContribution[] = [
    { id: 'pagan.apply', label: 'Pagan: Apply theme', keywords: ['pagan', 'theme', 'gold', 'black', 'mercury'], run: apply },
    {
      id: 'pagan.toggle-staff',
      label: 'Pagan: Toggle the staff',
      keywords: ['pagan', 'staff', 'columns', 'layout'],
      run: () => updatePrefs({ staff: !getPrefs().staff })
    },
    {
      id: 'pagan.recentre-staff',
      label: 'Pagan: Re-centre the staff',
      keywords: ['pagan', 'staff', 'centre', 'center', 'reset'],
      run: () => updatePrefs({ staffPos: 0.5, staff: true })
    },
    {
      id: 'pagan.cycle-accent',
      label: 'Pagan: Cycle accent (Auto, Gold, Silver)',
      keywords: ['pagan', 'accent', 'gold', 'silver', 'quicksilver'],
      run: () => {
        const order = ['auto', 'gold', 'silver'] as const
        updatePrefs({ tone: order[(order.indexOf(getPrefs().tone) + 1) % order.length]! })
      }
    }
  ]
  return commands.map(data => ({ id: data.id, area: PALETTE_AREA, data }))
}

const plugin: HermesPlugin = {
  id: PLUGIN_ID,
  name: PLUGIN_LABEL,
  description:
    'Mercury’s Pagan skin for Hermes Desktop: true black with antique gold or quicksilver, Garamond and Cinzel, the staff, the ouroboros presence, and Quicksilver motion.',
  register(ctx: PluginContext) {
    bindPrefsStorage(ctx.storage)

    // The theme is rebuilt when the accent choice changes; Desktop repaints a registered theme in place.
    let registeredTone = ''
    let disposeTheme: (() => void) | null = null
    const syncTheme = () => {
      const tone = getPrefs().tone
      if (disposeTheme && tone === registeredTone) return
      disposeTheme?.()
      registeredTone = tone
      disposeTheme = ctx.register({ id: THEME_NAME, area: THEMES_AREA, data: buildPaganTheme(tone) })
      if (typeof document !== 'undefined' && document.documentElement.dataset.hermesTheme === THEME_NAME) {
        ctx.setTimeout(() => requestTheme(THEME_NAME), 24)
      }
    }
    syncTheme()
    const offPrefs = subscribePrefs(syncTheme)
    ctx.onDispose(() => {
      offPrefs()
      disposeTheme?.()
      disposeTheme = null
    })

    paganOverlay.attach(ctx)
    ctx.onDispose(paganOverlay.start())

    if (APPEARANCE_AREAS?.extra) {
      ctx.register({ id: 'appearance-card', area: APPEARANCE_AREAS.extra, render: () => <PaganAppearanceCard /> })
    }
    if (typeof ctx.registerSettingsPage === 'function') {
      ctx.registerSettingsPage({ id: 'settings', title: PLUGIN_LABEL, icon: 'sparkle', render: () => <PaganSettingsPage /> })
    }
    ctx.registerMany(paletteCommands())
  }
}

export default plugin
