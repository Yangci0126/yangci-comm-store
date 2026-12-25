import rawCities from '../data/china-cities.json'
import { haversineKm } from './delivery'

export interface City {
  code: string
  name: string
  province: string
  lat: number
  lng: number
}

export const CITIES: City[] = rawCities as City[]

const byCode = new Map(CITIES.map((city) => [city.code, city]))

export const POPULAR_CITY_CODES = [
  '110000',
  '310000',
  '440100',
  '440300',
  '330100',
  '510100',
  '420100',
  '610100',
  '320100',
  '500000',
  '120000',
  '320500',
  '350200',
  '370200',
] as const

export function getCityByCode(code: string | null | undefined): City | undefined {
  return code ? byCode.get(code) : undefined
}

export function popularCities(): City[] {
  return POPULAR_CITY_CODES.map((code) => byCode.get(code)).filter((city): city is City => Boolean(city))
}

/** Local substring search over city and province names. Names include 市/州 suffixes. */
export function searchCities(query: string): City[] {
  const q = query.trim().replace(/\s+/g, '')
  if (!q) return CITIES
  const short = q.replace(/(特别行政区|自治州|地区|盟|市|县)$/u, '')
  const needles = [...new Set([q, short].filter(Boolean))]
  return CITIES.filter((city) => {
    const haystack = `${city.name} ${city.province}`
    return needles.some((needle) => haystack.includes(needle))
  })
}

export interface NearestCityResult {
  city: City
  distanceKm: number
}

/**
 * Browser geolocation supplies coordinates only long enough to choose the
 * nearest city in the bundled list. No precise coordinate leaves the browser.
 */
export function nearestCity(latitude: number, longitude: number): NearestCityResult | null {
  let best: City | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const city of CITIES) {
    const distanceKm = haversineKm({ lat: latitude, lng: longitude }, city)
    if (distanceKm < bestDistance) {
      bestDistance = distanceKm
      best = city
    }
  }
  return best ? { city: best, distanceKm: bestDistance } : null
}

export function geolocationErrorMessage(error: GeolocationPositionError): string {
  if (error.code === error.PERMISSION_DENIED) return '没有拿到定位权限，也可以直接在下面选城市。'
  if (error.code === error.POSITION_UNAVAILABLE) return '暂时定位不到，请直接选择城市。'
  if (error.code === error.TIMEOUT) return '定位等得有点久，请直接选择城市，或再试一次。'
  return '定位没有成功，请直接选择城市。'
}

export function getBrowserPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('GEOLOCATION_UNSUPPORTED'))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 10_000,
      maximumAge: 300_000,
    })
  })
}
