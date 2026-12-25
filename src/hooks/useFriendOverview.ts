import { useCallback, useEffect, useRef, useState } from 'react'
import { backend } from '../backend'
import { friendlyMessage } from '../lib/errors'
import type { FriendOverview } from '../lib/types'
import { useAuth } from '../state/AuthProvider'

interface LoadOptions {
  silent?: boolean
}

/**
 * Friend list + pending requests. Refreshes when the tab regains focus, when
 * a new message arrives, and on a gentle poll so accepted requests show up.
 */
export function useFriendOverview() {
  const { session } = useAuth()
  const [overview, setOverview] = useState<FriendOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const requestId = useRef(0)

  const load = useCallback(
    async (options: LoadOptions = {}) => {
      if (!session) return
      const ticket = ++requestId.current
      if (!options.silent) {
        setLoading(true)
        setError(null)
      }
      try {
        const next = await backend!.getFriendOverview()
        if (ticket !== requestId.current) return
        setOverview(next)
        setError(null)
      } catch (err) {
        if (ticket !== requestId.current) return
        console.error(err)
        setError(friendlyMessage(err))
      } finally {
        if (ticket === requestId.current && !options.silent) setLoading(false)
      }
    },
    [session],
  )

  useEffect(() => {
    if (!session) return
    void load()
    const refresh = () => {
      if (!document.hidden) void load({ silent: true })
    }
    const timer = window.setInterval(refresh, 6000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    const unsubscribe = backend!.subscribeMessages(session.id, () => void load({ silent: true }))
    return () => {
      requestId.current++
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      unsubscribe()
    }
  }, [load, session])

  return { overview, loading, error, reload: load, setOverview }
}
