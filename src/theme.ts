import type {
  DesktopTerminalPalette,
  DesktopTheme,
  DesktopThemeColors,
  DesktopThemeTypography
} from '@hermes/plugin-sdk'
import { accentsFor, PLUGIN_LABEL, THEME_NAME, type ToneChoice } from './logic'

/*
 * Mercury Pagan v3 + Quicksilver (MERCURY/shell/theme/pagan.css) for Hermes Desktop.
 *
 * Tier I  — the DesktopTheme itself: colours, type, and token-level customCSS (`--portal-*`).
 * Tier II — customCSS on Desktop's own markup hooks (`data-slot`, `data-role`, portal classes).
 *           These are Desktop internals, not SDK API: when Desktop renames one, that piece quietly
 *           falls back to stock.
 * Tier III — attributes the plugin's overlay code sets (`data-pagan-*`), which turn on the staff layout
 *           and the presence's room. See overlay.ts.
 *
 * Every rule is gated on the Pagan theme being painted, so switching theme removes all of it.
 */

const SERIF = "'Cormorant Garamond', 'Cormorant', Georgia, serif"
const BOOK = "'EB Garamond', 'Cormorant Garamond', Georgia, serif"
const CAPS = "'Cinzel', 'Cormorant Garamond', Georgia, serif"
const SANS = "'Inter', 'Mona Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
const MONO = "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace"

export const PAGAN_TYPOGRAPHY: DesktopThemeTypography = {
  fontSans: SANS,
  fontMono: MONO,
  fontUrl:
    'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Inter:wght@300;400;500;600&display=swap'
}

/** Ink on an accent fill: near-black for both gold and silver. */
const ON_ACCENT = '#0a0906'

export function buildColors(accent: string): DesktopThemeColors {
  return {
    background: '#000000',
    foreground: '#ece9e2',
    card: '#070708',
    cardForeground: '#ece9e2',
    muted: '#0e0e11',
    mutedForeground: '#a39f96',
    popover: '#050506',
    popoverForeground: '#ece9e2',
    primary: accent,
    primaryForeground: ON_ACCENT,
    secondary: '#0e0e11',
    secondaryForeground: '#ece9e2',
    accent: '#16161a',
    accentForeground: '#ece9e2',
    border: '#1a1a1f',
    input: '#2a2a31',
    ring: accent,
    midground: accent,
    midgroundForeground: ON_ACCENT,
    composerRing: accent,
    destructive: '#e08b72',
    destructiveForeground: ON_ACCENT,
    sidebarBackground: '#000000',
    sidebarBorder: '#1a1a1f',
    userBubble: '#0e0e11',
    userBubbleBorder: '#2a2a31'
  }
}

export function buildTerminal(accent: string): DesktopTerminalPalette {
  return {
    foreground: '#ece9e2',
    cursor: accent,
    selectionBackground: `${accent}33`,
    black: '#070708',
    red: '#e08b72',
    green: '#9fbf8a',
    yellow: '#d6b46c',
    blue: '#8fa8c4',
    magenta: '#b89ac4',
    cyan: '#8fbfb8',
    white: '#cfcac0',
    brightBlack: '#5c5850',
    brightRed: '#f0a48c',
    brightGreen: '#b8d6a4',
    brightYellow: '#ecd08f',
    brightBlue: '#adc2da',
    brightMagenta: '#d0b6dc',
    brightCyan: '#aad6cf',
    brightWhite: '#f5f2ea'
  }
}

/** Every rule below applies only while Pagan is the painted theme in the Portal shell. */
export const P = `:root:root[data-shell='portal'][data-custom-skin]:is([data-hermes-theme="${THEME_NAME}"], [data-hermes-theme^="${THEME_NAME}-accent-"])`

/** Running tool rows carry Desktop's spinner (`role=status`), whatever the UI language. */
const RUNNING = `:has([data-slot=tool-glyph] [role=status])`
/** The landing composer, as Desktop's own rule names it (beats its `content: none`). */
const DOCK = `[data-chat-landing='true'] [data-slot='composer-dock'][data-redesigned-composer]:not([data-popped-out])`
/** The pane the overlays live in, while the staff divides it. */
const STAFF = `[data-chat-surface][data-pagan-staff]:not([data-chat-landing='true'])`

