import { clampStaff, type ToneChoice } from './logic'
import { type LatLon, validLatLon } from './sun'

export interface PaganPrefs {
  /** Sun by default (gold by day, silver by night); Gold or Silver locks the accent. */
  tone: ToneChoice
  /** Where the Sun accent reckons sunrise and sunset from; null finds it from your IP address. */
  place: LatLon | null
  /** The staff divides the conversation: your turns left, his right. */
  staff: boolean
  /** Where the staff stands, as a share of the conversation's width. */
  staffPos: number
  /** The ouroboros presence while he works. */
  presence: boolean
  /** Quicksilver motion: Send's light, the seam on New chat, the reply's landing. */
  motion: boolean
  /** The CHATS section (chats outside any project) folded away in the side nav. */
  chatsFolded: boolean
  /** Side by side (prompts left of the spine, replies right). Off: the spine snaps to the left edge
   *  and the conversation runs as one vertical stream. */
  split: boolean
  /** Desktop's agent badge at the top-left of the chat; hidden under Pagan unless turned on. */
  agentBadge: boolean
}

export const DEFAULT_PREFS: PaganPrefs = {
  tone: 'sun',
  place: null,
  staff: true,
  staffPos: 0.5,
  presence: true,
  motion: true,
  chatsFolded: false,
  split: true,
  agentBadge: false
}

export const TONE_CHOICES: ReadonlyArray<readonly [ToneChoice, string]> = [
  ['sun', 'Sun'],
  ['gold', 'Gold'],
  ['silver', 'Silver']
]

/** v2 added the Sun accent. A v1 record's tone was gold unless you had picked silver; it is carried
 *  over only when it is silver, so the old gold default moves to Sun. */
const STORAGE_KEY = 'prefs.v2'
const LEGACY_KEY = 'prefs.v1'

export interface StorageLike {
  get<T = unknown>(key: string, fallback?: T): T
  set(key: string, value: unknown): void
}

const isTone = (value: unknown): value is ToneChoice => value === 'sun' || value === 'gold' || value === 'silver'
const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)
const round4 = (n: number) => Math.round(n * 1e4) / 1e4

/** Validate and normalize an untrusted preference record. */
export function sanitizePrefs(raw: unknown): PaganPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS }
  const v = raw as Partial<Record<keyof PaganPrefs, unknown>>
  return {
    tone: isTone(v.tone) ? v.tone : DEFAULT_PREFS.tone,
    place: validLatLon(v.place) ? { lat: round4(v.place.lat), lon: round4(v.place.lon) } : null,
    staff: bool(v.staff, DEFAULT_PREFS.staff),
    staffPos: typeof v.staffPos === 'number' ? Math.round(clampStaff(v.staffPos) * 1000) / 1000 : DEFAULT_PREFS.staffPos,
    presence: bool(v.presence, DEFAULT_PREFS.presence),
    motion: bool(v.motion, DEFAULT_PREFS.motion),
    chatsFolded: bool(v.chatsFolded, DEFAULT_PREFS.chatsFolded),
    split: bool(v.split, DEFAULT_PREFS.split),
    agentBadge: bool(v.agentBadge, DEFAULT_PREFS.agentBadge)
  }
}

/** A v1 record carried forward: a silver lock stays, the old gold default becomes Sun. */
export function migrateLegacyPrefs(raw: unknown): PaganPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS }
  const { tone, ...rest } = raw as Record<string, unknown>
  return sanitizePrefs(tone === 'silver' ? { ...rest, tone } : rest)
}

let currentPrefs: PaganPrefs = { ...DEFAULT_PREFS }
let boundStorage: StorageLike | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function bindPrefsStorage(storage: StorageLike): void {
  boundStorage = storage
  try {
    const stored = storage.get<unknown>(STORAGE_KEY, null)
    currentPrefs = stored ? sanitizePrefs(stored) : migrateLegacyPrefs(storage.get<unknown>(LEGACY_KEY, null))
  } catch {
    currentPrefs = { ...DEFAULT_PREFS }
  }
  emit()
}

export function getPrefs(): PaganPrefs {
  return currentPrefs
}

export function updatePrefs(patch: Partial<PaganPrefs>): PaganPrefs {
  currentPrefs = sanitizePrefs({ ...currentPrefs, ...patch })
  if (boundStorage) {
    try {
      boundStorage.set(STORAGE_KEY, currentPrefs)
    } catch {
      // Storage unavailable; keep the in-memory prefs.
    }
  }
  emit()
  return currentPrefs
}

export function resetPrefs(): PaganPrefs {
  return updatePrefs({ ...DEFAULT_PREFS })
}

export function subscribePrefs(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
