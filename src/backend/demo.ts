import type {
  AuthEvent,
  Conversation,
  DeliveryMethodId,
  FoundUser,
  FriendOverview,
  FriendRequest,
  Gender,
  Message,
  MessageState,
  MessageStatus,
  Profile,
  SaveProfileInput,
  SendMessageInput,
  SessionUser,
  PublicProfile,
} from '../lib/types'
import {
  AVATAR_PRESET_IDS,
  calculateDurationSeconds,
  deliveryDistanceKm,
  DELIVERY_METHOD_BY_ID,
  GENDERS,
  resolvedAtFromTiming,
  statusFromTiming,
} from '../lib/delivery'
import { AppError } from '../lib/errors'
import type { Backend, DemoControls } from './backend'

/**
 * In-browser demo backend. This exists so the whole app can be exercised
 * without cloud credentials (`pnpm dev:demo`) and for visual/E2E testing.
 * Production builds use Supabase; this backend makes no security claims.
 */

const DATA_KEY = 'yc-store-demo-v1'
const SESSION_KEY = 'yc-store-demo-session'
const RESET_KEY = 'yc-store-demo-reset-email'
const ARM_KEY = 'yc-store-demo-arm-loss'

interface DemoProfile {
  uid: string
  nickname: string
  gender: Gender
  avatarPreset: string
  avatarPath: string | null
  onboardedAt: string | null
  createdAt: string
  cityCode: string | null
  cityName: string | null
  cityLat: number | null
  cityLng: number | null
}

interface DemoUser {
  id: string
  email: string
  passwordHash: string
  profile: DemoProfile
}

interface DemoFriendRequest {
  id: string
  fromUserId: string
  toUserId: string
  status: 'pending' | 'declined'
  createdAt: string
  respondedAt: string | null
}

interface DemoFriendship {
  userA: string
  userB: string
  createdAt: string
}

interface DemoMessage {
  id: string
  clientToken: string
  senderId: string
  recipientId: string
  methodId: DeliveryMethodId
  distanceKm: number
  sameCity: boolean
  durationSeconds: number
  createdAt: string
  deliverAt: string
  body: string
  lossAfterSeconds: number | null
}

interface DemoState {
  version: 1
  users: DemoUser[]
  friendRequests: DemoFriendRequest[]
  friendships: DemoFriendship[]
  messages: DemoMessage[]
}

function emptyState(): DemoState {
  return { version: 1, users: [], friendRequests: [], friendships: [], messages: [] }
}

function randomId(): string {
  return crypto.randomUUID()
}

function randomFraction(): number {
  const buffer = new Uint32Array(1)
  crypto.getRandomValues(buffer)
  return buffer[0]! / 4294967296
}

function randomInt(maxExclusive: number): number {
  return Math.floor(randomFraction() * maxExclusive)
}

function randomUid(): string {
  return String(10000000 + randomInt(90000000))
}

function normalizeUid(value: string): string {
  return value.replace(/\D/g, '')
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

async function hashPassword(email: string, password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${normalizeEmail(email)}::${password}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('READ_FAILED'))
    reader.readAsDataURL(blob)
  })
}

function pairOrder(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}

function publicProfile(user: DemoUser): PublicProfile {
  return {
    id: user.id,
    uid: user.profile.uid,
    nickname: user.profile.nickname,
    gender: user.profile.gender,
    avatarPreset: user.profile.avatarPreset as PublicProfile['avatarPreset'],
    avatarPath: user.profile.avatarPath,
  }
}

function mapProfile(user: DemoUser): Profile {
  return {
    ...publicProfile(user),
    cityCode: user.profile.cityCode ?? '',
    cityName: user.profile.cityName ?? '',
    onboardedAt: user.profile.onboardedAt,
    createdAt: user.profile.createdAt,
  }
}

function messageStatus(message: DemoMessage, nowMs: number): MessageStatus {
  return statusFromTiming(
    message.createdAt,
    message.deliverAt,
    message.lossAfterSeconds,
    nowMs,
  )
}

function serializeMessage(message: DemoMessage, viewerId: string, nowMs: number): Message {
  const status = messageStatus(message, nowMs)
  const isMine = message.senderId === viewerId
  return {
    id: message.id,
    senderId: message.senderId,
    recipientId: message.recipientId,
    methodId: message.methodId,
    distanceKm: message.distanceKm,
    sameCity: message.sameCity,
    durationSeconds: message.durationSeconds,
    createdAt: message.createdAt,
    deliverAt: message.deliverAt,
    status,
    body: isMine || status === 'delivered' ? message.body : null,
    resolvedAt:
      status === 'transit'
        ? null
        : resolvedAtFromTiming(message.createdAt, message.deliverAt, message.lossAfterSeconds),
  }
}

