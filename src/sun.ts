/**
 * Sunrise and sunset, and the accent they choose: gold while the sun is up, silver from sunset to
 * sunrise. Pure (no DOM, no SDK) so node tests can cover it.
 *
 * Times follow the standard sunrise equation (NOAA's simplified solar position, refraction and the
 * sun's radius folded into the -0.833° altitude): good to a minute or two away from the poles.
 */
import type { Tone } from './logic'

export interface LatLon {
  lat: number
  lon: number
}

export interface SunDay {
  /** Sunrise and sunset; null on a polar day or night. */
  sunrise: Date | null
  sunset: Date | null
  /** No sunrise or sunset today: the sun stays up (`day`) or down (`night`). */
  polar: 'day' | 'night' | null
}

const DAY_MS = 86_400_000
const J2000_NOON_UTC = Date.UTC(2000, 0, 1, 12)
const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI
const mod360 = (x: number) => ((x % 360) + 360) % 360

/** The sun on `date`'s calendar day (as the machine's clock reads it) at `where`. */
export function sunDay(date: Date, where: LatLon): SunDay {
  const n = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12) - J2000_NOON_UTC) / DAY_MS)
  const jStar = n - where.lon / 360
  const M = mod360(357.5291 + 0.98560028 * jStar)
  const C = 1.9148 * Math.sin(rad(M)) + 0.02 * Math.sin(rad(2 * M)) + 0.0003 * Math.sin(rad(3 * M))
  const lambda = mod360(M + C + 180 + 102.9372)
  const transit = jStar + 0.0053 * Math.sin(rad(M)) - 0.0069 * Math.sin(rad(2 * lambda))
  const sinDec = Math.sin(rad(lambda)) * Math.sin(rad(23.4397))
  const cosDec = Math.cos(Math.asin(sinDec))
  const phi = rad(where.lat)
  const cosH = (Math.sin(rad(-0.833)) - Math.sin(phi) * sinDec) / (Math.cos(phi) * cosDec)
  if (cosH > 1) return { sunrise: null, sunset: null, polar: 'night' }
  if (cosH < -1) return { sunrise: null, sunset: null, polar: 'day' }
  const half = deg(Math.acos(cosH)) / 360
  const at = (days: number) => new Date(J2000_NOON_UTC + days * DAY_MS)
  return { sunrise: at(transit - half), sunset: at(transit + half), polar: null }
}

/** Gold while the sun is up, silver from sunset to sunrise. */
export function toneBySun(now: Date, where: LatLon): Tone {
  const day = sunDay(now, where)
  if (day.polar) return day.polar === 'day' ? 'gold' : 'silver'
  const t = now.getTime()
  return t >= day.sunrise!.getTime() && t < day.sunset!.getTime() ? 'gold' : 'silver'
}

/** The next sunrise or sunset after `now` (within two days), for the settings hint and the timer. */
export function nextSunChange(now: Date, where: LatLon): { at: Date; to: Tone } | null {
  for (let d = 0; d < 3; d++) {
    const day = sunDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 12), where)
    const events: Array<[Date | null, Tone]> = [
      [day.sunrise, 'gold'],
      [day.sunset, 'silver']
    ]
    for (const [at, to] of events) if (at && at.getTime() > now.getTime()) return { at, to }
  }
  return null
}

export function validLatLon(v: unknown): v is LatLon {
  if (!v || typeof v !== 'object') return false
  const { lat, lon } = v as Record<string, unknown>
  return (
    typeof lat === 'number' && typeof lon === 'number' &&
    Number.isFinite(lat) && Number.isFinite(lon) &&
    Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  )
}

/** "41.02, -84.05" (or with spaces, or N/S/E/W suffixes) as coordinates; null when unreadable. */
export function parseLatLon(text: string): LatLon | null {
  const parts = text.trim().split(/[\s,;]+/).filter(Boolean)
  if (parts.length !== 2) return null
  const read = (s: string, pos: string, neg: string) => {
    const m = /^([+-]?\d+(?:\.\d+)?)°?([a-z])?$/i.exec(s)
    if (!m) return Number.NaN
    const value = Number(m[1])
    const hemi = m[2]?.toUpperCase()
    if (!hemi) return value
    if (hemi === pos) return Math.abs(value)
    if (hemi === neg) return -Math.abs(value)
    return Number.NaN
  }
  const where = { lat: read(parts[0]!, 'N', 'S'), lon: read(parts[1]!, 'E', 'W') }
  return validLatLon(where) ? where : null
}

/** IANA zones south of the equator, for the offline estimate's latitude. */
const SOUTHERN = /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate|Tahiti)|^America\/(Argentina|Sao_Paulo|Santiago|Montevideo|Asuncion|La_Paz|Lima|Punta_Arenas)|^Africa\/(Johannesburg|Maputo|Harare|Lusaka|Windhoek|Gaborone|Maseru|Mbabane|Luanda|Lubumbashi|Blantyre|Dar_es_Salaam)|^Indian\/(Mauritius|Reunion|Antananarivo)/

/**
 * Offline last resort: the longitude the zone's standard (winter) offset implies, and a mid
 * latitude for its hemisphere. Rough (tens of minutes), used only until a real location is known.
 */
export function estimateFromZone(timeZone: string | undefined, now: Date): LatLon {
  const jan = new Date(now.getFullYear(), 0, 1).getTimezoneOffset()
  const jul = new Date(now.getFullYear(), 6, 1).getTimezoneOffset()
  const standardOffsetMin = Math.max(jan, jul) // minutes west of UTC, outside daylight saving
  const lon = Math.max(-180, Math.min(180, (-standardOffsetMin / 60) * 15))
  const lat = timeZone && SOUTHERN.test(timeZone) ? -33 : 40
  return { lat, lon }
}
