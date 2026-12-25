import { createClient, type AuthError, type Session } from '@supabase/supabase-js'
import type {
  AuthEvent,
  AuthEventType,
  Conversation,
  FoundUser,
  FriendOverview,
  Message,
  MessageState,
  Profile,
  SaveProfileInput,
  SendMessageInput,
  SessionUser,
} from '../lib/types'
import { asAppError, AppError } from '../lib/errors'
import type { Backend } from './backend'

function toSession(session: Session | null): SessionUser | null {
  if (!session?.user) return null
  return { id: session.user.id, email: session.user.email ?? null }
}

const EVENT_MAP: Partial<Record<string, AuthEventType>> = {
  INITIAL_SESSION: 'INITIAL_SESSION',
  SIGNED_IN: 'SIGNED_IN',
  SIGNED_OUT: 'SIGNED_OUT',
  USER_UPDATED: 'USER_UPDATED',
  PASSWORD_RECOVERY: 'PASSWORD_RECOVERY',
}

export function createSupabaseBackend(url: string, anonKey: string): Backend {
  const supabase = createClient(url, anonKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })

  /** Always return to the app's base path (hash routing stays untouched). */
  function siteUrl(): string {
    return `${window.location.origin}${window.location.pathname}`
  }

  function checkAuthError(error: AuthError | null): void {
    if (error) throw asAppError(error)
  }

  async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await supabase.rpc(fn, args)
    if (error) throw asAppError(error)
    return data as T
  }

  async function uploadAvatar(blob: Blob): Promise<string> {
    const { data, error } = await supabase.auth.getUser()
    if (error || !data.user) throw new AppError('AUTH_REQUIRED')
    const path = `${data.user.id}/avatar-${Date.now()}.webp`
    const upload = await supabase.storage.from('avatars').upload(path, blob, {
      upsert: true,
      contentType: blob.type || 'image/webp',
      cacheControl: '3600',
    })
    if (upload.error) {
      console.error('Avatar upload failed:', upload.error)
      throw new AppError('AVATAR_UPLOAD_FAILED', upload.error.message)
    }
    return path
  }

  return {
    kind: 'supabase',
    demo: null,
    auth: {
      async getSession() {
        const { data, error } = await supabase.auth.getSession()
        checkAuthError(error)
        return toSession(data.session)
      },
      async signUp(email, password) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: siteUrl() },
        })
        checkAuthError(error)
        // Supabase hides existing accounts by returning a user with no identities.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return { session: null, needsEmailConfirmation: true }
        }
        return { session: toSession(data.session), needsEmailConfirmation: !data.session }
      },
      async resendConfirmation(email) {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email,
          options: { emailRedirectTo: siteUrl() },
        })
        checkAuthError(error)
      },
      async signIn(email, password) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password })
        checkAuthError(error)
        const session = toSession(data.session)
        if (!session) throw new AppError('AUTH_REQUIRED')
        return session
      },
      async signOut() {
        const { error } = await supabase.auth.signOut()
        checkAuthError(error)
      },
      async requestPasswordReset(email) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: siteUrl(),
        })
        checkAuthError(error)
      },
      async updatePassword(password) {
        const { error } = await supabase.auth.updateUser({ password })
        checkAuthError(error)
        const { data } = await supabase.auth.getSession()
        return toSession(data.session)
      },
      onAuthStateChange(callback) {
        const { data } = supabase.auth.onAuthStateChange((event, session) => {
          const type = EVENT_MAP[event]
          if (!type) return
          const mapped: AuthEvent = { type, session: toSession(session) }
          // Do not await supabase calls inside this callback; supabase-js asks
          // callers to hand off async work (the provider handles that).
          callback(mapped)
        })
        return () => data.subscription.unsubscribe()
      },
    },
    async getMe() {
      return rpc<Profile | null>('get_me')
    },
    async getServerNow() {
      const serverNow = await rpc<string>('get_server_time')
      return new Date(serverNow).getTime()
    },
    async saveProfile(input: SaveProfileInput) {
      return rpc<Profile>('save_profile', {
        p_nickname: input.nickname,
        p_gender: input.gender,
        p_avatar_preset: input.avatarPreset,
        p_avatar_path: input.avatarPath,
        p_city_code: input.cityCode,
        p_city_name: input.cityName,
        p_city_lat: input.cityLat,
        p_city_lng: input.cityLng,
      })
    },
    uploadAvatar,
    async deleteAvatar(path) {
      if (!path || path.startsWith('data:')) return
      const { error } = await supabase.storage.from('avatars').remove([path])
      if (error) console.warn('Could not remove old avatar:', error.message)
    },
    getAvatarUrl(path) {
      if (!path) return null
      if (path.startsWith('data:') || path.startsWith('blob:')) return path
      return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
    },
    async findUserByUid(uid) {
      return rpc<FoundUser | null>('find_user_by_uid', { p_uid: uid })
    },
    async sendFriendRequest(uid) {
      return rpc<{ status: 'pending' | 'friends'; requestId: string | null }>(
        'send_friend_request',
        { p_target_uid: uid },
      )
    },
    async respondFriendRequest(requestId, accept) {
      return rpc<{ status: 'accepted' | 'declined' }>('respond_friend_request', {
        p_request_id: requestId,
        p_accept: accept,
      })
    },
    async cancelFriendRequest(requestId) {
      await rpc('cancel_friend_request', { p_request_id: requestId })
    },
    async removeFriend(friendId) {
      await rpc('remove_friend', { p_friend_id: friendId })
    },
    async getFriendOverview() {
      return rpc<FriendOverview>('get_friend_overview')
    },
    async getConversation(friendId, before = null, limit = 40) {
      return rpc<Conversation>('get_conversation', {
        p_friend_id: friendId,
        p_before: before,
        p_limit: limit,
      })
    },
    async sendMessage(input: SendMessageInput) {
      return rpc<Message>('send_message', {
        p_recipient_id: input.recipientId,
        p_body: input.body,
        p_method_id: input.methodId,
        p_client_token: input.clientToken,
      })
    },
    async getMessageStates(ids: string[]) {
      if (ids.length === 0) return []
      return rpc<MessageState[]>('get_message_states', { p_ids: ids })
    },
    subscribeMessages(userId, onChange) {
      const channel = supabase
        .channel(`store-messages-${crypto.randomUUID()}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `recipient_id=eq.${userId}`,
          },
          () => onChange(),
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'messages',
            filter: `sender_id=eq.${userId}`,
          },
          () => onChange(),
        )
        .subscribe()

      return () => {
        void supabase.removeChannel(channel)
      }
    },
  }
}
