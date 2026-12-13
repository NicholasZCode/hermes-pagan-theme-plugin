/**
 * Pagan's new-chat greeting: under the ☿, one of the seven Hermetic principles, a fresh one for every
 * new chat (as Space does it, `hermes-space-theme-plugin/src/greeting.ts`).
 *
 * Desktop only prints its own landing greeting for newcomers, so the theme paints the principle on
 * every landing: `[data-chat-landing='true'] [data-slot='composer-dock']::after`, fed by the
 * `--pg-principle` custom property the overlay sets on <html>. It is paint, not text: not selectable,
 * not read aloud.
 */

/** The seven Hermetic principles (Mercury ChatView.dc.html). */
export const HERMETIC = [
  'Everything is mind; the Universe is mental.',
  'As above, so below; as below, so above.',
  'Nothing rests; everything moves; everything vibrates.',
  'Everything is dual; everything has poles.',
  'Everything flows, out and in; everything has its tides.',
  'Every cause has its effect; every effect has its cause.',
  'Gender is in everything.'
] as const

export const PRINCIPLE_VAR = '--pg-principle'

/** A random principle other than `current`, so each new chat shows a fresh one. */
export function nextPrinciple(current?: string | null, random: () => number = Math.random): string {
  const pool = HERMETIC.filter(text => text !== current)
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!
}

/** A principle as a CSS string value usable in `content: var(--pg-principle)`. */
export function principleCssValue(text: string): string {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`
}
