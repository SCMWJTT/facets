// Positions pasted from Google Maps and elsewhere (0.9, Overhaul 2 §8.1). Pure: tested in tests/v090b.test.ts.

export interface LatLon {
  lat: number
  lon: number
}

const ok = (lat: number, lon: number): LatLon | null =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null

/** Degrees, minutes, seconds with a hemisphere letter: 10°39'07.6"N → 10.652111. */
function dms(deg: string, min: string | undefined, sec: string | undefined, hemi: string): number {
  const v = Number(deg) + Number(min ?? 0) / 60 + Number(sec ?? 0) / 3600
  return /[SWsw]/.test(hemi) ? -v : v
}

/** A short share link (maps.app.goo.gl/…) must be followed online first; this says whether text is one. */
export const isShortMapLink = (t: string): boolean => /^\s*https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(t)

/**
 * Read a position from pasted text. Accepts:
 * - `10.652, -61.441` (Google Maps: right-click a spot, click the numbers)
 * - a Google Maps link with `@10.6521,-61.4410,17z`, `!3d10.6521!4d-61.4410`, `?q=10.6521,-61.4410` or `ll=` / `query=`
 * - degrees, minutes, seconds: `10°39'07.6"N 61°26'27.6"W` (also without seconds, or decimal degrees with N/S/E/W)
 * Returns null when it cannot find one. A short share link needs following first (isShortMapLink).
 */
export function parsePosition(text: string): LatLon | null {
  const t = text.trim()
  if (!t) return null
  // Link forms. !3d…!4d… is the place itself; @… is the map centre, so the place wins when both are there.
  let m = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(t)
  if (m) return ok(Number(m[1]), Number(m[2]))
  m = /[?&](?:q|query|ll|destination|center)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i.exec(t)
  if (m) return ok(Number(m[1]), Number(m[2]))
  m = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(t)
  if (m) return ok(Number(m[1]), Number(m[2]))
  // Degrees (and minutes, seconds) with hemisphere letters.
  const d = String.raw`(\d+(?:\.\d+)?)\s*°\s*(?:(\d+(?:\.\d+)?)\s*['′]\s*)?(?:(\d+(?:\.\d+)?)\s*(?:"|″|'')\s*)?([NSEWnsew])`
  m = new RegExp(`${d}[\\s,;]*${d}`).exec(t)
  if (m) {
    const a = dms(m[1], m[2], m[3], m[4])
    const b = dms(m[5], m[6], m[7], m[8])
    return /[NSns]/.test(m[4]) ? ok(a, b) : ok(b, a)
  }
  // Plain decimal pair (also with N/S/E/W letters after the numbers).
  m = /^(-?\d+(?:\.\d+)?)\s*([NSns])?[\s,;]+(-?\d+(?:\.\d+)?)\s*([EWew])?$/.exec(t)
  if (m) {
    const lat = Number(m[1]) * (m[2] && /[Ss]/.test(m[2]) ? -1 : 1)
    const lon = Number(m[3]) * (m[4] && /[Ww]/.test(m[4]) ? -1 : 1)
    return ok(lat, lon)
  }
  return null
}
