declare module '@hermes/plugin-sdk' {
  import type { ComponentType, ReactNode } from 'react'

  export interface ReadableAtom<T> {
    get(): T
    subscribe(listener: (value: T) => void): () => void
  }

  export interface WritableAtom<T> extends ReadableAtom<T> {
    set(value: T): void
  }

  export function atom<T>(initial: T): WritableAtom<T>
  export function computed<T, S extends ReadableAtom<unknown>[]>(
    stores: S,
    cb: (...values: unknown[]) => T
  ): ReadableAtom<T>
  export function useValue<T>(store: ReadableAtom<T>): T

  export interface DesktopThemeColors {
    background: string
    foreground: string
    card: string
    cardForeground: string
    muted: string
    mutedForeground: string
    popover: string
    popoverForeground: string
    primary: string
    primaryForeground: string
    secondary: string
    secondaryForeground: string
    accent: string
    accentForeground: string
    border: string
    input: string
    ring: string
    midground?: string
    midgroundForeground?: string
    composerRing?: string
    destructive: string
    destructiveForeground: string
    sidebarBackground?: string
    sidebarBorder?: string
    userBubble?: string
    userBubbleBorder?: string
  }

  export interface DesktopTerminalPalette {
    foreground?: string
    cursor?: string
    selectionBackground?: string
    black?: string
    red?: string
    green?: string
    yellow?: string
    blue?: string
    magenta?: string
    cyan?: string
    white?: string
    brightBlack?: string
    brightRed?: string
    brightGreen?: string
    brightYellow?: string
    brightBlue?: string
    brightMagenta?: string
    brightCyan?: string
    brightWhite?: string
  }

  export interface DesktopThemeTypography {
    fontSans: string
    fontMono: string
    fontUrl?: string
    baseSize?: string
    lineHeight?: string
    letterSpacing?: string
  }

  export interface DesktopTheme {
    name: string
    label: string
    description: string
    colors: DesktopThemeColors
    darkColors?: DesktopThemeColors
    typography?: Partial<DesktopThemeTypography>
    terminal?: DesktopTerminalPalette
    darkTerminal?: DesktopTerminalPalette
    customCSS?: string
    accentOf?: string
  }

  export interface BudgetedLoopOptions {
    fps?: number
    idleWhen?: () => boolean
    pauseWhenUnfocused?: boolean
  }

  export interface BudgetedLoop {
    dispose: () => void
    isDormant: () => boolean
    wake: () => void
  }

  export function createBudgetedLoop(
    draw: (now: number) => void,
    options?: BudgetedLoopOptions
  ): BudgetedLoop

  export interface PluginStorage {
    get<T = unknown>(key: string, fallback?: T): T
    set(key: string, value: unknown): void
    remove(key: string): void
  }

  export interface PluginContribution {
    id: string
    area: string
    title?: string
    order?: number
    when?: () => boolean
    enabled?: boolean
    render?: () => ReactNode
    data?: unknown
  }

  export interface PluginSettingsPage {
    id: string
    title: string
    icon?: string
    order?: number
    render: () => ReactNode
  }

  export interface PluginContext {
    readonly source: string
    register: (contribution: PluginContribution) => () => void
    registerMany: (contributions: PluginContribution[]) => () => void
    registerSettingsPage?: (page: PluginSettingsPage) => () => void
    onDispose: (fn: () => void) => void
    setTimeout: (fn: () => void, ms: number) => () => void
    setInterval: (fn: () => void, ms: number) => () => void
    addEventListener: (
      target: EventTarget,
      type: string,
      listener: EventListener,
      options?: AddEventListenerOptions | boolean
    ) => () => void
    storage: PluginStorage
  }

  export interface HermesPlugin {
    id: string
    name?: string
    description?: string
    defaultEnabled?: boolean
    capabilities?: readonly string[]
    register: (ctx: PluginContext) => void
  }

  export interface PaletteContribution {
    id: string
    label: string
    keywords?: string[]
    run: () => void
  }

  export const THEMES_AREA: string
  export const PALETTE_AREA: string
  export const APPEARANCE_AREAS: { readonly extra: string }
  export const TITLEBAR_AREAS: {
    readonly left: string
    readonly center: string
    readonly right: string
  }
  export const STATUSBAR_AREAS: {
    readonly left: string
    readonly right: string
  }

  export function useTheme(): {
    theme: DesktopTheme
    themeName: string
    mode: 'light' | 'dark' | 'system'
    resolvedMode: 'light' | 'dark'
    setTheme: (name: string) => void
    setMode: (mode: 'light' | 'dark' | 'system') => void
    availableThemes: DesktopTheme[]
  }

  export function requestTheme(name: string): boolean
  export const $accentOverride: ReadableAtom<string | null>
  export function setAccentOverride(color: string | null): void
  export function haptic(kind?: string): void

  export const host: {
    state: {
      busy: ReadableAtom<boolean>
      awaitingResponse: ReadableAtom<boolean>
      focusedSessionId: ReadableAtom<string | null>
      focusedStoredSessionId?: ReadableAtom<string | null>
      activeSessionId: ReadableAtom<string | null>
      viewport: ReadableAtom<{ narrow: boolean; width: number; height: number }>
    }
    notify: (opts: { kind?: 'info' | 'success' | 'warning' | 'error'; title?: string; message: string; durationMs?: number }) => void
    navigate: (path: string) => void
  }

  export const Button: ComponentType<{
    children?: ReactNode
    onClick?: () => void
    size?: 'sm' | 'default' | 'lg' | 'icon'
    variant?: 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive'
    disabled?: boolean
    className?: string
    type?: 'button' | 'submit' | 'reset'
    title?: string
  }>

  export const Switch: ComponentType<{
    checked?: boolean
    onCheckedChange?: (checked: boolean) => void
    disabled?: boolean
    'aria-label'?: string
  }>

  export const Badge: ComponentType<{
    children?: ReactNode
    variant?: 'default' | 'secondary' | 'outline'
    className?: string
  }>
}
