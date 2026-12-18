import { Badge, Button, haptic, Switch, useTheme } from '@hermes/plugin-sdk'
import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import { currentPlace, detectPlace, effectiveTone, isDetecting, subscribeDaylight } from './daylight'
import { isPaganThemeName, THEME_NAME } from './logic'
import { DEFAULT_PREFS, getPrefs, type PaganPrefs, resetPrefs, subscribePrefs, TONE_CHOICES, updatePrefs } from './prefs'
import { nextSunChange, parseLatLon, sunDay } from './sun'

export function usePaganPrefs(): PaganPrefs {
  return useSyncExternalStore(subscribePrefs, getPrefs, getPrefs)
}

function useActive(): { active: boolean; apply: () => void } {
  const { theme, themeName, setTheme } = useTheme()
  return {
    active: isPaganThemeName(theme?.name) || isPaganThemeName(themeName),
    apply: () => setTheme(THEME_NAME)
  }
}

const text = {
  primary: { color: 'var(--ui-text-primary)' },
  secondary: { fontSize: '0.75rem', color: 'var(--ui-text-tertiary)', lineHeight: 1.45 }
} as const

function Row({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ ...text.primary, fontSize: '0.8125rem' }}>{label}</span>
        <span style={text.secondary}>{hint}</span>
      </div>
      {children}
    </div>
  )
}

function Toggle({ k, label, hint }: { k: 'motion' | 'split' | 'agentBadge'; label: string; hint: string }) {
  const prefs = usePaganPrefs()
  return (
    <Row hint={hint} label={label}>
      <Switch
        aria-label={label}
        checked={prefs[k]}
        onCheckedChange={checked => {
          haptic?.('tap')
          updatePrefs({ [k]: checked })
        }}
      />
    </Row>
  )
}

