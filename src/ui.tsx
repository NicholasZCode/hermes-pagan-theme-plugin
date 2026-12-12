import { Badge, Button, haptic, Switch, useTheme } from '@hermes/plugin-sdk'
import { type ReactNode, useSyncExternalStore } from 'react'
import { isPaganThemeName, THEME_NAME } from './logic'
import { DEFAULT_PREFS, getPrefs, type PaganPrefs, resetPrefs, subscribePrefs, TONE_CHOICES, updatePrefs } from './prefs'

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

function Toggle({ k, label, hint }: { k: 'staff' | 'presence' | 'motion'; label: string; hint: string }) {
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

export function PaganControls() {
  const prefs = usePaganPrefs()
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Row hint="Auto follows Mercury: gold in Light mode, silver in Dark. Both sit on true black." label="Accent">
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
      <Toggle
        hint="Your turns left of a line, his right. Drag it to move; click the crown to re-centre. Steps aside in panes under 900px."
        k="staff"
        label="The staff"
      />
      <Toggle hint="The ouroboros, a running clock and what he is doing, while he works." k="presence" label="Presence" />
      <Toggle
        hint="Send’s light, the seam on New chat, the reply’s landing. Off also follows your system’s reduced motion."
        k="motion"
        label="Quicksilver motion"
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
