import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { backend } from '../backend'
import type { Profile, SessionUser } from '../lib/types'
import { asAppError, friendlyMessage } from '../lib/errors'

interface AuthContextValue {
  session: SessionUser | null
  profile: Profile | null
  authLoading: boolean
  profileLoading: boolean
  profileError: string | null
  recovery: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  setProfile: (profile: Profile | null) => void
  finishRecovery: () => void
  startRecovery: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionUser | null>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [recovery, setRecovery] = useState(false)
  const authGeneration = useRef(0)

  useEffect(() => {
    if (!backend) {
      setAuthLoading(false)
      return
    }
    let active = true
    backend.auth
      .getSession()
      .then((next) => {
        if (!active) return
        setSession(next)
      })
      .catch(() => {
        if (active) setSession(null)
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })

    const unsubscribe = backend.auth.onAuthStateChange((event) => {
      if (!active) return
      setAuthLoading(false)
      if (event.type === 'PASSWORD_RECOVERY') {
        setRecovery(true)
      }
      if (event.type === 'SIGNED_OUT') {
        setRecovery(false)
        setProfile(null)
      }
      if (event.type === 'SIGNED_IN') {
        // Security: a freshly signed-in user should never be left in a previous
        // recovery flow from someone else's link.
        setRecovery(false)
      }
      setSession(event.session)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const loadProfile = useCallback(async (options: { silent?: boolean } = {}) => {
    const generation = ++authGeneration.current
    if (!options.silent) {
      setProfileLoading(true)
      setProfileError(null)
    }
    try {
      const next = await backend!.getMe()
      if (generation !== authGeneration.current) return
      setProfile(next)
      setProfileError(next ? null : '没有找到你的个人资料，请重新登录。')
    } catch (error) {
      if (generation !== authGeneration.current) return
      console.error(error)
      setProfileError(friendlyMessage(error))
    } finally {
      if (generation === authGeneration.current) setProfileLoading(false)
    }
  }, [])

  useEffect(() => {
    if (authLoading) return
    if (!session) {
      authGeneration.current++
      setProfile(null)
      setProfileLoading(false)
      setProfileError(null)
      return
    }
    void loadProfile()
  }, [authLoading, loadProfile, session?.id, session])

  const refreshProfile = useCallback(async () => {
    await loadProfile({ silent: true })
  }, [loadProfile])

  const signOut = useCallback(async () => {
    try {
      await backend!.auth.signOut()
    } catch (error) {
      console.error(asAppError(error))
    } finally {
      setSession(null)
      setProfile(null)
      setRecovery(false)
    }
  }, [])

  const finishRecovery = useCallback(() => setRecovery(false), [])
  const startRecovery = useCallback(() => setRecovery(true), [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      authLoading,
      profileLoading,
      profileError,
      recovery,
      signOut,
      refreshProfile,
      setProfile,
      finishRecovery,
      startRecovery,
    }),
    [
      session,
      profile,
      authLoading,
      profileLoading,
      profileError,
      recovery,
      signOut,
      refreshProfile,
      finishRecovery,
      startRecovery,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