const fmtTime = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const fmtPlace = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`

/** Re-renders on daylight changes and once a minute, so the times and tone shown stay current. */
function useDaylightTick(): number {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const bump = () => setTick(t => t + 1)
    const off = subscribeDaylight(bump)
    const timer = window.setInterval(bump, 60_000)
    return () => {
      off()
      window.clearInterval(timer)
    }
  }, [])
  return tick
}

/** Today's sun, where it is reckoned from, and a place of your own. */
function SunControls() {
  useDaylightTick()
  const prefs = usePaganPrefs()
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const now = new Date()
  const place = currentPlace(now)
  const tone = effectiveTone(now)
  const next = nextSunChange(now, place)
  const day = sunDay(now, place)
  const today = day.polar
    ? day.polar === 'day' ? 'The sun stays up today.' : 'The sun stays down today.'
    : `Sunrise ${fmtTime(day.sunrise!)} · sunset ${fmtTime(day.sunset!)}.`
  const where =
    place.source === 'manual'
      ? `Your place, ${fmtPlace(place.lat, place.lon)}.`
      : place.source === 'detected'
        ? `Near ${place.label || fmtPlace(place.lat, place.lon)}, found from your IP address.`
        : `Estimated from your time zone${place.label ? ` (${place.label})` : ''}${isDetecting() ? '; locating…' : ''}.`
  const save = () => {
    const parsed = parseLatLon(draft)
    if (!parsed) {
      setError('Enter latitude, longitude, e.g. 41.02, -84.05')
      return
    }
    haptic?.('tap')
    setError('')
    setDraft('')
    updatePrefs({ place: parsed })
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 12, borderLeft: '1px solid var(--ui-border, rgba(127,127,127,.3))' }}>
      <span style={{ ...text.primary, fontSize: '0.8125rem' }}>
        Now {tone}
        {next ? `, ${next.to} at ${next.to === 'gold' ? 'sunrise' : 'sunset'} ${fmtTime(next.at)}` : ''}.
      </span>
      <span style={text.secondary}>
        {today} {where}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <input
          aria-label="Latitude, longitude"
          onChange={e => setDraft(e.currentTarget.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') save()
          }}
          placeholder={prefs.place ? fmtPlace(prefs.place.lat, prefs.place.lon) : 'Latitude, longitude'}
          style={{
            flex: '1 1 160px', minWidth: 0, padding: '5px 8px', borderRadius: 4, font: 'inherit', fontSize: '0.8125rem',
            color: 'var(--ui-text-primary)', background: 'transparent', border: '1px solid var(--ui-border, rgba(127,127,127,.35))'
          }}
          value={draft}
        />
        <Button disabled={!draft.trim()} onClick={save} size="sm" variant="secondary">
          Set place
        </Button>
        {prefs.place ? (
          <Button
            onClick={() => {
              haptic?.('tap')
              updatePrefs({ place: null })
            }}
            size="sm"
            variant="ghost"
          >
            Find automatically
          </Button>
        ) : (
          <Button
            disabled={isDetecting()}
            onClick={() => {
              haptic?.('tap')
              void detectPlace(true)
            }}
            size="sm"
            variant="ghost"
          >
            Locate again
          </Button>
        )}
      </div>
      {error ? <span style={{ ...text.secondary, color: 'var(--ui-text-danger, #e08b72)' }}>{error}</span> : null}
    </div>
  )
}

export function PaganControls() {
  const prefs = usePaganPrefs()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Row
        hint="Sun paints gold from sunrise to sunset and silver (Quicksilver’s starlight) through the night. Gold or Silver locks it."
        label="Accent"
      >
        <div style={{ display: 'flex', gap: 6 }}>
          {TONE_CHOICES.map(([id, label]) => (
            <Button
              key={id}
              onClick={() => {
                haptic?.('tap')
                updatePrefs({ tone: id })
              }}
              size="sm"
              variant={prefs.tone === id ? 'default' : 'secondary'}
            >
              {label}
            </Button>
          ))}
        </div>
      </Row>
      {prefs.tone === 'sun' ? <SunControls /> : null}
      <Toggle
        hint="Your prompts left of the Spine of Light, Hermes’s replies right. Off snaps the spine to the left and runs the chat as one stream. You can also drag the spine far left to snap it, and back right to split again."
        k="split"
        label="Side-by-side conversation"
      />
      <Toggle
        hint="Desktop’s badge at the top-left of the chat naming the agent you’re talking to. Off keeps the head of the chat to the crown alone."
        k="agentBadge"
        label="Show agent badge"
      />
      <Toggle
        hint="Gentle New Chat Astrolabe fade-in and Send fade-out transitions. Off also follows your system’s reduced motion."
        k="motion"
        label="Motion"
      />
    </div>
  )
}

/** Settings → Plugins → Pagan. */
export function PaganSettingsPage() {
  const { active, apply } = useActive()
  const prefs = usePaganPrefs()
  const changed = JSON.stringify(prefs) !== JSON.stringify(DEFAULT_PREFS)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 560, padding: '8px 4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ ...text.primary, fontWeight: 600, fontSize: '1rem' }}>Pagan</span>
          <Badge variant={active ? 'default' : 'secondary'}>{active ? 'Active' : 'Inactive'}</Badge>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {changed ? (
            <Button onClick={() => resetPrefs()} size="sm" variant="ghost">
              Reset
            </Button>
          ) : null}
          {!active ? (
            <Button
              onClick={() => {
                haptic?.('tap')
                apply()
              }}
              size="sm"
            >
              Apply theme
            </Button>
          ) : null}
        </div>
      </div>
      <PaganControls />
    </div>
  )
}

/** Settings → Appearance: a compact card beside the theme grid. */
export function PaganAppearanceCard() {
  const { active, apply } = useActive()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '12px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ ...text.primary, fontWeight: 600, fontSize: '0.875rem' }}>Pagan</span>
        {!active ? (
          <Button
            onClick={() => {
              haptic?.('tap')
              apply()
            }}
            size="sm"
            variant="secondary"
          >
            Apply
          </Button>
        ) : null}
      </div>
      {active ? <PaganControls /> : null}
    </div>
  )
}
