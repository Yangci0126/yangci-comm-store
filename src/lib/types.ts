export type Gender = 'male' | 'female' | 'other' | 'secret'

export type AvatarPresetId = 'cat' | 'bunny' | 'bear' | 'frog' | 'chick' | 'pigeon' | 'dog' | 'fox'

export type DeliveryMethodId =
  | 'walk'
  | 'pigeon'
  | 'horse'
  | 'motorcycle'
  | 'car'
  | 'train'
  | 'plane'
  | 'internet'

export type MessageStatus = 'transit' | 'delivered' | 'lost'

export type Relation = 'none' | 'friends' | 'outgoing' | 'incoming' | 'self'

export interface PublicProfile {
  id: string
  uid: string
  nickname: string
  gender: Gender
  avatarPreset: AvatarPresetId
  avatarPath: string | null
}

export interface Profile extends PublicProfile {
  cityCode: string
  cityName: string
  onboardedAt: string | null
  createdAt: string
}

export interface FoundUser extends PublicProfile {
  relation: Relation
  requestId: string | null
}

export interface MessageSummary {
  id: string
  methodId: DeliveryMethodId
  status: MessageStatus
  createdAt: string
  preview: string
}

export interface Friend extends PublicProfile {
  friendsSince: string
  lastMessage: MessageSummary | null
}

export interface FriendRequest {
  id: string
  direction: 'incoming' | 'outgoing'
  other: PublicProfile
  createdAt: string
}

export interface FriendOverview {
  friends: Friend[]
  incomingRequests: FriendRequest[]
  outgoingRequests: FriendRequest[]
}

export interface Message {
  id: string
  senderId: string
  recipientId: string
  methodId: DeliveryMethodId
  distanceKm: number
  sameCity: boolean
  durationSeconds: number
  createdAt: string
  deliverAt: string
  status: MessageStatus
  body: string | null
  resolvedAt: string | null
}

export interface MessageState {
  id: string
  status: MessageStatus
  body: string | null
  resolvedAt: string | null
}

export interface Conversation {
  friend: PublicProfile
  distanceKm: number
  sameCity: boolean
  messages: Message[]
  hasMore: boolean
}

export interface SaveProfileInput {
  nickname: string
  gender: Gender
  avatarPreset: AvatarPresetId
  avatarPath: string | null
  cityCode: string
  cityName: string
  cityLat: number
  cityLng: number
}

export interface SendMessageInput {
  recipientId: string
  body: string
  methodId: DeliveryMethodId
  clientToken: string
}

export interface SessionUser {
  id: string
  email: string | null
}

export type AuthEventType =
  | 'INITIAL_SESSION'
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'USER_UPDATED'
  | 'PASSWORD_RECOVERY'

export interface AuthEvent {
  type: AuthEventType
  session: SessionUser | null
}

export type BackendKind = 'supabase' | 'demo'