const CADUCEUS =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M12 3v19'/%3E%3Ccircle cx='12' cy='3.2' r='1.6' fill='black'/%3E%3Cpath d='M12 6c-3-2-7-2-9-1 2 0 5 1 9 3M12 6c3-2 7-2 9-1-2 0-5 1-9 3'/%3E%3Cpath d='M12 9c4 1 4 4 0 5s-4 4 0 5M12 9c-4 1-4 4 0 5s4 4 0 5'/%3E%3C/svg%3E\")"

/** Pagan's animated pieces, frozen under `scope`. */
const STILL = (scope: string) => `${[
  `[data-slot=tool-block][data-tool-row]::after`,
  `[data-slot=tool-block][data-tool-row] [data-slot=tool-title] > span`,
  `[data-slot=tool-approval-stack] [data-slot=card-stack] > *`,
  `${DOCK}::before`,
  `#pagan-fx, #pagan-fx *, #pagan-fx *::before, #pagan-fx *::after`
]
  .flatMap(sel => sel.split(', '))
  .map(sel => `${scope} ${sel}`)
  .join(',\n')} { animation: none !important; }`

const glow = (pct: number) => `color-mix(in srgb, var(--pg-acc) ${pct}%, transparent)`

/* ─────────────────────────────── Tier I: tokens ─────────────────────────────── */
const TOKENS = `
${P} {
  --pg-acc: var(--theme-primary);
  --pg-on-acc: ${ON_ACCENT};
  --pg-acc-dim: color-mix(in srgb, var(--pg-acc) 42%, #000);
  --pg-star: none;
  --pg-star-text: none;
  --pg-serif: ${SERIF};
  --pg-book: ${BOOK};
  --pg-caps: ${CAPS};
  --pg-caduceus: ${CADUCEUS};
  --pg-pos: 0.5;
  --pg-gap: 26px;

  --portal-font-display: ${SERIF};
  --portal-font-body: var(--dt-font-chosen, 'Inter'), var(--dt-font-sans);
  --portal-weight-display: 500;
  --portal-tracking-display: 0.01em;
  --portal-tracking-title: 0.01em;
  --portal-tracking-caption: 0.24em;
  --portal-sidebar-wordmark-tracking: 0.32em;

  --portal-radius-composer: 3px;
  --portal-radius-composer-control: 999px;
  --portal-radius-chip: 2px;
  --portal-radius-control: 2px;
  --portal-radius-surface: 2px;
  --portal-radius-card: 2px;
  --portal-radius-floating: 3px;
  --portal-radius-panel: 3px;
  --portal-radius-tile: 2px;

  --portal-skin-window: #000;
  --artwork-paint: linear-gradient(transparent);
  --artwork-panel-noise: linear-gradient(transparent);
  --artwork-stage-noise: linear-gradient(transparent) !important;
  --portal-surface-canvas: #000 !important;
  --portal-surface-stage: #000 !important;
  --portal-surface-stage-veil: transparent !important;
  --portal-surface-stage-veil-conversation: transparent !important;
  --portal-page-background: #000;
  --portal-sidebar-background: #000;
  --portal-sidebar-panel-background: #000;
  --portal-page-sidebar-background: #000;
  --portal-rail-fill: #000;
  --portal-composer-fill: #070708;
  --portal-surface-chrome: #050506;
  --portal-surface-card: #070708;
  --portal-sidebar-agent-fill: #070708;
  --portal-sidebar-agent-fill-open: #0b0b0d;
  --portal-sidebar-agent-rule: #1a1a1f;
  --portal-sidebar-agent-rule-open: var(--pg-acc-dim);
  --portal-sidebar-agent-shadow: none;
  --portal-sidebar-agent-texture-opacity: 0;
  --portal-shadow-composer: 0 18px 50px rgba(0, 0, 0, 0.6);
  --portal-shadow-floating: 0 20px 50px rgba(0, 0, 0, 0.7);
  --portal-status-online: var(--pg-acc);
  --portal-status-attention: #d6b46c;
  --portal-status-error-ink: #e08b72;
}

/* Silver (Quicksilver): starlight on accent marks only, never on text or surfaces. */
${P}[data-pagan-tone='silver'] {
  --pg-star: drop-shadow(0 0 3px rgba(232, 240, 248, 0.45)) drop-shadow(0 0 10px rgba(200, 216, 232, 0.16));
  --pg-star-text: 0 0 6px rgba(232, 240, 248, 0.35);
}

/* Ribbon scrollbars: a hairline that thickens on hover; the conversation's ends in a swallowtail. */
${P}, ${P} * { scrollbar-width: auto; scrollbar-color: auto; }
${P} ::-webkit-scrollbar { width: 12px; height: 12px; }
${P} ::-webkit-scrollbar-track, ${P} ::-webkit-scrollbar-corner { background: transparent; }
${P} ::-webkit-scrollbar-thumb {
  border: 0;
  border-radius: 0;
  background: linear-gradient(var(--pg-acc-dim), var(--pg-acc-dim)) center / 2px 100% no-repeat;
}
${P} :hover::-webkit-scrollbar-thumb { background-image: linear-gradient(var(--pg-acc), var(--pg-acc)); background-size: 3px 100%; }
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-thumb {
  background:
    linear-gradient(to bottom right, var(--pg-acc) 50%, transparent 50%) left bottom / 50% 7px no-repeat,
    linear-gradient(to bottom left, var(--pg-acc) 50%, transparent 50%) right bottom / 50% 7px no-repeat,
    linear-gradient(var(--pg-acc), var(--pg-acc)) center top / 100% calc(100% - 7px) no-repeat;
  padding: 0 2px;
  background-origin: content-box;
  background-clip: content-box;
}
`

/* ─────────────────────────────── Tier II: restyle ─────────────────────────────── */
const RESTYLE = `
/* Rail: the ☿ badge, the current app framed, the divider as a double rule. */
${P} [data-slot=global-nav-badge] { position: relative; }
${P} [data-slot=global-nav-badge], ${P} [data-slot=global-nav-badge] * { background: transparent !important; box-shadow: none !important; }
${P} [data-slot=global-nav-badge] > * { opacity: 0; }
${P} [data-slot=global-nav-badge]::before {
  content: '☿'; position: absolute; inset: 0; display: grid; place-items: center;
  font: 400 26px/1 var(--pg-serif); color: var(--pg-acc); text-shadow: var(--pg-star-text);
}
${P} [data-slot=global-nav] .portal-nav-row { border-radius: 2px; }
${P} [data-slot=global-nav] .portal-nav-row[aria-current=page] { box-shadow: inset 0 0 0 1px var(--pg-acc-dim); background: #070708; color: #ece9e2; }
${P} [data-slot=rail-divider] { height: 3px; border-top: 1px solid #2a2a31; border-bottom: 1px solid #2a2a31; background: none; opacity: 1; }

/* Chat list: spaced capitals, roman numerals, a ribbon bookmark on the open chat. */
${P} .portal-sidebar-wordmark { font: 500 12px/1 var(--pg-caps); letter-spacing: 0.32em; text-transform: uppercase; color: #a39f96; }
${P} .portal-sidebar [data-slot=agent-heading][data-active-agent] { --portal-agent-card-rule: var(--pg-acc-dim); }
${P} [data-slot=portal-project-group], ${P} [data-slot=agent-group], ${P} .portal-sidebar-content { counter-reset: pg-row; }
${P} :has(> [data-slot=row-button]) { counter-increment: pg-row; position: relative; }
${P} [data-slot=row-button] [data-slot=session-title] { font-size: 13.5px; }
${P} :has(> [data-slot=row-button]) > [data-slot=session-row-leading]::before {
  content: counter(pg-row, upper-roman); display: inline-block; min-width: 20px; margin-right: 6px; text-align: right;
  font: 500 10px/1 var(--pg-caps); letter-spacing: 0.04em; color: #86827a;
}
${P} :has(> [data-slot=row-button])[aria-current=page] > [data-slot=session-row-leading]::before { color: var(--pg-acc); }
${P} :has(> [data-slot=row-button])[aria-current=page]::after {
  content: ''; position: absolute; left: auto; bottom: auto; right: 4px; top: -3px; width: 8px; height: 22px;
  background: var(--pg-acc); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%); filter: var(--pg-star); pointer-events: none;
}
${P} :has(> [data-slot=row-button])[aria-current=page] > [data-slot=session-meta] { margin-right: 12px; }
${P} [data-slot=session-branch-tag] { border-radius: 1px; }
${P} [data-tone=brand] { color: var(--pg-acc); font-family: var(--pg-caps); letter-spacing: 0.1em; }

/* The open tab's title in the serif. */
${P} [data-zone-tabstrip] [data-slot=pane-tab][data-active=true] [data-slot=pane-tab-label] { font: 500 16px/1.1 var(--pg-serif); letter-spacing: 0.01em; }

/* Your turns: no bubble, set right. */
${P} [data-slot=aui_user-message-root] .composer-human-message {
  background: transparent; border-color: transparent; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; padding-inline: 0;
}
${P} [data-slot=aui_user-message-root] [data-slot=aui_user-message-text] { text-align: right; }

/* His turns: HERMES, Garamond, gold lozenges, and the boxed capital on his first reply. */
${P} [data-slot=aui_response-group]::before {
  content: 'Hermes'; display: block; margin: 2px 0 10px;
  font: 500 14px/1 var(--pg-serif); letter-spacing: 0.34em; text-transform: uppercase; color: var(--pg-acc); text-shadow: var(--pg-star-text);
}
${P} .aui-md { font-family: var(--pg-book); font-size: calc(var(--conversation-text-font-size) * 1.12); color: #e6e2da; }
${P} .aui-md ul { list-style: none; padding-left: 18px; }
${P} .aui-md ul > li { position: relative; }
${P} .aui-md ul > li::before { content: ''; position: absolute; left: -15px; top: 0.66em; width: 5px; height: 5px; background: var(--pg-acc); transform: rotate(45deg); }
${P} .aui-md code { font-size: 0.8em; color: #dfe6ea; background: #16161a; border-radius: 2px; }
${P} :nth-child(1 of [data-slot=aui_message-group]) .aui-md > p:first-child::first-letter {
  float: left; margin: 4px 10px 0 0; padding: 6px 8px 3px; border: 1px solid var(--pg-acc-dim);
  font: 500 3.2em/0.8 var(--pg-serif); color: var(--pg-acc); text-shadow: var(--pg-star-text);
}

/* Work: thinking in serif italics, steps on a hairline spine, the finished trail as a pill. */
${P} [data-slot=aui_thinking-disclosure] [data-slot=disclosure-row-toggle] > span > span > span:first-child {
  flex: none; overflow: visible; padding-right: 2px;
  font: italic 400 calc(var(--conversation-tool-font-size) * 1.18) var(--pg-serif); color: #a39f96;
}
${P} [data-slot=tool-block][data-tool-row] { position: relative; padding-left: 22px; }
${P} [data-slot=tool-block][data-tool-row]::before { content: ''; position: absolute; left: 6px; top: 0; bottom: 0; width: 1px; background: #2a2a31; }
${P} [data-slot=tool-block][data-tool-row]::after {
  content: '✓'; position: absolute; left: 0; top: calc(var(--conversation-line-height, 1.5em) / 2 - 7px); width: 13px; height: 13px;
  border: 1px solid var(--pg-acc-dim); border-radius: 50%; background: #000; color: var(--pg-acc); font: 8px/12px var(--portal-font-body); text-align: center;
}
${P} [data-slot=tool-block][data-tool-row]${RUNNING}::after {
  content: ''; border-color: var(--pg-acc); background: radial-gradient(circle, var(--pg-acc) 0 2.5px, #000 3px);
  animation: pagan-pulse 1.2s ease-in-out infinite;
}
${P} [data-slot=tool-block][data-tool-row] [data-slot=tool-glyph] { display: none; }
${P} [data-slot=tool-block][data-tool-row]${RUNNING} [data-slot=tool-title] > span {
  font: italic 400 calc(var(--conversation-tool-font-size) * 1.2) var(--pg-serif);
  background: linear-gradient(100deg, #ece9e2 40%, #fff 50%, #ece9e2 60%); background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent; mask-image: none !important;
  animation: pagan-sheen 2.6s linear infinite;
}
${P} [data-slot=tool-duration], ${P} [data-slot=activity-timer] { font-family: var(--dt-font-mono); }
${P} [data-slot=aui_turn-work-summary] [data-slot=disclosure-row-toggle] {
  border: 1px solid var(--pg-acc-dim); border-radius: 999px; padding: 2px 10px;
  font: 500 10px/1.6 var(--pg-caps); letter-spacing: 0.14em; text-transform: uppercase;
}

/* Approval: a breathing accent edge, the caduceus seal, spaced-capital choices (Desktop's own choices). */
${P} [data-slot=tool-approval-stack]:has([data-slot=tool-approval-card]) { margin-top: 18px; }
${P} [data-slot=tool-approval-stack] [data-slot=card-stack] > * {
  overflow: visible; border-radius: 2px; border-color: var(--pg-acc) !important; background: #030303;
  animation: pagan-breathe 3.4s ease-in-out infinite;
}
${P} [data-slot=tool-approval-card] { position: relative; padding-top: 16px; }
${P} [data-slot=tool-approval-card]::before {
  content: ''; position: absolute; left: 50%; top: -18px; width: 34px; height: 34px; transform: translateX(-50%);
  border: 1px solid var(--pg-acc); border-radius: 50%; background: #000; box-shadow: 0 0 0 4px #000;
}
${P} [data-slot=tool-approval-card]::after {
  content: ''; position: absolute; left: 50%; top: -12px; width: 22px; height: 22px; transform: translateX(-50%);
  background: var(--pg-acc); -webkit-mask: var(--pg-caduceus) center / contain no-repeat; mask: var(--pg-caduceus) center / contain no-repeat;
}
${P} [data-slot=tool-approval-card] > div:first-child { justify-content: center; font: 500 18px/1 var(--pg-serif); letter-spacing: 0.02em; color: #ece9e2; }
${P} [data-slot=tool-approval-card] > div:first-child svg { display: none; }
${P} [data-slot=tool-approval-card] pre, ${P} [data-slot=tool-approval-target] { text-align: center; color: #dfe6ea; }
${P} [data-slot=tool-approval-actions] { justify-content: center; gap: 8px; padding-bottom: 12px; }
${P} [data-slot=tool-approval-actions] [data-slot=button] { border-radius: 2px; padding: 8px 12px; font: 500 10px/1 var(--pg-caps); letter-spacing: 0.16em; text-transform: uppercase; }
${P} [data-slot=tool-approval-actions] [data-slot=button][data-variant=default] { background: var(--pg-acc); color: var(--pg-on-acc); }

/* Composer: sigils on the chips, the focus glow toward Hermes, Send / Stop / Talk as the monad. */
${P} [data-slot=coding-status-folder]::before { content: '△ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=model-pill] > span:first-child::before { content: '☉ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=reasoning-pill] > span:first-child::before { content: '☽ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-slot=composer-surface] { border-color: #2a2a31; }
${P} [data-slot=composer-root]:focus-within [data-slot=composer-surface] { border-color: var(--pg-acc-dim); box-shadow: 0 -14px 30px -18px ${glow(55)}; }
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk) {
  position: relative; background: transparent !important; color: var(--pg-acc) !important; box-shadow: inset 0 0 0 2px var(--pg-acc); filter: var(--pg-star);
}
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk) > svg { opacity: 0; }
${P} :is(.portal-composer-send, .portal-composer-talk)::after { content: ''; position: absolute; inset: 26%; border-radius: 50%; background: var(--pg-acc); }
${P} .portal-composer-stop::after { content: ''; position: absolute; inset: 32%; border-radius: 1px; background: var(--pg-acc); }

/* New chat: ☿ and "Speak, friend." painted above the centred composer on every landing. Desktop prints
   its own greeting only for newcomers; that one is hidden, and its check-in card still wins when due. */
${P} [data-chat-landing='true'] .discovery-landing-greeting[data-moment] { display: none; }
${P} ${DOCK}::before, ${P} ${DOCK}::after {
  position: static; inset: auto; z-index: auto; display: block; height: auto; background: none;
  -webkit-mask-image: none; mask-image: none; text-align: center; pointer-events: none;
}
${P} ${DOCK}::before {
  content: '☿'; order: -2; margin-bottom: 14px;
  font: 400 60px/1 var(--pg-serif); color: var(--pg-acc); text-shadow: var(--pg-star-text);
  animation: pagan-glow 5s ease-in-out infinite;
}
${P} ${DOCK}::after {
  content: 'Speak, friend.'; order: -1; margin-bottom: 26px;
  font: 400 34px/1.1 var(--portal-font-body); letter-spacing: -0.01em; color: #ece9e2;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.04), 0 -1px 0 rgba(0, 0, 0, 0.9);
}
${P} ${DOCK}:has(> .discovery-landing-greeting:not([data-moment]))::before,
${P} ${DOCK}:has(> .discovery-landing-greeting:not([data-moment]))::after { content: none; }

${P} [data-slot=portal-status-bar] { background: #000; }

@keyframes pagan-pulse { 50% { opacity: 0.4; } }
@keyframes pagan-sheen { from { background-position: 100% 0; } to { background-position: 0 0; } }
@keyframes pagan-breathe { 50% { box-shadow: 0 0 0 1px ${glow(25)}, 0 0 30px -6px ${glow(45)}; } }
@keyframes pagan-glow { 50% { text-shadow: 0 0 22px ${glow(35)}; } }
`

/* ─────────────────── Tier III: the staff layout and the presence's room ─────────────────── */
const STAFF_LAYOUT = `
${P} ${STAFF} [data-slot=aui_user-message-root] {
  padding-right: calc((1 - var(--pg-pos)) * (100% - 2rem) + 2rem + var(--pg-gap)) !important;
}
${P} ${STAFF} [data-slot=aui_user-message-root] [data-slot=aui_user-bubble-actions] { align-items: flex-end; }
${P} ${STAFF} [data-slot=aui_user-message-root] .composer-human-message { overflow: visible; }
${P} ${STAFF} [data-slot=aui_user-message-root] .composer-human-message::after {
  content: ''; position: absolute; right: calc(-1 * var(--pg-gap) - 4px); top: 0; width: 7px; height: 7px;
  border: 1.5px solid var(--pg-acc); border-radius: 50%; background: #000;
}
${P} ${STAFF} [data-slot=aui_response-group] {
  position: relative; width: auto; max-width: none; margin-left: calc(var(--pg-pos) * 100% + var(--pg-gap));
}
${P} ${STAFF} [data-slot=aui_response-group]::after {
  content: ''; position: absolute; left: calc(-1 * var(--pg-gap) - 5px); top: 3px; width: 9px; height: 9px;
  background: var(--pg-acc); transform: rotate(45deg); filter: var(--pg-star);
}
/* The approval card straddles the staff, its seal on the line. */
${P} ${STAFF} [data-slot=tool-approval-stack]:has([data-slot=tool-approval-card]) {
  position: relative; z-index: 3; width: min(400px, 92%); max-width: none;
  margin-left: clamp(0px, calc(var(--pg-pos) * 100% - var(--pg-gap) - min(200px, 46%)), calc(100% - min(400px, 92%)));
}

/* While he works, the presence (drawn by the overlay) takes the head of his live reply. */
${P} [data-chat-surface][data-pagan-live] :nth-last-child(1 of [data-slot=aui_message-group]) [data-slot=aui_response-group] { padding-top: 66px; }
${P} [data-chat-surface][data-pagan-live] :nth-last-child(1 of [data-slot=aui_message-group]) [data-slot=aui_response-group]::before,
${P} [data-chat-surface][data-pagan-live] :nth-last-child(1 of [data-slot=aui_message-group]) [data-slot=aui_response-group]::after { display: none; }

/* Motion off (plugin setting or the system's reduced motion): Pagan's own animations hold still.
   Desktop's spinners are left alone. */
${STILL(`${P}[data-pagan-motion='off']`)}
@media (prefers-reduced-motion: reduce) {
${STILL(P)}
}
`

/* ─────────────── The overlay layer (overlay.ts): staff, crown, presence, Quicksilver ─────────────── */
const F = `${P} #pagan-fx`
const FX = `
${F} { position: absolute; inset: 0; z-index: 40; overflow: hidden; pointer-events: none; }
${F} i, ${F} b, ${F} button { position: absolute; display: block; }
${F} [hidden] { display: none !important; }
${F} button { margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; pointer-events: auto; }
${F} button:focus-visible { outline: 1px dashed var(--pg-acc); outline-offset: 3px; }
${F} .staff { width: 2px; margin-left: -1px; background: var(--pg-acc); opacity: 0.85; filter: var(--pg-star); }
${F} .flow { width: 4px; margin-left: -2px; height: 120px; background: linear-gradient(transparent, #fff, transparent); opacity: 0; }
${F}[data-busy] .flow { animation: pagan-flow 2.4s linear infinite; }
${F} .foot { width: 13px; height: 13px; margin: -6px 0 0 -6.5px; border: 2px solid var(--pg-acc); border-radius: 50%; background: #000; }
${F} .grab { width: 14px; margin-left: -7px; cursor: col-resize; }
${F} .crown { width: 64px; height: 42px; margin-left: -32px; color: var(--pg-acc); filter: var(--pg-star); }
${F} .crown svg { display: block; width: 100%; height: 100%; overflow: visible; }
${F} .presence { display: flex; align-items: center; gap: 14px; position: absolute; }
${F} .presence[hidden] { display: none; }
${F} .ouro { position: relative; flex: none; width: 42px; height: 42px; color: var(--pg-acc); filter: var(--pg-star); }
${F} .ouro svg { display: block; width: 42px; height: 42px; }
${F} .ouro .spin { transform-origin: 20px 20px; animation: pagan-spin 7s linear infinite; }
${F} .ouro .scales { transform-origin: 20px 20px; animation: pagan-spin 11s linear infinite reverse; }
${F}[data-blocked] .ouro .spin, ${F}[data-blocked] .ouro .scales { animation-play-state: paused; }
${F}[data-blocked] .ouro { filter: drop-shadow(0 0 8px ${glow(80)}); }
${F} .who { display: flex; align-items: baseline; gap: 8px; color: #86827a; font: 12px/1 var(--portal-font-body); }
${F} .who .name { font: 500 14px/1 var(--pg-serif); letter-spacing: 0.34em; text-transform: uppercase; color: var(--pg-acc); text-shadow: var(--pg-star-text); }
${F} .who .time { font-family: var(--dt-font-mono); }
${F} .act { position: relative; height: 26px; min-width: 360px; margin-top: 6px; overflow: hidden; }
${F} .act span {
  position: absolute; left: 0; top: 0; white-space: nowrap; font: italic 400 21px/1.2 var(--pg-serif);
  background: linear-gradient(100deg, #ece9e2 40%, #fff 50%, #ece9e2 60%); background-size: 300% 100%;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: pagan-sheen 2.6s linear infinite, pagan-act-in 0.6s cubic-bezier(0.32, 0.72, 0, 1) both;
}
${F} .act span.out { animation: pagan-act-out 0.6s cubic-bezier(0.32, 0.72, 0, 1) both; }
${F}[data-blocked] .act span { background: none; color: var(--pg-acc); }
${F} .edge { height: 2px; width: 80px; background: linear-gradient(90deg, transparent, #fff, transparent); filter: drop-shadow(0 0 6px var(--pg-acc)); }
${F} .spark, ${F} .bead { width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; border-radius: 50%; background: #fff; box-shadow: 0 0 12px 3px ${glow(95)}; }
${F} .trail { width: 2px; margin-left: -1px; background: linear-gradient(to bottom, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.95)); filter: drop-shadow(0 0 4px var(--pg-acc)); transform-origin: bottom; }
${F} .ping { width: 12px; height: 12px; margin: -6px 0 0 -6px; border: 1.5px solid var(--pg-acc); border-radius: 50%; }
${F} .ghost { white-space: pre-wrap; color: #ece9e2; }
${F} .half { overflow: hidden; }
${F} .seam { width: 2px; margin-left: -1px; background: linear-gradient(#fff, var(--pg-acc)); filter: drop-shadow(0 0 8px var(--pg-acc)); transform-origin: bottom; }
${F} .flare { width: 60px; height: 60px; margin: -30px 0 0 -30px; border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, 0.9), ${glow(50)} 40%, transparent 70%); mix-blend-mode: screen; }
${F} .sheen { background: linear-gradient(180deg, transparent, ${glow(14)} 50%, transparent); }
@keyframes pagan-flow { 0% { opacity: 0; transform: translateY(0); } 15%, 85% { opacity: 0.9; } 100% { opacity: 0; transform: translateY(var(--pg-fall, 500px)); } }
@keyframes pagan-spin { to { transform: rotate(360deg); } }
@keyframes pagan-act-in { from { opacity: 0; transform: translateY(12px); filter: blur(4px); } }
@keyframes pagan-act-out { to { opacity: 0; transform: translateY(-12px); filter: blur(4px); } }
`

export const PAGAN_CUSTOM_CSS = `/* Pagan for Hermes Desktop */\n${TOKENS}\n${RESTYLE}\n${STAFF_LAYOUT}\n${FX}`

export function buildPaganTheme(choice: ToneChoice): DesktopTheme {
  const { light, dark } = accentsFor(choice)
  return {
    name: THEME_NAME,
    label: PLUGIN_LABEL,
    description: 'Mercury’s Pagan skin: true black, antique gold or quicksilver, Garamond and Cinzel, the staff and the ouroboros',
    colors: buildColors(light),
    darkColors: buildColors(dark),
    typography: PAGAN_TYPOGRAPHY,
    terminal: buildTerminal(light),
    darkTerminal: buildTerminal(dark),
    customCSS: PAGAN_CUSTOM_CSS
  }
}
