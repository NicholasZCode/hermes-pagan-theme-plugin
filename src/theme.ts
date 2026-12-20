import type {
  DesktopTerminalPalette,
  DesktopTheme,
  DesktopThemeColors,
  DesktopThemeTypography
} from '@hermes/plugin-sdk'
import { LIGHT_VARS } from './light'
import { MARBLE_URL } from './marble'
import { accentsFor, PLUGIN_LABEL, THEME_NAME, type Tone, toneOfColor, MUTED_DARK, MUTED_LIGHT } from './logic'

/*
 * Mercury Pagan v3 + Quicksilver for Hermes Desktop (lean architecture).
 *
 * Tier I  — the DesktopTheme itself: colours, typography, and token-level customCSS (`--portal-*`).
 * Tier II — minimal, fast customCSS on Desktop's markup hooks (`data-slot`, portal classes),
 *           plus the New Chat landing greeting & light-mode Carrara marble.
 *
 * Every rule is gated on the Pagan theme being painted, so switching theme removes all of it.
 */

const SERIF = "'Cormorant Garamond', 'Cormorant', Georgia, serif"
const BOOK = "'Cormorant Garamond', 'Cormorant', 'EB Garamond', Georgia, serif"
const CAPS = "'Cinzel', 'Cormorant Garamond', Georgia, serif"
const SANS = "'Inter', 'Mona Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
const MONO = "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace"
const UI_SERIF = `${BOOK}, ${SANS}`
const CADUCEUS =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.6' stroke-linecap='round'%3E%3Cpath d='M12 3v19'/%3E%3Ccircle cx='12' cy='3.2' r='1.6' fill='black'/%3E%3Cpath d='M12 6c-3-2-7-2-9-1 2 0 5 1 9 3M12 6c3-2 7-2 9-1-2 0-5 1-9 3'/%3E%3Cpath d='M12 9c4 1 4 4 0 5s-4 4 0 5M12 9c-4 1-4 4 0 5s4 4 0 5'/%3E%3C/svg%3E\")"
const CROWN_MASK =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 80' fill='none' stroke='black'%3E%3Cpath fill='black' stroke='none' d='M53 26L4 20L11 28L53 32ZM53 35L14 32L21 40L53 41ZM53 44L25 45L32 52L53 49Z'/%3E%3Cpath fill='black' stroke='none' d='M67 26L116 20L109 28L67 32ZM67 35L106 32L99 40L67 41ZM67 44L95 45L88 52L67 49Z'/%3E%3Ccircle cx='60' cy='13' r='6' fill='black' stroke='none'/%3E%3Ccircle cx='60' cy='13' r='11.5' stroke-width='2.2'/%3E%3Cpath d='M60 24.5V82' stroke-width='3.75'/%3E%3C/svg%3E\")"

export const PAGAN_TYPOGRAPHY: DesktopThemeTypography = {
  fontSans: UI_SERIF,
  fontMono: MONO,
  fontUrl:
    'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,500&family=EB+Garamond:ital,wght@0,400;0,500;1,400&family=Inter:wght@300;400;500;600&display=swap'
}

/** The ash grey of the sidebar panes and chrome; the rail and chat stage are true black. */
export const ASH = '#0b0b0b'

/** Ink on an accent fill: near-black for both gold and silver. */
const ON_ACCENT = '#0a0906'

