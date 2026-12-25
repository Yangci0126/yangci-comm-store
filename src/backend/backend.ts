import type {
  AuthEvent,
  BackendKind,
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

export interface SignUpResult {
  session: SessionUser | null
  needsEmailConfirmation: boolean
}

export interface DemoControls {
  /** Arms the next send in this local demo so it is guaranteed to be lost. */
  armNextLoss(): void
  isNextLossArmed(): boolean
  resetAllData(): void
}

export interface AuthApi {
  getSession(): Promise<SessionUser | null>
  signUp(email: string, password: string): Promise<SignUpResult>
  resendConfirmation(email: string): Promise<void>
  signIn(email: string, password: string): Promise<SessionUser>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<SessionUser | null>
  onAuthStateChange(callback: (event: AuthEvent) => void): () => void
}

export interface Backend {
  kind: BackendKind
  auth: AuthApi
  getMe(): Promise<Profile | null>
  getServerNow(): Promise<number>
  saveProfile(input: SaveProfileInput): Promise<Profile>
  uploadAvatar(blob: Blob): Promise<string>
  deleteAvatar(path: string): Promise<void>
  getAvatarUrl(path: string | null): string | null
  findUserByUid(uid: string): Promise<FoundUser | null>
  sendFriendRequest(uid: string): Promise<{ status: 'pending' | 'friends'; requestId: string | null }>
  respondFriendRequest(requestId: string, accept: boolean): Promise<{ status: 'accepted' | 'declined' }>
  cancelFriendRequest(requestId: string): Promise<void>
  removeFriend(friendId: string): Promise<void>
  getFriendOverview(): Promise<FriendOverview>
  getConversation(friendId: string, before?: string | null, limit?: number): Promise<Conversation>
  sendMessage(input: SendMessageInput): Promise<Message>
  getMessageStates(ids: string[]): Promise<MessageState[]>
  subscribeMessages(userId: string, onChange: () => void): () => void
  demo: DemoControls | null
}
