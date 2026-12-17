/**
 * Browser high-accuracy GPS capture + OpenStreetMap Nominatim reverse geocoding.
 */

export function captureHighAccuracyGPS() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('GPS is not supported by this browser.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
        })
      },
      (err) => {
        if (err.code === 1) {
          reject(new Error('Location permission denied. Please allow GPS access.'))
        } else if (err.code === 3) {
          reject(new Error('GPS request timed out. Move to an open area and try again.'))
        } else {
          reject(new Error('Could not capture GPS location. Please enable location services.'))
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    )
  })
}

export async function reverseGeocodeNominatim(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`
    const resp = await fetch(url, {
      headers: { Accept: 'application/json' },
    })
    if (!resp.ok) return ''
    const data = await resp.json()
    const addr = data?.address || {}
    const primary =
      addr.neighbourhood ||
      addr.suburb ||
      addr.village ||
      addr.hamlet ||
      addr.road ||
      addr.locality
    const city = addr.town || addr.city || addr.state_district || addr.county
    const state = addr.state
    const parts = [primary, city, state].filter(Boolean)
    const unique = [...new Set(parts)]
    return unique.join(', ') || data?.display_name || ''
  } catch {
    return ''
  }
}

export function haversineMetres(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const toRad = (d) => (d * Math.PI) / 180
  const phi1 = toRad(lat1)
  const phi2 = toRad(lat2)
  const dPhi = toRad(lat2 - lat1)
  const dLam = toRad(lng2 - lng1)
  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}