export function buildColors(accent: string, mode: 'light' | 'dark' = 'dark'): DesktopThemeColors {
  const silver = toneOfColor(accent) === 'silver'
  return {
    background: '#000000',
    foreground: '#ece9e2',
    card: '#070708',
    cardForeground: '#ece9e2',
    muted: mode === 'light' ? MUTED_LIGHT : MUTED_DARK,
    mutedForeground: '#a39f96',
    popover: '#050506',
    popoverForeground: '#ece9e2',
    primary: accent,
    primaryForeground: ON_ACCENT,
    secondary: '#0e0e11',
    secondaryForeground: '#ece9e2',
    accent: '#16161a',
    accentForeground: '#ece9e2',
    border: silver ? '#2c323a' : '#362c18',
    input: '#2a2a31',
    ring: accent,
    midground: accent,
    midgroundForeground: ON_ACCENT,
    composerRing: accent,
    destructive: '#e08b72',
    destructiveForeground: ON_ACCENT,
    sidebarBackground: '#101012',
    sidebarBorder: silver ? '#505a64' : '#6b552c',
    userBubble: silver ? '#181d23' : '#1f180b',
    userBubbleBorder: accent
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

/** The landing composer, as Desktop's own rule names it (beats its `content: none`). */
const DOCK = `[data-chat-landing='true'] [data-slot='composer-dock'][data-redesigned-composer]:not([data-popped-out])`

/** Docked right-hand side panels (terminal, inspector, etc.) — pure CSS, no :has() or JS stamping. */
const PANEL = `[data-tree-group][data-window-end]:not([data-window-start], [data-pane-host], [data-composer-owner], [data-zone-pane='sessions'])`

/** Open conversation surface (not the New Chat landing screen). */
const CHAT_OPEN = `[data-chat-surface]:not([data-chat-landing='true'])`

/** Spine of Light layouts: side-by-side split (default), or snapped to the left as one stream. */
const SPINE_STREAM = `[data-pagan-spine='stream']`
const SPLIT = `${P}:not(${SPINE_STREAM})`
const STREAM = `${P}${SPINE_STREAM}`

/** Pagan's animated pieces, frozen under `scope`. */
const STILL = (scope: string) =>
  [`${scope} ${DOCK}::before`, `${scope} ${DOCK}::after`].join(',\n') +
  ' { animation: none !important; }\n' +
  `${scope} #pagan-aperture { display: none !important; }`

/* ─────────────────────────────── Tier I: tokens ─────────────────────────────── */
const TOKENS = `
${P} {
  --pg-acc: var(--theme-primary);
  --pg-on-acc: ${ON_ACCENT};
  --pg-acc-dim: color-mix(in srgb, var(--pg-acc) 42%, #000);
  --pg-serif: ${SERIF};
  --pg-book: ${BOOK};
  --pg-caps: ${CAPS};
  --pg-ash: ${ASH};
  --pg-type: 1.2;
  --pg-pos: 0.5;
  --pg-gap: 26px;
  --pg-rail: 34px;
  --pg-veil: #000;
  --pg-star: none;
  --pg-star-text: none;
  --pg-caduceus: ${CADUCEUS};
  --pg-crown: ${CROWN_MASK};

  /* Every UI type step scaled up for Cormorant Garamond's smaller x-height. */
  --portal-type-section-size: calc(0.875rem * var(--pg-type));
  --portal-type-body-size: calc(0.875rem * var(--pg-type));
  --portal-type-ui-size: calc(0.875rem * var(--pg-type));
  --portal-type-meta-size: calc(0.75rem * var(--pg-type));
  --portal-type-micro-size: calc(0.75rem * var(--pg-type));
  --portal-type-keycap-size: calc(0.6875rem * var(--pg-type));
  --portal-type-compact-size: calc(0.8125rem * var(--pg-type));
  --portal-type-caption-size: calc(0.75rem * var(--pg-type));
  --portal-type-chip-size: calc(0.75rem * var(--pg-type));
  --portal-type-display-sm-size: calc(1.25rem * var(--pg-type));
  --portal-type-composer-size: calc(0.9375rem * var(--pg-type));
  --portal-type-composer-line: calc(1.375rem * var(--pg-type));

  --portal-font-display: ${SERIF};
  --portal-font-body: var(--dt-font-chosen, 'Cormorant Garamond'), ${UI_SERIF};
  --portal-font-signal: var(--dt-font-chosen, 'Cormorant Garamond'), ${UI_SERIF};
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
  --portal-sidebar-background: var(--pg-ash);
  --portal-sidebar-panel-background: var(--pg-ash);
  --portal-page-sidebar-background: var(--pg-ash);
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

  /* Desktop's brand blue (links, badges, toggles, focus rings) wears the Pagan accent instead. */
  --portal-raw-accent: var(--pg-acc);
  --portal-raw-accent-on: ${ON_ACCENT};
  --portal-raw-accent-ink-light: var(--pg-acc);
  --portal-raw-accent-ink-dark: var(--pg-acc);
  --portal-text-brand: var(--pg-acc);
  --portal-surface-brand: var(--pg-acc);
  --portal-text-on-brand: ${ON_ACCENT};
}
${P}[data-pagan-tone='silver'] {
  --pg-star: drop-shadow(0 0 3px rgba(232, 240, 248, 0.45)) drop-shadow(0 0 10px rgba(200, 216, 232, 0.16));
  --pg-star-text: 0 0 6px rgba(232, 240, 248, 0.35);
}
`

/* ─────────────────────────────── Tier II: minimal accents ─────────────────────────────── */
const RESTYLE = `
/* Rail: the ☿ badge, active nav row border, double-rule divider, true-black stage & floor. */
${P} [data-slot=global-nav-badge] { position: relative; }
${P} [data-slot=global-nav-badge], ${P} [data-slot=global-nav-badge] > * { background: transparent !important; box-shadow: none !important; }
${P} [data-slot=global-nav-badge] > * { opacity: 0; }
${P} [data-slot=global-nav-badge]::before {
  content: '☿'; position: absolute; inset: 0; display: grid; place-items: center;
  font: 400 26px/1 var(--pg-serif); color: var(--pg-acc); text-shadow: var(--pg-star-text);
}
${P} [data-slot=global-nav] .portal-nav-row { border-radius: 2px; }
${P} [data-slot=global-nav] .portal-nav-row[aria-current=page] { box-shadow: inset 0 0 0 1px var(--pg-acc-dim); background: #070708; color: #ece9e2; }
${P} [data-slot=rail-divider] { height: 3px; border-top: 1px solid #2a2a31; border-bottom: 1px solid #2a2a31; background: none; opacity: 1; }
${P} [data-slot=global-nav].portal-rail { background: #000; }
${P}, ${P} body, ${P} [data-contrib-shell] { background: #000 !important; }
${P} [data-slot=portal-status-bar] { background: #000; }
${P} [data-tone=brand] { color: var(--pg-acc); font-family: var(--pg-caps); letter-spacing: 0.1em; }

/* Sidebar: wordmark, active agent rule, session & project typography, project-tree hairlines. */
${P} .portal-sidebar-wordmark { font: 500 calc(12px * var(--pg-type))/1 var(--pg-caps); letter-spacing: 0.32em; text-transform: uppercase; color: #a39f96; }
${P} .portal-sidebar [data-slot=agent-heading][data-active-agent] { --portal-agent-card-rule: var(--pg-acc-dim); }
${P} [data-slot=row-button] [data-slot=session-title] { font-size: calc(var(--portal-type-ui-size) * 1.04); font-weight: 500; }
${P} .portal-project-row .portal-project-name { font-weight: 600; letter-spacing: 0.01em; }
${P} .portal-project-group[data-open] > .portal-project-item .portal-project-row svg:first-child { color: var(--pg-acc); }
${P} .portal-project-chats { position: relative; margin-left: 18px; padding-left: 6px !important; }
${P} .portal-project-chats::before { content: ''; position: absolute; left: 0; top: 2px; bottom: 8px; width: 1px; background: linear-gradient(var(--pg-acc-dim), color-mix(in srgb, var(--pg-acc-dim) 25%, transparent)); }
${P} .portal-project-chats .portal-session-row::before { content: ''; position: absolute; inset: auto; left: -6px; top: 50%; width: 8px; height: 1px; border-radius: 0; background: var(--pg-acc-dim); opacity: 0.7; z-index: 0; }

/* Side panels & tab headers: ash ground matching the sessions sidebar. */
${P} ${PANEL} { background: var(--pg-ash) !important; }
${P} ${PANEL} > [data-panel-header]::before { background: var(--pg-ash); }
${P} [data-tree-group]:not([data-zone-pane='sessions']) > [data-panel-header] { background-color: var(--pg-ash); }

/* Composer: alchemical chip sigils, bottom accent edge and monad Send / Stop / Talk / Queue circle. */
${P} [data-slot=coding-status-folder]::before { content: '△ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=model-pill] > span:first-child::before { content: '☉ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-testid=reasoning-pill] > span:first-child::before { content: '☽ '; color: var(--pg-acc); font-family: var(--pg-serif); }
${P} [data-redesigned-composer] [data-slot='composer-rich-input'] { --conversation-text-base-size: calc(0.875rem * var(--pg-type)); }
${P} [data-slot=composer-surface] { border-color: #2a2a31; }
${P} [data-slot=composer-root]:focus-within [data-slot=composer-surface] { border-color: var(--pg-acc-dim); box-shadow: 0 -14px 30px -18px color-mix(in srgb, var(--pg-acc) 55%, transparent); }
${P} .portal-composer-edge { background: linear-gradient(to right, #000, var(--pg-acc-dim) 55%, var(--pg-acc)); }
${P} [data-portal-composer] :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) {
  flex: none; width: var(--composer-control-size) !important; height: var(--composer-control-size) !important; min-width: 0; padding: 0; border-radius: 999px !important;
}
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) {
  position: relative; background: transparent !important; color: var(--pg-acc) !important; box-shadow: inset 0 0 0 2px var(--pg-acc); filter: var(--pg-star);
}
${P} :is(.portal-composer-send, .portal-composer-stop, .portal-composer-talk, .portal-composer-queue) > svg { opacity: 0; }
${P} :is(.portal-composer-send, .portal-composer-talk, .portal-composer-queue)::after { content: ''; position: absolute; inset: 26%; border-radius: 50%; background: var(--pg-acc); }
${P} .portal-composer-stop::after { content: ''; position: absolute; inset: 32%; border-radius: 1px; background: var(--pg-acc); }
${P} .portal-composer-queue ~ .portal-composer-stop { display: none; }

/* Book-serif UI accents & Hermes's turns: tab title, Overview headings, HERMES label, Garamond prose. */
${P} .portal-overview :is(h1, h2, [class*=title]) { font-family: var(--pg-serif); }
${P} [data-zone-tabstrip] [data-slot=pane-tab][data-active=true] [data-slot=pane-tab-label] { font: 500 calc(15px * var(--pg-type))/1.1 var(--pg-serif); letter-spacing: 0.01em; }
${P} :is([data-slot='aui_thread-content'], [data-room-transcript]) {
  --conversation-text-base-size: calc(0.875rem * var(--pg-type));
  --conversation-tool-base-size: calc(0.75rem * var(--pg-type));
  --conversation-caption-base-size: calc(0.75rem * var(--pg-type));
}
${P} [data-slot=aui_user-message-text] { font-family: var(--pg-book); font-weight: 400; }
${P} [data-slot=aui_response-group]::before {
  content: 'Hermes'; display: block; margin: 2px 0 10px;
  font: 600 15px/1 var(--pg-serif); letter-spacing: 0.34em; text-transform: uppercase; color: var(--pg-acc);
  text-shadow: var(--pg-star-text);
}
${P} .aui-md { font-family: var(--pg-book); font-size: calc(var(--conversation-text-font-size) * 1.12); font-weight: 400; line-height: 1.55; color: #e6e2da; }
${P} .aui-md ul { list-style: none; padding-left: 18px; }
${P} .aui-md ul > li { position: relative; }
${P} .aui-md ul > li::before { content: ''; position: absolute; left: -15px; top: 0.66em; width: 5px; height: 5px; background: var(--pg-acc); transform: rotate(45deg); filter: var(--pg-star); }
${P} .aui-md code { font-size: 0.8em; color: #dfe6ea; background: #16161a; border-radius: 2px; }

/* Continuous transcript & bubbleless right-aligned user turns. */
${P} [data-slot=aui_user-message-root] { position: relative !important; top: auto !important; }
${P} .sticky-human-clamp { max-height: none !important; overflow: visible !important; cursor: auto; -webkit-mask-image: none !important; mask-image: none !important; }
${P} [data-sticky-prompt-clip] { clip-path: none !important; }
${P} [data-slot='aui_sticky-prompt-edge'] { display: none !important; }
${P} [data-slot=aui_user-message-root] .composer-human-message { background: transparent; border-color: transparent; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; padding-inline: 0; }
${P} [data-slot=aui_user-message-root] [data-slot=aui_user-message-text] { text-align: right; }

/* Spine of Light: pure-CSS split on wide viewports + movable drag handle (zero JS loops, zero extra :has()). */
${P} :is(#pagan-spine-handle, #pagan-crown) { display: none; }

/* Desktop's "whose chat is this" agent badge: hidden under Pagan unless Settings → Pagan turns it back on. */
${P}:not([data-pagan-badge='show']) [data-slot=chat-agent-chip-anchor] { display: none !important; }

@media (min-width: 960px) {
  /* Room for the pinned crown and its veil; a pinned prompt rests just below them. */
  ${P} ${CHAT_OPEN} [data-slot=aui_thread-content] { position: relative; padding-top: 80px; --sticky-human-top: 72px; }
  ${P} ${CHAT_OPEN} [data-slot=aui_thread-content]::before {
    content: ''; position: absolute; left: calc(var(--pg-pos) * (100% - 2rem) + 1rem); top: 50px; bottom: 24px;
    width: 2px; margin-left: -1px; pointer-events: none; opacity: 0.82;
    background: linear-gradient(var(--pg-acc), var(--pg-acc) calc(100% - 24px), transparent);
  }
  /* The crown is pinned at the head of the chat (#pagan-crown, mounted beside the scroller), so it stays in
     view however far you scroll. Its veil dissolves the lines passing beneath it; the spine ends in the crown.
     --pg-col-left / --pg-col-w are the conversation column's left edge and width, measured on resize only. */
  ${P} ${CHAT_OPEN} #pagan-crown {
    display: block; position: absolute; left: 0; right: var(--portal-scrollbar-size, 0px); top: 0; height: 76px;
    z-index: 46; pointer-events: none;
    background: linear-gradient(var(--pg-veil), var(--pg-veil) 40px, transparent);
    --pg-spine-x: calc(var(--pg-col-left, 0px) + var(--pg-pos) * (var(--pg-col-w, 100%) - 2rem) + 1rem);
  }
  ${P} ${CHAT_OPEN} #pagan-crown::before {
    content: ''; position: absolute; left: var(--pg-spine-x); top: 50px; bottom: 0;
    width: 2px; margin-left: -1px; opacity: 0.82;
    background: linear-gradient(var(--pg-acc), transparent);
  }
  ${P} ${CHAT_OPEN} #pagan-crown::after {
    content: ''; position: absolute; left: var(--pg-spine-x); top: 10px;
    width: 64px; height: 42px; margin-left: -32px;
    background: var(--pg-acc); opacity: 0.88;
    -webkit-mask: var(--pg-crown) center / contain no-repeat; mask: var(--pg-crown) center / contain no-repeat;
    filter: var(--pg-star);
  }
  ${P} [data-chat-surface][data-pagan-sending] [data-slot=aui_thread-content]::before,
  ${P} [data-chat-surface][data-pagan-sending] #pagan-crown { opacity: 0 !important; }
  ${P} ${CHAT_OPEN} #pagan-spine-handle {
    display: block; position: absolute; left: calc(var(--pg-pos) * (100% - 2rem) + 1rem);
    top: 50px; bottom: 24px; width: 16px; margin-left: -8px; z-index: 45;
    cursor: col-resize; touch-action: none; outline: none; background: transparent;
  }
  ${P} ${CHAT_OPEN} #pagan-spine-handle::after {
    content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 4px; margin-left: -2px;
    border-radius: 2px; pointer-events: none; opacity: 0; transition: opacity 0.18s ease;
    background: linear-gradient(var(--pg-acc), var(--pg-acc) calc(100% - 24px), transparent);
    box-shadow: 0 0 10px 2px color-mix(in srgb, var(--pg-acc) 75%, transparent), 0 0 22px 4px color-mix(in srgb, var(--pg-acc) 35%, transparent);
  }
  ${P} ${CHAT_OPEN} #pagan-spine-handle:is(:hover, :focus-visible, [data-dragging])::after { opacity: 1; }
  ${P} [data-chat-surface][data-pagan-sending] #pagan-spine-handle { display: none; }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-message-root] {
    padding-right: calc((1 - var(--pg-pos)) * 100% + 1rem + var(--pg-gap)) !important;
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-message-root] [data-slot=aui_user-bubble-actions] { align-items: flex-end; }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-bubble-tail] {
    inset: 0 0 auto auto !important; height: 20px; align-items: center; opacity: 1 !important;
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-message-root] .composer-human-message { overflow: visible; padding-top: 24px; }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_user-message-root] .composer-human-message::after {
    content: ''; position: absolute; right: calc(-1 * var(--pg-gap) - 4px); top: 6px; width: 8px; height: 8px; box-sizing: border-box;
    border: 1.5px solid var(--pg-acc); border-radius: 50%; background: #000;
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_response-group] {
    position: relative; width: auto; max-width: none;
    margin-left: calc(var(--pg-pos) * 100% + var(--pg-gap));
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_response-group]::after {
    content: ''; position: absolute; left: calc(-1 * var(--pg-gap) - 5px); top: 3px; width: 9px; height: 9px;
    background: var(--pg-acc); transform: rotate(45deg); filter: var(--pg-star);
  }
  /* Desktop's "Self-improvement review" note is its own row, not part of the reply: keep it on Hermes's side. */
  ${SPLIT} ${CHAT_OPEN} [data-slot=aui_system-message-root][data-review-entrance] {
    width: auto; max-width: none; margin-left: calc(var(--pg-pos) * 100% + var(--pg-gap));
  }
  ${SPLIT} ${CHAT_OPEN} [data-slot=tool-approval-stack] {
    position: relative; z-index: 3; width: min(400px, 92%); max-width: none;
    margin-left: clamp(0px, calc(var(--pg-pos) * 100% - min(200px, 46%)), calc(100% - min(400px, 92%)));
  }

  /* Snapped to the left: one vertical stream, the spine as a rail down the left edge. */
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_thread-content] { padding-left: calc(var(--pg-rail) + var(--pg-gap)); }
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_thread-content]::before,
  ${STREAM} ${CHAT_OPEN} #pagan-spine-handle { left: var(--pg-rail); }
  ${STREAM} ${CHAT_OPEN} #pagan-crown { --pg-spine-x: calc(var(--pg-col-left, 0px) + var(--pg-rail)); }
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_user-message-root]::before {
    content: ''; position: absolute; left: calc(1rem - var(--pg-gap) - 4px); top: 14px; width: 8px; height: 8px; box-sizing: border-box;
    border: 1.5px solid var(--pg-acc); border-radius: 50%; background: #000; pointer-events: none;
  }
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_response-group] { position: relative; }
  ${STREAM} ${CHAT_OPEN} [data-slot=aui_response-group]::after {
    content: ''; position: absolute; left: calc(-1 * var(--pg-gap) - 5px); top: 3px; width: 9px; height: 9px;
    background: var(--pg-acc); transform: rotate(45deg); filter: var(--pg-star); pointer-events: none;
  }
}

/* Tool approval card: caduceus medallion crest, serif header, caps buttons. */
${P} [data-slot=tool-approval-stack] [data-slot=card-stack] > * { margin-top: 18px; overflow: visible; border-radius: 2px; border-color: var(--pg-acc) !important; background: #030303; }
${P} [data-slot=tool-approval-card] { position: relative; padding-top: 16px; }
${P} [data-slot=tool-approval-card]::before { content: ''; position: absolute; left: 50%; top: -18px; width: 34px; height: 34px; transform: translateX(-50%); border: 1px solid var(--pg-acc); border-radius: 50%; background: #000; box-shadow: 0 0 0 4px #000; }
${P} [data-slot=tool-approval-card]::after { content: ''; position: absolute; left: 50%; top: -12px; width: 22px; height: 22px; transform: translateX(-50%); background: var(--pg-acc); -webkit-mask: var(--pg-caduceus) center / contain no-repeat; mask: var(--pg-caduceus) center / contain no-repeat; }
${P} [data-slot=tool-approval-card] > div:first-child { justify-content: center; font: 500 18px/1 var(--pg-serif); letter-spacing: 0.02em; color: #ece9e2; }
${P} [data-slot=tool-approval-card] > div:first-child svg { display: none; }
${P} [data-slot=tool-approval-card] pre, ${P} [data-slot=tool-approval-target] { text-align: center; color: #dfe6ea; }
${P} [data-slot=tool-approval-actions] { justify-content: center; gap: 8px; padding-bottom: 12px; }
${P} [data-slot=tool-approval-actions] [data-slot=button] { border-radius: 2px; padding: 8px 12px; font: 500 10px/1 var(--pg-caps); letter-spacing: 0.16em; text-transform: uppercase; }
${P} [data-slot=tool-approval-actions] [data-slot=button][data-variant=default] { background: var(--pg-acc); color: var(--pg-on-acc); }

/* Work trail: italic serif thinking row, timeline rail & check nodes, mono timers, caps summary pill. */
${P} [data-slot=aui_thinking-disclosure] [data-slot=disclosure-row-toggle] > span > span > span:first-child { flex: none; overflow: visible; padding-right: 2px; font: italic 400 calc(var(--conversation-tool-font-size) * 1.18) var(--pg-serif); color: #a39f96; }
${P} [data-slot=tool-block][data-tool-row] { position: relative; padding-left: 22px; }
${P} [data-slot=tool-block][data-tool-row]::before { content: ''; position: absolute; left: 6px; top: 0; bottom: 0; width: 1px; background: #2a2a31; }
${P} [data-slot=tool-block][data-tool-row]::after { content: '✓'; position: absolute; left: 0; top: calc(var(--conversation-line-height, 1.5em) / 2 - 7px); width: 13px; height: 13px; border: 1px solid var(--pg-acc-dim); border-radius: 50%; background: #000; color: var(--pg-acc); font: 8px/12px var(--portal-font-body); text-align: center; }
${P} [data-slot=tool-block][data-tool-row] [data-slot=tool-glyph] { display: none; }
${P} [data-slot=tool-duration], ${P} [data-slot=activity-timer] { font-family: var(--dt-font-mono); }
${P} [data-slot=aui_turn-work-summary] [data-slot=disclosure-row-toggle] { border: 1px solid var(--pg-acc-dim); border-radius: 999px; padding: 2px 10px; font: 500 10px/1.6 var(--pg-caps); letter-spacing: 0.14em; text-transform: uppercase; }

/* Chat transcript scrollbar: a slim "thread of light" thumb (a 2px gold line that tapers at both ends, like the spine)
   in a 10px hit area; it thickens and brightens on hover/drag. Scoped strictly to the thread viewport. */
${P} [data-slot=aui_thread-viewport] { scrollbar-width: auto; scrollbar-color: auto; --pg-scroll: color-mix(in srgb, var(--pg-acc) 70%, transparent); }
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar { width: 10px; height: 10px; }
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-track, ${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-corner { background: transparent; }
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-thumb {
  min-height: 48px; border: solid transparent; border-width: 0 4px; border-radius: 0; background-clip: padding-box;
  background: linear-gradient(transparent, var(--pg-scroll) 12px, var(--pg-scroll) calc(100% - 12px), transparent);
}
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-thumb:hover,
${P} [data-slot=aui_thread-viewport]::-webkit-scrollbar-thumb:active {
  border-width: 0 3px;
  background: linear-gradient(transparent, var(--pg-acc) 12px, var(--pg-acc) calc(100% - 12px), transparent);
}

/* New chat landing: dead-center crown seat, hide Desktop's newcomer greeting, reserve crown space for #pagan-orrery, show principle. */
${P} ${DOCK} { padding-top: min(230px, 26vh); }
${P} [data-chat-landing='true'] .discovery-landing-greeting[data-moment] { display: none; }
${P} ${DOCK}::before, ${P} ${DOCK}::after {
  position: static; inset: auto; z-index: auto; display: block; height: auto; background: none;
  -webkit-mask-image: none; mask-image: none; text-align: center; pointer-events: none;
}
${P} ${DOCK}::before {
  content: ''; order: -2; width: 120px; height: 80px; margin: 0 auto 12px;
}
${P} ${DOCK}::after {
  content: var(--pg-principle, 'As above, so below; as below, so above.'); order: -1;
  box-sizing: border-box; width: 100%; max-width: 620px; margin: 0 auto 26px; padding: 0 24px;
  font: italic 400 31px/1.25 var(--pg-serif); letter-spacing: 0.005em; color: #ece9e2; text-wrap: balance;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.04), 0 -1px 0 rgba(0, 0, 0, 0.9);
  animation: pagan-greet 0.9s cubic-bezier(0.22, 1, 0.36, 1) both;
}
${P} ${DOCK}:has(> .discovery-landing-greeting:not([data-moment]))::before,
${P} ${DOCK}:has(> .discovery-landing-greeting:not([data-moment]))::after { content: none; }

@keyframes pagan-greet { from { opacity: 0; transform: translateY(10px); filter: blur(3px); } }

/* New chat entrance: Space-style Horizontal Close -> Open Aperture mounted in [data-tree-group] (fallback [data-chat-surface]). */
${P} #pagan-aperture {
  position: absolute; inset: 0; z-index: 9999; pointer-events: none; overflow: hidden; contain: strict;
}
${P} #pagan-aperture :is(.pg-ap-top, .pg-ap-bottom) {
  position: absolute; left: 0; right: 0; height: 50%; background: #000; will-change: transform;
}
${P} #pagan-aperture .pg-ap-top { top: 0; }
${P} #pagan-aperture .pg-ap-bottom { bottom: 0; }
${P} #pagan-aperture :is(.pg-ap-top, .pg-ap-bottom)::after {
  content: ''; position: absolute; left: 0; right: 0; height: 1px;
  background: linear-gradient(to right, transparent, color-mix(in srgb, var(--pg-acc) 75%, transparent) 22%, var(--pg-acc) 50%, color-mix(in srgb, var(--pg-acc) 75%, transparent) 78%, transparent);
}
${P} #pagan-aperture .pg-ap-top::after { bottom: 0; }
${P} #pagan-aperture .pg-ap-bottom::after { top: 0; }
${P} #pagan-aperture .pg-ap-h {
  position: absolute; top: 50%; left: 0; right: 0; height: 2px; margin-top: -1px;
  background: linear-gradient(to right, transparent, var(--pg-acc) 22%, var(--pg-acc) 78%, transparent);
  box-shadow: 0 0 12px color-mix(in srgb, var(--pg-acc) 65%, transparent);
  transform-origin: center; will-change: transform, opacity;
}
${P} #pagan-aperture[data-phase='sweep'] .pg-ap-top { animation: pg-ap-top-sweep 1.05s both; }
${P} #pagan-aperture[data-phase='sweep'] .pg-ap-bottom { animation: pg-ap-bottom-sweep 1.05s both; }
${P} #pagan-aperture[data-phase='sweep'] .pg-ap-h { animation: pg-ap-beam-sweep 1.05s cubic-bezier(0.22, 1, 0.36, 1) both; }
${P} #pagan-aperture[data-phase='open'] .pg-ap-top { animation: pg-ap-top-open 0.68s cubic-bezier(0.75, 0, 0.2, 1) 0.24s both; }
${P} #pagan-aperture[data-phase='open'] .pg-ap-bottom { animation: pg-ap-bottom-open 0.68s cubic-bezier(0.75, 0, 0.2, 1) 0.24s both; }
${P} #pagan-aperture[data-phase='open'] .pg-ap-h { animation: pg-ap-beam-open 0.42s cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes pg-ap-top-sweep {
  0% { transform: translateY(-100%); animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
  22% { transform: translateY(0); }
  38% { transform: translateY(0); animation-timing-function: cubic-bezier(0.75, 0, 0.2, 1); }
  100% { transform: translateY(-100%); }
}
@keyframes pg-ap-bottom-sweep {
  0% { transform: translateY(100%); animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }
  22% { transform: translateY(0); }
  38% { transform: translateY(0); animation-timing-function: cubic-bezier(0.75, 0, 0.2, 1); }
  100% { transform: translateY(100%); }
}
@keyframes pg-ap-beam-sweep {
  0%, 18% { opacity: 0; transform: scaleX(0); }
  34% { opacity: 1; transform: scaleX(1); }
  52%, 100% { opacity: 0; transform: scaleX(1); }
}
@keyframes pg-ap-top-open {
  0% { transform: translateY(0); }
  100% { transform: translateY(-100%); }
}
@keyframes pg-ap-bottom-open {
  0% { transform: translateY(0); }
  100% { transform: translateY(100%); }
}
@keyframes pg-ap-beam-open {
  0% { opacity: 0; transform: scaleX(0); }
  55% { opacity: 1; transform: scaleX(1); }
  100% { opacity: 0; transform: scaleX(1); }
}

/* Motion opt-outs (plugin setting or system reduced motion). */
${STILL(`${P}[data-pagan-motion='off']`)}
@media (prefers-reduced-motion: reduce) {
${STILL(P)}
}
`

/* ─────────── Light mode: paper and ink, bronze/pewter accent, Carrara marble on sessions, panels & header ─────────── */
const L = `${P}[data-pagan-mode='light']`
const RAIL = `[data-slot=global-nav].portal-rail`
const SESSIONS = `[data-tree-group][data-zone-pane='sessions']`
const HEADER = `[data-panel-header]`
const INK = '#181510'
const RULE = '#e2ded6'

const LIGHT = `
${L} body {${LIGHT_VARS}
  --portal-shadow-floating: 0 1px 2px rgba(24, 21, 16, 0.06), 0 6px 18px rgba(24, 21, 16, 0.08);
  --portal-shadow-composer: 0 6px 22px rgba(24, 21, 16, 0.08);
  --portal-sidebar-background: transparent;
  --portal-sidebar-panel-background: transparent;
  --portal-page-sidebar-background: transparent;
  /* Ink-depth accent on paper: antique gold -> bronze, quicksilver -> pewter. */
  --pg-acc: oklch(from var(--theme-primary) 0.52 calc(c * 1.15) h);
  --pg-acc-dim: oklch(from var(--theme-primary) 0.8 calc(c * 0.8) h);
  --pg-star: none;
  --pg-star-text: none;
  --pg-veil: #fff;
  color: ${INK};
}
${L}, ${L} body, ${L} [data-contrib-shell] { background: #fff !important; }
${L} ${RAIL}, ${L} [data-chat-surface], ${L} [data-slot=portal-status-bar] { background: #fff; }
${L} [data-slot=portal-status-bar] { color: #4a453c; border-top: 1px solid ${RULE}; }
${L} :is(${SESSIONS}, ${PANEL}, ${HEADER}) {
  background: #f1efea url("${MARBLE_URL}") center / cover !important;
}
${L} ${PANEL} > [data-panel-header]::before { background: transparent; }
${L} :is(${SESSIONS}, ${PANEL}) { box-shadow: inset 0 0 0 1px rgba(24, 21, 16, 0.05); }
${L} .portal-sidebar-wordmark { color: #6f6a60; }
${L} ${RAIL} .portal-nav-row[aria-current=page] { background: #f4f2ed; color: ${INK}; box-shadow: inset 0 0 0 1px var(--pg-acc-dim); }
${L} [data-slot=rail-divider] { border-color: ${RULE}; }
${L} ${DOCK}::after { color: ${INK}; text-shadow: none; }
${L} #pagan-aperture :is(.pg-ap-top, .pg-ap-bottom) { background: #fff; }
${L} [data-slot=composer-surface] { border-color: ${RULE}; }
${L} .portal-composer-edge { background: linear-gradient(to right, #fff, var(--pg-acc-dim) 55%, var(--pg-acc)); }
${L} .aui-md { color: #2a261f; }
${L} .aui-md code { color: ${INK}; background: #f1eee7; }
${L} ${CHAT_OPEN} [data-slot=aui_user-message-root] .composer-human-message::after { background: #fff; }
${L} ${CHAT_OPEN} [data-slot=aui_user-message-root]::before { background: #fff; }
${L} [data-slot=tool-block][data-tool-row]::before { background: ${RULE}; }
${L} [data-slot=tool-block][data-tool-row]::after { background: #fff; }
${L} [data-slot=tool-block] [data-slot=tool-title] { color: #6f6a60; }
${L} [data-slot=aui_thinking-disclosure] [data-slot=disclosure-row-toggle] > span > span > span:first-child { color: #6f6a60; }
${L} [data-slot=tool-approval-stack] [data-slot=card-stack] > * { background: #faf8f3; }
${L} [data-slot=tool-approval-card]::before { background: #fff; box-shadow: 0 0 0 4px #fff; }
${L} [data-slot=tool-approval-card] > div:first-child { color: ${INK}; }
${L} :is([data-slot=tool-approval-card] pre, [data-slot=tool-approval-target]) { color: #2a261f; }
`

export const PAGAN_CUSTOM_CSS = `/* Pagan for Hermes Desktop */\n${TOKENS}\n${RESTYLE}\n${LIGHT}`

export function buildPaganTheme(choice: Tone): DesktopTheme {
  const { light, dark } = accentsFor(choice)
  return {
    name: THEME_NAME,
    label: PLUGIN_LABEL,
    description: 'Mercury’s Pagan skin: true black, antique gold or quicksilver, Cormorant Garamond & Cinzel, and the New Chat Astrolabe',
    colors: buildColors(light, 'light'),
    darkColors: buildColors(dark),
    typography: PAGAN_TYPOGRAPHY,
    terminal: buildTerminal(light),
    darkTerminal: buildTerminal(dark),
    customCSS: PAGAN_CUSTOM_CSS
  }
}