function isArmed(): boolean {
  try {
    return window.localStorage.getItem(ARM_KEY) === '1'
  } catch {
    return false
  }
}

export function createDemoBackend(): Backend {
  const authListeners = new Set<(event: AuthEvent) => void>()
  const changeListeners = new Set<() => void>()

  function readState(): DemoState {
    try {
      const raw = window.localStorage.getItem(DATA_KEY)
      if (!raw) return emptyState()
      const parsed = JSON.parse(raw) as DemoState
      if (parsed.version !== 1) return emptyState()
      return parsed
    } catch {
      return emptyState()
    }
  }

  function writeState(state: DemoState): void {
    window.localStorage.setItem(DATA_KEY, JSON.stringify(state))
  }

  function emitChange(): void {
    for (const listener of [...changeListeners]) {
      try {
        listener()
      } catch (error) {
        console.error(error)
      }
    }
  }

  function mutate<T>(change: (state: DemoState) => T): T {
    const state = readState()
    const result = change(state)
    writeState(state)
    emitChange()
    return result
  }

  function emitAuth(type: AuthEvent['type'], session: SessionUser | null): void {
    for (const listener of [...authListeners]) {
      try {
        listener({ type, session })
      } catch (error) {
        console.error(error)
      }
    }
  }

  function sessionUser(): SessionUser | null {
    const id = window.sessionStorage.getItem(SESSION_KEY)
    if (!id) return null
    const user = readState().users.find((candidate) => candidate.id === id)
    return user ? { id: user.id, email: user.email } : null
  }

  function meFrom(state: DemoState): DemoUser {
    const id = window.sessionStorage.getItem(SESSION_KEY)
    const user = state.users.find((candidate) => candidate.id === id)
    if (!user) throw new AppError('AUTH_REQUIRED')
    return user
  }

  function findUser(state: DemoState, id: string): DemoUser {
    const user = state.users.find((candidate) => candidate.id === id)
    if (!user) throw new AppError('USER_NOT_FOUND')
    return user
  }

  function assertEmail(email: string): string {
    const normalized = normalizeEmail(email)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new AppError('INVALID_EMAIL')
    return normalized
  }

  function assertPassword(password: string): void {
    if (password.length < 8) throw new AppError('WEAK_PASSWORD')
  }

  function areFriends(state: DemoState, a: string, b: string): boolean {
    const [low, high] = pairOrder(a, b)
    return state.friendships.some((f) => f.userA === low && f.userB === high)
  }

  function requireFriends(state: DemoState, a: string, b: string): void {
    if (!areFriends(state, a, b)) throw new AppError('NOT_FRIENDS')
  }

  function addFriendship(state: DemoState, a: string, b: string): void {
    const [low, high] = pairOrder(a, b)
    if (state.friendships.some((f) => f.userA === low && f.userB === high)) return
    state.friendships.push({ userA: low, userB: high, createdAt: new Date().toISOString() })
  }

  const lookupLog = new Map<string, number[]>()

  function getFriendRequestJson(request: DemoFriendRequest, user: DemoUser): FriendRequest {
    return {
      id: request.id,
      direction: request.toUserId === user.id ? 'incoming' : 'outgoing',
      other: publicProfile(user),
      createdAt: request.createdAt,
    }
  }

  function getAvatarUrl(path: string | null): string | null {
    if (!path) return null
    return path
  }

  const demo: DemoControls = {
    armNextLoss() {
      window.localStorage.setItem(ARM_KEY, '1')
      emitChange()
    },
    isNextLossArmed: isArmed,
    resetAllData() {
      window.localStorage.removeItem(DATA_KEY)
      window.localStorage.removeItem(ARM_KEY)
      window.sessionStorage.removeItem(SESSION_KEY)
      window.sessionStorage.removeItem(RESET_KEY)
      emitChange()
      emitAuth('SIGNED_OUT', null)
    },
  }

  window.addEventListener('storage', (event) => {
    if (event.key === DATA_KEY || event.key === ARM_KEY) emitChange()
  })

  return {
    kind: 'demo',
    demo,
    auth: {
      async getSession() {
        return sessionUser()
      },
      async signUp(email, password) {
        const normalized = assertEmail(email)
        assertPassword(password)
        const passwordHash = await hashPassword(normalized, password)
        const existing = readState().users.find((user) => user.email === normalized)
        if (existing) throw new AppError('EMAIL_EXISTS')
        const now = new Date().toISOString()
        let id = ''
        const state = readState()
        do {
          id = randomId()
        } while (state.users.some((user) => user.id === id))
        let uid = ''
        do {
          uid = randomUid()
        } while (state.users.some((user) => user.profile.uid === uid))
        state.users.push({
          id,
          email: normalized,
          passwordHash,
          profile: {
            uid,
            nickname: '新朋友',
            gender: 'secret',
            avatarPreset: 'cat',
            avatarPath: null,
            onboardedAt: null,
            createdAt: now,
            cityCode: null,
            cityName: null,
            cityLat: null,
            cityLng: null,
          },
        })
        // Re-read just before writing to reduce lost updates between tabs.
        const fresh = readState()
        if (fresh.users.some((user) => user.id === id || user.email === normalized)) {
          throw new AppError('EMAIL_EXISTS')
        }
        fresh.users.push(state.users[state.users.length - 1]!)
        writeState(fresh)
        window.sessionStorage.setItem(SESSION_KEY, id)
        const session: SessionUser = { id, email: normalized }
        emitAuth('SIGNED_IN', session)
        emitChange()
        return { session, needsEmailConfirmation: false }
      },
      async resendConfirmation() {
        // There are no real emails in local demo mode.
      },
      async signIn(email, password) {
        const normalized = normalizeEmail(email)
        const state = readState()
        const user = state.users.find((candidate) => candidate.email === normalized)
        const hash = await hashPassword(normalized, password)
        if (!user || user.passwordHash !== hash) throw new AppError('INVALID_CREDENTIALS')
        window.sessionStorage.setItem(SESSION_KEY, user.id)
        const session: SessionUser = { id: user.id, email: user.email }
        emitAuth('SIGNED_IN', session)
        return session
      },
      async signOut() {
        window.sessionStorage.removeItem(SESSION_KEY)
        emitAuth('SIGNED_OUT', null)
      },
      async requestPasswordReset(email) {
        const normalized = normalizeEmail(email)
        // Keep the same generic response even if no account exists.
        if (readState().users.some((user) => user.email === normalized)) {
          window.sessionStorage.setItem(RESET_KEY, normalized)
          queueMicrotask(() => emitAuth('PASSWORD_RECOVERY', null))
        }
      },
      async updatePassword(password) {
        assertPassword(password)
        const resetEmail = window.sessionStorage.getItem(RESET_KEY)
        const sessionId = window.sessionStorage.getItem(SESSION_KEY)
        const state = readState()
        const user = resetEmail
          ? state.users.find((candidate) => candidate.email === resetEmail)
          : state.users.find((candidate) => candidate.id === sessionId)
        if (!user) throw new AppError('AUTH_REQUIRED')
        const newHash = await hashPassword(user.email, password)
        mutate((fresh) => {
          const target = fresh.users.find((candidate) => candidate.id === user.id)
          if (!target) throw new AppError('AUTH_REQUIRED')
          target.passwordHash = newHash
        })
        window.sessionStorage.removeItem(RESET_KEY)
        window.sessionStorage.setItem(SESSION_KEY, user.id)
        const session: SessionUser = { id: user.id, email: user.email }
        emitAuth('SIGNED_IN', session)
        return session
      },
      onAuthStateChange(callback) {
        authListeners.add(callback)
        queueMicrotask(() => callback({ type: 'INITIAL_SESSION', session: sessionUser() }))
        return () => authListeners.delete(callback)
      },
    },
    async getMe() {
      const state = readState()
      const id = window.sessionStorage.getItem(SESSION_KEY)
      const user = state.users.find((candidate) => candidate.id === id)
      return user ? mapProfile(user) : null
    },
    async getServerNow() {
      return Date.now()
    },
    async saveProfile(input: SaveProfileInput) {
      const nickname = input.nickname.trim()
      const state = readState()
      const user = meFrom(state)
      if (nickname.length < 1 || nickname.length > 20) throw new AppError('INVALID_NICKNAME')
      if (!GENDERS.includes(input.gender)) throw new AppError('INVALID_GENDER')
      if (!AVATAR_PRESET_IDS.includes(input.avatarPreset)) throw new AppError('INVALID_AVATAR')
      if (input.avatarPath !== null && !input.avatarPath.startsWith('data:image/')) {
        throw new AppError('INVALID_AVATAR')
      }
      if (!/^[0-9]{6}$/.test(input.cityCode)) throw new AppError('INVALID_CITY')
      if (!input.cityName.trim() || input.cityName.length > 30) throw new AppError('INVALID_CITY')
      if (!Number.isFinite(input.cityLat) || !Number.isFinite(input.cityLng)) {
        throw new AppError('INVALID_CITY')
      }
      user.profile.nickname = nickname
      user.profile.gender = input.gender
      user.profile.avatarPreset = input.avatarPreset
      user.profile.avatarPath = input.avatarPath
      user.profile.cityCode = input.cityCode
      user.profile.cityName = input.cityName.trim()
      user.profile.cityLat = input.cityLat
      user.profile.cityLng = input.cityLng
      user.profile.onboardedAt ??= new Date().toISOString()
      writeState(state)
      emitChange()
      return mapProfile(user)
    },
    async uploadAvatar(blob) {
      const state = readState()
      meFrom(state)
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)) {
        throw new AppError('AVATAR_UNSUPPORTED')
      }
      if (blob.size > 1024 * 1024) throw new AppError('AVATAR_TOO_LARGE')
      return blobToDataUrl(blob)
    },
    async deleteAvatar() {
      // Data URLs have no separate object to delete.
    },
    getAvatarUrl,
    async findUserByUid(uid) {
      const state = readState()
      const me = meFrom(state)
      const normalized = normalizeUid(uid)
      if (!/^[1-9][0-9]{7}$/.test(normalized)) throw new AppError('INVALID_UID')

      const now = Date.now()
      const recent = (lookupLog.get(me.id) ?? []).filter((t) => t > now - 60_000)
      if (recent.length >= 30) throw new AppError('RATE_LIMITED')
      recent.push(now)
      lookupLog.set(me.id, recent)

      const target = state.users.find((user) => user.profile.uid === normalized)
      if (!target) return null
      let relation: FoundUser['relation'] = 'none'
      let requestId: string | null = null
      if (target.id === me.id) {
        relation = 'self'
      } else if (areFriends(state, me.id, target.id)) {
        relation = 'friends'
      } else {
        const outgoing = state.friendRequests.find(
          (request) =>
            request.fromUserId === me.id &&
            request.toUserId === target.id &&
            request.status === 'pending',
        )
        const incoming = state.friendRequests.find(
          (request) =>
            request.fromUserId === target.id &&
            request.toUserId === me.id &&
            request.status === 'pending',
        )
        if (outgoing) {
          relation = 'outgoing'
          requestId = outgoing.id
        } else if (incoming) {
          relation = 'incoming'
          requestId = incoming.id
        }
      }
      return { ...publicProfile(target), relation, requestId }
    },
    async sendFriendRequest(uid) {
      const normalized = normalizeUid(uid)
      if (!/^[1-9][0-9]{7}$/.test(normalized)) throw new AppError('INVALID_UID')
      return mutate((state) => {
        const me = meFrom(state)
        const target = state.users.find((user) => user.profile.uid === normalized)
        if (!target) throw new AppError('USER_NOT_FOUND')
        if (target.id === me.id) throw new AppError('CANNOT_ADD_SELF')
        if (areFriends(state, me.id, target.id)) throw new AppError('ALREADY_FRIENDS')
        if (
          state.friendRequests.some(
            (request) =>
              request.fromUserId === me.id &&
              request.toUserId === target.id &&
              request.status === 'pending',
          )
        ) {
          throw new AppError('REQUEST_ALREADY_SENT')
        }
        const incoming = state.friendRequests.find(
          (request) =>
            request.fromUserId === target.id &&
            request.toUserId === me.id &&
            request.status === 'pending',
        )
        if (incoming) {
          state.friendRequests = state.friendRequests.filter((request) => request.id !== incoming.id)
          addFriendship(state, me.id, target.id)
          return { status: 'friends' as const, requestId: null }
        }
        let existing = state.friendRequests.find(
          (request) => request.fromUserId === me.id && request.toUserId === target.id,
        )
        if (!existing) {
          existing = {
            id: randomId(),
            fromUserId: me.id,
            toUserId: target.id,
            status: 'pending',
            createdAt: new Date().toISOString(),
            respondedAt: null,
          }
          state.friendRequests.push(existing)
        } else {
          existing.status = 'pending'
          existing.createdAt = new Date().toISOString()
          existing.respondedAt = null
        }
        return { status: 'pending' as const, requestId: existing.id }
      })
    },
    async respondFriendRequest(requestId, accept) {
      return mutate((state) => {
        const me = meFrom(state)
        const request = state.friendRequests.find((item) => item.id === requestId)
        if (!request || request.toUserId !== me.id) throw new AppError('REQUEST_NOT_FOUND')
        if (request.status !== 'pending') throw new AppError('REQUEST_NOT_PENDING')
        if (accept) {
          addFriendship(state, request.fromUserId, me.id)
          state.friendRequests = state.friendRequests.filter((item) => item.id !== requestId)
          return { status: 'accepted' as const }
        }
        request.status = 'declined'
        request.respondedAt = new Date().toISOString()
        return { status: 'declined' as const }
      })
    },
    async cancelFriendRequest(requestId) {
      mutate((state) => {
        const me = meFrom(state)
        const before = state.friendRequests.length
        state.friendRequests = state.friendRequests.filter(
          (request) =>
            !(
              request.id === requestId &&
              request.fromUserId === me.id &&
              request.status === 'pending'
            ),
        )
        if (state.friendRequests.length === before) throw new AppError('REQUEST_NOT_FOUND')
      })
    },
    async removeFriend(friendId) {
      mutate((state) => {
        const me = meFrom(state)
        const before = state.friendships.length
        state.friendships = state.friendships.filter((friendship) => {
          const [low, high] = pairOrder(me.id, friendId)
          return !(friendship.userA === low && friendship.userB === high)
        })
        if (state.friendships.length === before) throw new AppError('NOT_FRIENDS')
      })
    },
    async getFriendOverview() {
      const state = readState()
      const me = meFrom(state)
      const now = Date.now()
      const friends = state.friendships
        .filter((friendship) => friendship.userA === me.id || friendship.userB === me.id)
        .map((friendship) => {
          const otherId = friendship.userA === me.id ? friendship.userB : friendship.userA
          const other = findUser(state, otherId)
          const last = [...state.messages]
            .filter(
              (message) =>
                (message.senderId === me.id && message.recipientId === otherId) ||
                (message.senderId === otherId && message.recipientId === me.id),
            )
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
                b.id.localeCompare(a.id),
            )[0]
          let lastMessage: FriendOverview['friends'][number]['lastMessage'] = null
          if (last) {
            const status = messageStatus(last, now)
            const method = DELIVERY_METHOD_BY_ID[last.methodId]
            let preview: string
            if (status === 'lost') {
              preview = last.senderId === me.id ? '你寄出的信在路上丢失了' : '有一封信在路上丢失了'
            } else if (status === 'delivered') {
              preview = last.body.replace(/\s+/g, ' ').slice(0, 32)
            } else {
              preview = last.senderId === me.id ? '正在路上…' : `有一封${method.name}信件正在路上…`
            }
            lastMessage = {
              id: last.id,
              methodId: last.methodId,
              status,
              createdAt: last.createdAt,
              preview,
            }
          }
          return {
            ...publicProfile(other),
            friendsSince: friendship.createdAt,
            lastMessage,
          }
        })
        .sort((a, b) => {
          const aTime = new Date(a.lastMessage?.createdAt ?? a.friendsSince).getTime()
          const bTime = new Date(b.lastMessage?.createdAt ?? b.friendsSince).getTime()
          return bTime - aTime || a.uid.localeCompare(b.uid)
        })

      const incomingRequests = state.friendRequests
        .filter((request) => request.toUserId === me.id && request.status === 'pending')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((request) => getFriendRequestJson(request, findUser(state, request.fromUserId)))
      const outgoingRequests = state.friendRequests
        .filter((request) => request.fromUserId === me.id && request.status === 'pending')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((request) => getFriendRequestJson(request, findUser(state, request.toUserId)))

      return { friends, incomingRequests, outgoingRequests }
    },
    async getConversation(friendId, before = null, limit = 40) {
      const state = readState()
      const me = meFrom(state)
      requireFriends(state, me.id, friendId)
      const friend = findUser(state, friendId)
      if (
        me.profile.cityCode === null ||
        me.profile.cityLat === null ||
        me.profile.cityLng === null ||
        friend.profile.cityCode === null ||
        friend.profile.cityLat === null ||
        friend.profile.cityLng === null
      ) {
        throw new AppError('CITY_REQUIRED')
      }
      const distanceKm = deliveryDistanceKm(
        { code: me.profile.cityCode, lat: me.profile.cityLat, lng: me.profile.cityLng },
        {
          code: friend.profile.cityCode,
          lat: friend.profile.cityLat,
          lng: friend.profile.cityLng,
        },
      )
      const sameCity = me.profile.cityCode === friend.profile.cityCode
      const pageSize = Math.min(Math.max(limit, 1), 100)
      const beforeMs = before ? new Date(before).getTime() : null
      const all = state.messages
        .filter(
          (message) =>
            (message.senderId === me.id && message.recipientId === friendId) ||
            (message.senderId === friendId && message.recipientId === me.id),
        )
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
            b.id.localeCompare(a.id),
        )
      const filtered = beforeMs === null ? all : all.filter((m) => new Date(m.createdAt).getTime() < beforeMs)
      const page = filtered.slice(0, pageSize)
      const oldest = page[page.length - 1]
      const hasMore =
        oldest !== undefined && all.some((m) => new Date(m.createdAt).getTime() < new Date(oldest.createdAt).getTime())
      const now = Date.now()
      return {
        friend: publicProfile(friend),
        distanceKm,
        sameCity,
        messages: page.slice().reverse().map((message) => serializeMessage(message, me.id, now)),
        hasMore,
      } satisfies Conversation
    },
    async sendMessage(input: SendMessageInput) {
      const state = readState()
      const me = meFrom(state)
      const body = input.body.trim()
      if (body.length < 1) throw new AppError('MESSAGE_EMPTY')
      if (body.length > 1000) throw new AppError('MESSAGE_TOO_LONG')
      requireFriends(state, me.id, input.recipientId)
      const method = DELIVERY_METHOD_BY_ID[input.methodId]
      if (!method) throw new AppError('INVALID_METHOD')
      const existing = state.messages.find(
        (message) => message.senderId === me.id && message.clientToken === input.clientToken,
      )
      if (existing) return serializeMessage(existing, me.id, Date.now())
      const friend = findUser(state, input.recipientId)
      if (
        me.profile.cityCode === null ||
        me.profile.cityLat === null ||
        me.profile.cityLng === null ||
        friend.profile.cityCode === null ||
        friend.profile.cityLat === null ||
        friend.profile.cityLng === null
      ) {
        throw new AppError('CITY_REQUIRED')
      }
      const distanceKm = deliveryDistanceKm(
        { code: me.profile.cityCode, lat: me.profile.cityLat, lng: me.profile.cityLng },
        { code: friend.profile.cityCode, lat: friend.profile.cityLat, lng: friend.profile.cityLng },
      )
      const sameCity = me.profile.cityCode === friend.profile.cityCode
      const durationSeconds = calculateDurationSeconds(distanceKm, input.methodId)

      const forcedLoss = isArmed()
      if (forcedLoss) window.localStorage.removeItem(ARM_KEY)
      const lost = forcedLoss || randomFraction() < method.lossRate
      const lossAfterSeconds = lost ? randomInt(durationSeconds) : null
      const now = Date.now()
      const createdAt = new Date(now).toISOString()
      const deliverAt = new Date(now + durationSeconds * 1000).toISOString()
      const message: DemoMessage = {
        id: randomId(),
        clientToken: input.clientToken,
        senderId: me.id,
        recipientId: input.recipientId,
        methodId: input.methodId,
        distanceKm,
        sameCity,
        durationSeconds,
        createdAt,
        deliverAt,
        body,
        lossAfterSeconds,
      }
      state.messages.push(message)
      writeState(state)
      emitChange()
      return serializeMessage(message, me.id, Date.now())
    },
    async getMessageStates(ids) {
      const state = readState()
      const me = meFrom(state)
      const wanted = new Set(ids)
      const now = Date.now()
      return state.messages
        .filter(
          (message) =>
            wanted.has(message.id) &&
            (message.senderId === me.id || message.recipientId === me.id),
        )
        .map((message) => {
          const full = serializeMessage(message, me.id, now)
          return {
            id: full.id,
            status: full.status,
            body: full.body,
            resolvedAt: full.resolvedAt,
          } satisfies MessageState
        })
    },
    subscribeMessages(_userId, onChange) {
      changeListeners.add(onChange)
      return () => changeListeners.delete(onChange)
    },
  }
}
