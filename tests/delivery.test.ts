import { describe, expect, it } from 'vitest'
import {
  AVATAR_PRESETS,
  calculateDurationSeconds,
  countdownParts,
  DELIVERY_METHODS,
  deliveryDistanceKm,
  formatDistance,
  formatDuration,
  formatLossRate,
  formatUid,
  haversineKm,
  normalizeUidInput,
  progressPercent,
  SAME_CITY_DISTANCE_KM,
  statusFromTiming,
} from '../src/lib/delivery'

const at = (hour: number) => `2026-12-25T${String(hour).padStart(2, '0')}:00:00.000Z`

describe('delivery methods', () => {
  it('contains the agreed eight methods in order', () => {
    expect(DELIVERY_METHODS.map((method) => method.id)).toEqual([
      'walk',
      'pigeon',
      'horse',
      'motorcycle',
      'car',
      'train',
      'plane',
      'internet',
    ])
  })

  it('uses the agreed speeds and exact loss probabilities', () => {
    const byId = Object.fromEntries(DELIVERY_METHODS.map((method) => [method.id, method]))
    expect(byId.walk!.speedKmh).toBe(5)
    expect(byId.pigeon!.speedKmh).toBe(70)
    expect(byId.horse!.speedKmh).toBe(20)
    expect(byId.motorcycle!.speedKmh).toBe(80)
    expect(byId.car!.speedKmh).toBe(120)
    expect(byId.train!.speedKmh).toBe(300)
    expect(byId.plane!.speedKmh).toBe(800)
    expect(byId.internet!.minSeconds).toBe(3)

    expect(byId.walk!.lossRate).toBe(1 / 1000)
    expect(byId.pigeon!.lossRate).toBe(1 / 100)
    expect(byId.horse!.lossRate).toBe(1 / 1000)
    for (const id of ['motorcycle', 'car', 'train', 'plane'] as const) {
      expect(byId[id]!.lossRate).toBe(1 / 50_000_000)
    }
    expect(byId.internet!.lossRate).toBe(1 / 100_000_000)
  })

  it('shows friendly probability and UID strings', () => {
    const byId = Object.fromEntries(DELIVERY_METHODS.map((method) => [method.id, method]))
    expect(formatLossRate(byId.walk!)).toBe('1 / 1000')
    expect(formatLossRate(byId.pigeon!)).toBe('1 / 100')
    expect(formatLossRate(byId.car!)).toBe('1 / 5000 万')
    expect(formatLossRate(byId.internet!)).toBe('1 / 1 亿')
    expect(formatUid('12345678')).toBe('1234 5678')
    expect(normalizeUidInput('12a34-56789')).toBe('12345678')
    expect(AVATAR_PRESETS).toHaveLength(8)
  })
})

describe('travel time formula', () => {
  it('matches the 100 km by car example (50 minutes)', () => {
    expect(calculateDurationSeconds(100, 'car')).toBe(3000)
    expect(formatDuration(3000)).toBe('50 分')
  })

  it('rounds up to whole seconds for every mode', () => {
    expect(calculateDurationSeconds(100, 'walk')).toBe(72_000)
    expect(calculateDurationSeconds(100, 'pigeon')).toBe(5_143)
    expect(calculateDurationSeconds(100, 'horse')).toBe(18_000)
    expect(calculateDurationSeconds(100, 'motorcycle')).toBe(4_500)
    expect(calculateDurationSeconds(100, 'train')).toBe(1_200)
    expect(calculateDurationSeconds(100, 'plane')).toBe(450)
    expect(formatDuration(calculateDurationSeconds(100, 'walk'))).toBe('20 小时')
    expect(formatDuration(calculateDurationSeconds(100, 'plane'))).toBe('7 分 30 秒')
  })

  it('uses light speed with the agreed 3 second display floor for Internet', () => {
    expect(calculateDurationSeconds(0, 'internet')).toBe(3)
    expect(calculateDurationSeconds(100, 'internet')).toBe(3)
    expect(calculateDurationSeconds(20_000, 'internet')).toBe(3)
  })

  it('uses a 10 km placeholder for same-city pairs and a spherical distance between cities', () => {
    const beijing = { code: '110000', lat: 40.2481, lng: 116.63287 }
    const shanghai = { code: '310000', lat: 31.09957, lng: 121.39033 }
    expect(deliveryDistanceKm(beijing, { ...beijing })).toBe(SAME_CITY_DISTANCE_KM)
    const distance = deliveryDistanceKm(beijing, shanghai)
    expect(distance).toBeGreaterThan(1050)
    expect(distance).toBeLessThan(1150)
    expect(distance).toBeCloseTo(haversineKm(beijing, shanghai), 2)
  })
})

describe('status, countdown and formatting', () => {
  it('derives transit, lost and delivered purely from server timestamps', () => {
    const created = new Date('2026-12-25T10:00:00.000Z')
    const due = new Date(created.getTime() + 10_000)
    expect(statusFromTiming(created, due, null, created.getTime())).toBe('transit')
    expect(statusFromTiming(created, due, null, created.getTime() + 9_999)).toBe('transit')
    expect(statusFromTiming(created, due, null, due.getTime())).toBe('delivered')
    expect(statusFromTiming(created, due, 4, created.getTime() + 3_999)).toBe('transit')
    expect(statusFromTiming(created, due, 4, created.getTime() + 4_000)).toBe('lost')
    expect(statusFromTiming(created, due, 4, due.getTime() + 100_000)).toBe('lost')
    expect(statusFromTiming(created, due, 0, created.getTime())).toBe('lost')
  })

  it('formats countdowns, including days for slow modes', () => {
    const parts = countdownParts(90_061_000)
    expect(parts.days).toBe(1)
    expect(parts.hours).toBe(1)
    expect(parts.minutes).toBe(1)
    expect(parts.seconds).toBe(1)
    expect(parts.hms).toBe('01:01:01')
    expect(countdownParts(-1).totalSeconds).toBe(0)
    expect(countdownParts(999).hms).toBe('00:00:01')
  })

  it('formats distance, duration and progress', () => {
    expect(formatDistance(1104.1)).toBe('1,104')
    expect(formatDistance(9.25)).toBe('9.3')
    expect(formatDistance(9.24)).toBe('9.2')
    expect(formatDuration(86_400 + 3_600 + 60 + 5)).toBe('1 天 1 小时 1 分')
    // Once hours are involved the ETA is deliberately shown to the minute.
    expect(formatDuration(3_661)).toBe('1 小时 1 分')
    expect(formatDuration(125)).toBe('2 分 5 秒')
    expect(progressPercent(at(10), at(12), new Date(at(11)).getTime())).toBe(50)
    expect(progressPercent(at(10), at(12), new Date(at(11)).getTime() - 3_600_000)).toBe(0)
    expect(progressPercent(at(10), at(12), new Date(at(13)).getTime())).toBe(100)
    expect(progressPercent(at(10), at(10), new Date(at(10)).getTime())).toBe(100)
  })
})
