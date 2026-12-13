/**
 * Where the sun is reckoned from, for the Sun accent. In order: the place you set in Settings, the
 * place found from your IP address (one request to get.geojs.io, cached for a week), or, offline and
 * until that answers, an estimate from the machine's time zone. No SDK imports, so tests can load it.
 */
import type { Tone } from './logic'
import { getPrefs, type StorageLike } from './prefs'
import { estimateFromZone, type LatLon, toneBySun, validLatLon } from './sun'

export type PlaceSource = 'manual' | 'detected' | 'estimated'

export interface Place extends LatLon {
  source: PlaceSource
  /** "Ottawa, Ohio" for a detected place; empty otherwise. */
  label: string
}

interface DetectedRecord extends LatLon {
  label: string
  at: number
}

export const GEO_URL = 'https://get.geojs.io/v1/ip/geo.json'
const GEO_KEY = 'geo.v1'
const GEO_MAX_AGE_MS = 7 * 86_400_000
const RETRY_MS = 30 * 60_000

let storage: StorageLike | null = null
let detected: DetectedRecord | null = null
let detecting: Promise<void> | null = null
let lastAttempt = 0
const listeners = new Set<() => void>()

const emit = () => {
  for (const fn of listeners) fn()
}

export function subscribeDaylight(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function readDetected(raw: unknown): DetectedRecord | null {
  if (!validLatLon(raw)) return null
  const r = raw as unknown as Record<string, unknown>
  return {
    lat: r.lat as number,
    lon: r.lon as number,
    label: typeof r.label === 'string' ? r.label.slice(0, 80) : '',
    at: typeof r.at === 'number' ? r.at : 0
  }
}

export function bindDaylightStorage(s: StorageLike): void {
  storage = s
  try {
    detected = readDetected(s.get<unknown>(GEO_KEY, null))
  } catch {
    detected = null
  }
  emit()
}

/** The geojs.io answer as a place; null when it carries no usable coordinates. */
export function parseGeoResponse(body: unknown): { lat: number; lon: number; label: string } | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const where = { lat: Number(b.latitude), lon: Number(b.longitude) }
  if (!validLatLon(where)) return null
  const label = [b.city, b.region].filter(v => typeof v === 'string' && v.trim()).join(', ')
  return { ...where, label }
}

/** Find the place from the IP address (skipped while a fresh one is cached, unless `force`). */
export function detectPlace(force = false): Promise<void> {
  if (detecting) return detecting
  const now = Date.now()
  if (!force && detected && now - detected.at < GEO_MAX_AGE_MS) return Promise.resolve()
  if (!force && now - lastAttempt < RETRY_MS) return Promise.resolve()
  if (typeof fetch !== 'function' || typeof window === 'undefined') return Promise.resolve()
  lastAttempt = now
  detecting = (async () => {
    try {
      const res = await fetch(GEO_URL, { cache: 'no-store', credentials: 'omit' })
      if (!res.ok) return
      const place = parseGeoResponse(await res.json())
      if (!place) return
      detected = { ...place, at: Date.now() }
      try {
        storage?.set(GEO_KEY, detected)
      } catch {
        // Storage unavailable; keep it in memory.
      }
      emit()
    } catch {
      // Offline or blocked: the cached or estimated place stands; tried again in half an hour.
    } finally {
      detecting = null
      emit()
    }
  })()
  emit()
  return detecting
}

export function isDetecting(): boolean {
  return detecting !== null
}

/** The place the sun is reckoned from right now. */
export function currentPlace(now = new Date()): Place {
  const manual = getPrefs().place
  if (manual) return { ...manual, source: 'manual', label: '' }
  if (detected) return { lat: detected.lat, lon: detected.lon, source: 'detected', label: detected.label }
  let zone: string | undefined
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    zone = undefined
  }
  return { ...estimateFromZone(zone, now), source: 'estimated', label: zone ?? '' }
}

/** The accent to paint: the locked tone, or the sun's at the current place. */
export function effectiveTone(now = new Date()): Tone {
  const { tone } = getPrefs()
  return tone === 'sun' ? toneBySun(now, currentPlace(now)) : tone
}
