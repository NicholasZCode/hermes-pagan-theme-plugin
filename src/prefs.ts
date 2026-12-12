import { clampStaff, type ToneChoice } from './logic'

export interface PaganPrefs {
  /** Auto: gold in Desktop's Light mode, silver in Dark (Mercury Pagan v3). */
  tone: ToneChoice
  /** The staff divides the conversation: your turns left, his right. */
  staff: boolean
  /** Where the staff stands, as a share of the conversation's width. */
  staffPos: number
  /** The ouroboros presence while he works. */
  presence: boolean
  /** Quicksilver motion: Send's light, the seam on New chat, the reply's landing. */
  motion: boolean
}

export const DEFAULT_PREFS: PaganPrefs = {
  tone: 'auto',
  staff: true,
  staffPos: 0.5,
  presence: true,
  motion: true
}

export const TONE_CHOICES: ReadonlyArray<readonly [ToneChoice, string]> = [
  ['auto', 'Auto'],
  ['gold', 'Gold'],
  ['silver', 'Silver']
]

const STORAGE_KEY = 'prefs.v1'

export interface StorageLike {
  get<T = unknown>(key: string, fallback?: T): T
  set(key: string, value: unknown): void
}

const isTone = (value: unknown): value is ToneChoice => value === 'auto' || value === 'gold' || value === 'silver'
const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)

/** Validate and normalize an untrusted preference record. */
export function sanitizePrefs(raw: unknown): PaganPrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS }
  const v = raw as Partial<Record<keyof PaganPrefs, unknown>>
  return {
    tone: isTone(v.tone) ? v.tone : DEFAULT_PREFS.tone,
    staff: bool(v.staff, DEFAULT_PREFS.staff),
    staffPos: typeof v.staffPos === 'number' ? Math.round(clampStaff(v.staffPos) * 1000) / 1000 : DEFAULT_PREFS.staffPos,
    presence: bool(v.presence, DEFAULT_PREFS.presence),
    motion: bool(v.motion, DEFAULT_PREFS.motion)
  }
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
    currentPrefs = sanitizePrefs(storage.get<unknown>(STORAGE_KEY, null))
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
