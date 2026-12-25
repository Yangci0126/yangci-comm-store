import type {
  AvatarPresetId,
  DeliveryMethodId,
  Gender,
  MessageStatus,
} from './types'

export interface DeliveryMethodDefinition {
  id: DeliveryMethodId
  name: string
  tagline: string
  speedKmh: number
  speedLabel: string
  lossDenominator: number
  lossRate: number
  minSeconds: number
}

/**
 * These definitions mirror public.delivery_methods in the SQL migration.
 * Keep this list, the seed in the migration and tests/delivery.test.ts in sync.
 */
export const DELIVERY_METHODS: readonly DeliveryMethodDefinition[] = [
  {
    id: 'walk',
    name: '步行',
    tagline: '一步一步，慢慢走过去',
    speedKmh: 5,
    speedLabel: '5 km/h',
    lossDenominator: 1_000,
    lossRate: 1 / 1_000,
    minSeconds: 1,
  },
  {
    id: 'pigeon',
    name: '信鸽',
    tagline: '咕咕展翅，翻山越岭',
    speedKmh: 70,
    speedLabel: '70 km/h',
    lossDenominator: 100,
    lossRate: 1 / 100,
    minSeconds: 1,
  },
  {
    id: 'horse',
    name: '骑马',
    tagline: '哒哒哒，马不停蹄',
    speedKmh: 20,
    speedLabel: '20 km/h',
    lossDenominator: 1_000,
    lossRate: 1 / 1_000,
    minSeconds: 1,
  },
  {
    id: 'motorcycle',
    name: '摩托车',
    tagline: '轰隆隆，穿过大街小巷',
    speedKmh: 80,
    speedLabel: '80 km/h',
    lossDenominator: 50_000_000,
    lossRate: 1 / 50_000_000,
    minSeconds: 1,
  },
  {
    id: 'car',
    name: '汽车',
    tagline: '系好安全带，出发啦',
    speedKmh: 120,
    speedLabel: '120 km/h',
    lossDenominator: 50_000_000,
    lossRate: 1 / 50_000_000,
    minSeconds: 1,
  },
  {
    id: 'train',
    name: '高铁',
    tagline: '沿着轨道，稳稳向前',
    speedKmh: 300,
    speedLabel: '300 km/h',
    lossDenominator: 50_000_000,
    lossRate: 1 / 50_000_000,
    minSeconds: 1,
  },
  {
    id: 'plane',
    name: '飞机',
    tagline: '冲上云层，飞向远方',
    speedKmh: 800,
    speedLabel: '800 km/h',
    lossDenominator: 50_000_000,
    lossRate: 1 / 50_000_000,
    minSeconds: 1,
  },
  {
    id: 'internet',
    name: '互联网',
    tagline: '顺着电波，光速抵达',
    speedKmh: 720_000_000,
    speedLabel: '光速',
    lossDenominator: 100_000_000,
    lossRate: 1 / 100_000_000,
    minSeconds: 3,
  },
] as const

export const DELIVERY_METHOD_BY_ID = Object.fromEntries(
  DELIVERY_METHODS.map((method) => [method.id, method]),
) as Record<DeliveryMethodId, DeliveryMethodDefinition>

export const SAME_CITY_DISTANCE_KM = 10

export const AVATAR_PRESETS: readonly { id: AvatarPresetId; name: string }[] = [
  { id: 'cat', name: '奶油猫' },
  { id: 'bunny', name: '糯米兔' },
  { id: 'bear', name: '焦糖熊' },
  { id: 'frog', name: '薄荷蛙' },
  { id: 'chick', name: '布丁鸡' },
  { id: 'pigeon', name: '咕咕鸽' },
  { id: 'dog', name: '柴柴犬' },
  { id: 'fox', name: '橘子狐' },
] as const

export const AVATAR_PRESET_IDS = AVATAR_PRESETS.map((preset) => preset.id) as AvatarPresetId[]

export const GENDER_LABELS: Record<Gender, string> = {
  male: '男生',
  female: '女生',
  other: '其他',
  secret: '保密',
}

export const GENDERS: readonly Gender[] = ['male', 'female', 'other', 'secret'] as const

export interface CityPoint {
  lat: number
  lng: number
  code?: string
}

