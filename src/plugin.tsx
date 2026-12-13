import {
  APPEARANCE_AREAS,
  type HermesPlugin,
  PALETTE_AREA,
  type PaletteContribution,
  type PluginContext,
  requestTheme,
  THEMES_AREA
} from '@hermes/plugin-sdk'
import { bindDaylightStorage, detectPlace, effectiveTone, subscribeDaylight } from './daylight'
import { PLUGIN_ID, PLUGIN_LABEL, THEME_NAME } from './logic'
import { paganOrrery } from './orrery'
import { paganOverlay } from './overlay'
import { bindPrefsStorage, getPrefs, subscribePrefs, TONE_CHOICES, updatePrefs } from './prefs'
import { buildPaganTheme } from './theme'
import { PaganAppearanceCard, PaganSettingsPage } from './ui'

export {
  accentsFor,
  BODIES,
  rgbOf,
  sendPhases,
  syzygyAngle,
  chooseHost,
  clampStaff,
  clock,
  isPaganThemeName,
  presenceLine,
  staffShown,
  toneOfColor
} from './logic'
export { isExplicitNewChatTarget } from './overlay'
export { parseGeoResponse } from './daylight'
export { migrateLegacyPrefs, sanitizePrefs } from './prefs'
export { estimateFromZone, nextSunChange, parseLatLon, sunDay, toneBySun } from './sun'
export { buildPaganTheme, PAGAN_CUSTOM_CSS } from './theme'

function paletteCommands(): Array<{ id: string; area: string; data: PaletteContribution }> {
  const apply = () => requestTheme(THEME_NAME)
  const commands: PaletteContribution[] = [
    { id: 'pagan.apply', label: 'Pagan: Apply theme', keywords: ['pagan', 'theme', 'gold', 'black', 'mercury'], run: apply },
    {
      id: 'pagan.toggle-chats',
      label: 'Pagan: Fold or unfold the Chats section',
      keywords: ['pagan', 'chats', 'sidebar', 'collapse', 'expand', 'fold'],
      run: () => updatePrefs({ chatsFolded: !getPrefs().chatsFolded })
    },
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
      label: 'Pagan: Switch accent (Sun, Gold, Silver)',
      keywords: ['pagan', 'accent', 'gold', 'silver', 'quicksilver', 'sun', 'sunrise', 'sunset', 'day', 'night', 'lock'],
      run: () => {
        const order = TONE_CHOICES.map(([id]) => id)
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
    bindDaylightStorage(ctx.storage)

    // The theme is rebuilt when the painted accent changes (a locked choice, or Sun crossing sunrise
    // or sunset); Desktop repaints a registered theme in place.
    let registeredTone = ''
    let disposeTheme: (() => void) | null = null
    const syncTheme = () => {
      const tone = effectiveTone()
      if (disposeTheme && tone === registeredTone) return
      disposeTheme?.()
      registeredTone = tone
      disposeTheme = ctx.register({ id: THEME_NAME, area: THEMES_AREA, data: buildPaganTheme(tone) })
      if (typeof document !== 'undefined' && document.documentElement.dataset.hermesTheme === THEME_NAME) {
        ctx.setTimeout(() => requestTheme(THEME_NAME), 24)
      }
    }
    // Sun needs a place: found once from the IP address and cached, unless you set one yourself.
    const locate = () => {
      const prefs = getPrefs()
      if (prefs.tone === 'sun' && !prefs.place) void detectPlace()
    }
    syncTheme()
    locate()
    const offPrefs = subscribePrefs(() => {
      locate()
      syncTheme()
    })
    const offDaylight = subscribeDaylight(syncTheme)
    // Sunrise and sunset are checked every minute (and on return from sleep, the next tick catches up).
    ctx.setInterval(() => {
      locate()
      syncTheme()
    }, 60_000)
    ctx.onDispose(() => {
      offPrefs()
      offDaylight()
      disposeTheme?.()
      disposeTheme = null
    })

    paganOverlay.attach(ctx)
    ctx.onDispose(paganOverlay.start())
    paganOrrery.attach(ctx)
    ctx.onDispose(paganOrrery.start())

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