export function haversineKm(a: CityPoint, b: CityPoint): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))))
}

export function deliveryDistanceKm(
  a: CityPoint & { code: string },
  b: CityPoint & { code: string },
): number {
  if (a.code === b.code) return SAME_CITY_DISTANCE_KM
  return Math.round(haversineKm(a, b) * 1000) / 1000
}

/**
 * Travel time = distance / speed, rounded UP to the next whole second.
 * Internet uses light-speed propagation and the agreed 3 second display floor.
 */
export function calculateDurationSeconds(distanceKm: number, methodId: DeliveryMethodId): number {
  const method = DELIVERY_METHOD_BY_ID[methodId]
  if (!method) throw new Error('INVALID_METHOD')
  const safeDistance = Math.max(0, distanceKm)
  return Math.max(method.minSeconds, Math.ceil((safeDistance / method.speedKmh) * 3600))
}

export function statusFromTiming(
  createdAt: string | number | Date,
  deliverAt: string | number | Date,
  lossAfterSeconds: number | null,
  nowMs: number = Date.now(),
): MessageStatus {
  const createdMs = new Date(createdAt).getTime()
  if (lossAfterSeconds !== null && nowMs >= createdMs + lossAfterSeconds * 1000) return 'lost'
  if (nowMs >= new Date(deliverAt).getTime()) return 'delivered'
  return 'transit'
}

export function resolvedAtFromTiming(
  createdAt: string | number | Date,
  deliverAt: string | number | Date,
  lossAfterSeconds: number | null,
): string | null {
  const createdMs = new Date(createdAt).getTime()
  if (lossAfterSeconds !== null) return new Date(createdMs + lossAfterSeconds * 1000).toISOString()
  return new Date(deliverAt).toISOString()
}

export function formatLossRate(method: DeliveryMethodDefinition): string {
  const d = method.lossDenominator
  if (d === 100_000_000) return '1 / 1 亿'
  if (d === 50_000_000) return '1 / 5000 万'
  if (d === 1_000) return '1 / 1000'
  return `1 / ${d}`
}

export function formatDistance(distanceKm: number): string {
  const rounded = distanceKm >= 100 ? Math.round(distanceKm) : Math.round(distanceKm * 10) / 10
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 }).format(rounded)
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  if (s < 60) return `${s} 秒`
  const days = Math.floor(s / 86_400)
  const hours = Math.floor((s % 86_400) / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  const secs = s % 60
  const parts: string[] = []
  if (days) parts.push(`${days} 天`)
  if (hours) parts.push(`${hours} 小时`)
  if (minutes) parts.push(`${minutes} 分`)
  if (secs && !days && !hours) parts.push(`${secs} 秒`)
  return parts.join(' ') || '0 秒'
}

export interface CountdownParts {
  days: number
  hours: number
  minutes: number
  seconds: number
  hms: string
  totalSeconds: number
}

export function countdownParts(remainingMs: number): CountdownParts {
  const total = Math.max(0, Math.ceil(remainingMs / 1000))
  const days = Math.floor(total / 86_400)
  const hours = Math.floor((total % 86_400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    days,
    hours,
    minutes,
    seconds,
    hms: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
    totalSeconds: total,
  }
}

export function progressPercent(startAt: string, endAt: string, nowMs: number): number {
  const start = new Date(startAt).getTime()
  const end = new Date(endAt).getTime()
  if (end <= start) return 100
  return Math.min(100, Math.max(0, ((nowMs - start) / (end - start)) * 100))
}

export function formatUid(uid: string): string {
  return uid.length === 8 ? `${uid.slice(0, 4)} ${uid.slice(4)}` : uid
}

export function normalizeUidInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 8)
}

export function formatClock(value: string | number | Date): string {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(value))
}

export function formatDayLabel(value: string | number | Date, now = new Date()): string {
  const date = new Date(value)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const diffDays = Math.round((startOfToday - startOfDate) / 86_400_000)
  if (diffDays === 0) return '今天'
  if (diffDays === 1) return '昨天'
  if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1} 月 ${date.getDate()} 日`
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日`
}

export function formatDateTime(value: string | number | Date): string {
  return `${formatDayLabel(value)} ${formatClock(value)}`
}
