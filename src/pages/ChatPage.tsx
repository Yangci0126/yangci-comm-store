import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type UIEvent,
} from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Mail, Send, UserX } from 'pixelarticons/react'
import { backend } from '../backend'
import { MessageItem } from '../components/MessageItem'
import { PixelModal } from '../components/PixelModal'
import { Avatar, InlineError, ModeIcon, PixelLoader } from '../components/ui'
import {
  calculateDurationSeconds,
  DELIVERY_METHODS,
  DELIVERY_METHOD_BY_ID,
  formatDayLabel,
  formatDistance,
  formatDuration,
  formatLossRate,
  formatUid,
} from '../lib/delivery'
import { asAppError, friendlyMessage } from '../lib/errors'
import type {
  Conversation,
  DeliveryMethodId,
  Message,
  MessageState,
} from '../lib/types'
import { useAuth } from '../state/AuthProvider'
import { useToast } from '../state/ToastProvider'

function mergeMessages(previous: Message[], incoming: Message[]): Message[] {
  const map = new Map(previous.map((message) => [message.id, message]))
  for (const next of incoming) {
    const old = map.get(next.id)
    if (!old) {
      map.set(next.id, next)
      continue
    }
    // Late responses must never downgrade a message that has already settled.
    if (old.status !== 'transit' && next.status === 'transit') continue
    map.set(next.id, { ...next, body: next.body ?? old.body })
  }
  return [...map.values()].sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() ||
      a.id.localeCompare(b.id),
  )
}

function applyStatesToMessages(previous: Message[], states: MessageState[]): Message[] {
  if (states.length === 0) return previous
  const byId = new Map(states.map((state) => [state.id, state]))
  let changed = false
  const next = previous.map((message) => {
    const state = byId.get(message.id)
    if (!state) return message
    if (
      state.status === message.status &&
      state.body === message.body &&
      state.resolvedAt === message.resolvedAt
    ) {
      return message
    }
    changed = true
    return {
      ...message,
      status: state.status,
      body: state.body ?? message.body,
      resolvedAt: state.resolvedAt,
    }
  })
  return changed ? next : previous
}

export function ChatPage() {
  const { friendId = '' } = useParams<{ friendId: string }>()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { toast } = useToast()

  const [conversation, setConversation] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [clockOffset, setClockOffset] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [body, setBody] = useState('')
  const [methodId, setMethodId] = useState<DeliveryMethodId>('pigeon')
  const [sending, setSending] = useState(false)
  const [composerError, setComposerError] = useState('')
  const [removeOpen, setRemoveOpen] = useState(false)
  const [removing, setRemoving] = useState(false)

  const listRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const nearBottomRef = useRef(true)
  const initialScrollRef = useRef(false)
  const lastSignatureRef = useRef('')
  const loadingOlderRef = useRef(false)

  const activeIdsKey = messages
    .filter((message) => message.status === 'transit')
    .map((message) => message.id)
    .sort()
    .join(',')

  const syncLatest = useCallback(async () => {
    if (!friendId) return
    try {
      const latest = await backend!.getConversation(friendId, null, 40)
      setConversation((previous) =>
        previous
          ? {
              ...previous,
              friend: latest.friend,
              distanceKm: latest.distanceKm,
              sameCity: latest.sameCity,
            }
          : latest,
      )
      setMessages((previous) => mergeMessages(previous, latest.messages))
      setLoadError(null)
      setLoading(false)
    } catch (error) {
      const code = asAppError(error).code
      if (code === 'NOT_FRIENDS' || code === 'USER_NOT_FOUND') {
        setLoadError(friendlyMessage(error))
      } else {
        console.warn('Background conversation refresh failed:', error)
      }
    }
  }, [friendId])

  const applyStates = useCallback((states: MessageState[]) => {
    setMessages((previous) => applyStatesToMessages(previous, states))
  }, [])

  const syncServerClock = useCallback(async () => {
    try {
      const started = Date.now()
      const serverNow = await backend!.getServerNow()
      const ended = Date.now()
      const offset = serverNow - (started + ended) / 2
      setClockOffset(offset)
      setNowMs(Date.now() + offset)
    } catch (error) {
      console.warn('Server clock sync failed:', error)
    }
  }, [])

  // Initial load for this friend.
  useEffect(() => {
    if (!friendId) {
      setLoadError('缺少好友信息。')
      setLoading(false)
      return
    }
    let active = true
    initialScrollRef.current = false
    lastSignatureRef.current = ''
    nearBottomRef.current = true
    setLoading(true)
    setLoadError(null)
    setConversation(null)
    setMessages([])
    setHasMore(false)
    setBody('')
    setComposerError('')
    setMethodId('pigeon')
    setRemoveOpen(false)

    void (async () => {
      const started = Date.now()
      try {
        const [conv, serverNow] = await Promise.all([
          backend!.getConversation(friendId, null, 40),
          backend!.getServerNow().catch(() => null),
        ])
        if (!active) return
        setConversation(conv)
        setMessages(conv.messages)
        setHasMore(conv.hasMore)
        if (serverNow !== null) {
          const offset = serverNow - (started + Date.now()) / 2
          setClockOffset(offset)
          setNowMs(Date.now() + offset)
        }
      } catch (error) {
        if (!active) return
        console.error(error)
        setLoadError(friendlyMessage(error))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [friendId])

  // Keep a server-calibrated clock ticking for every countdown on this page.
  useEffect(() => {
    void syncServerClock()
    const timer = window.setInterval(() => void syncServerClock(), 60_000)
    const onVisible = () => {
      if (!document.hidden) void syncServerClock()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [syncServerClock])

  useEffect(() => {
    const tick = () => setNowMs(Date.now() + clockOffset)
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [clockOffset])

  // Supabase Realtime delivers new envelopes; the same hook covers local demo tabs.
  useEffect(() => {
    if (!profile?.id || !friendId) return
    let timer: number | undefined
    const schedule = () => {
      if (timer !== undefined) return
      timer = window.setTimeout(() => {
        timer = undefined
        void syncLatest()
      }, 140)
    }
    const unsubscribe = backend!.subscribeMessages(profile.id, schedule)
    return () => {
      unsubscribe()
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [friendId, profile?.id, syncLatest])

  // While messages are in transit, poll their authoritative server-side status.
  // This is how a mid-route loss reaches both sides before the original ETA.
  useEffect(() => {
    if (!activeIdsKey) return
    const ids = activeIdsKey.split(',')
    let active = true
    let inFlight = false
    const tick = async () => {
      if (!active || inFlight || document.hidden) return
      inFlight = true
      try {
        const states = await backend!.getMessageStates(ids)
        if (active) applyStates(states)
      } catch (error) {
        console.warn('Message state poll failed:', error)
      } finally {
        inFlight = false
      }
    }
    const timer = window.setInterval(() => void tick(), 800)
    const kick = window.setTimeout(() => void tick(), 80)
    const onVisible = () => {
      if (!document.hidden) void tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      window.clearTimeout(kick)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [activeIdsKey, applyStates])

  // Auto-scroll on first load, on my new messages, and when already near the end.
  useEffect(() => {
    const el = listRef.current
    if (!el || loading) return
    const last = messages[messages.length - 1]
    const signature = last ? `${last.id}:${last.status}` : ''
    if (!initialScrollRef.current) {
      initialScrollRef.current = true
      lastSignatureRef.current = signature
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight
      })
      return
    }
    if (signature === lastSignatureRef.current) return
    const previousId = lastSignatureRef.current.split(':')[0]
    const isNew = last ? last.id !== previousId : false
    lastSignatureRef.current = signature
    if (nearBottomRef.current || (isNew && last?.senderId === profile?.id)) {
      requestAnimationFrame(() => {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      })
    }
  }, [loading, messages, profile?.id])

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    const el = event.currentTarget
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 180
  }

  async function handleLoadOlder() {
    if (!conversation || loadingOlderRef.current) return
    const oldest = messages[0]
    if (!oldest) return
    const el = listRef.current
    const previousHeight = el?.scrollHeight ?? 0
    const previousTop = el?.scrollTop ?? 0
    loadingOlderRef.current = true
    setLoadingOlder(true)
    try {
      const older = await backend!.getConversation(friendId, oldest.createdAt, 40)
      setMessages((previous) => mergeMessages(previous, older.messages))
      setHasMore(older.hasMore)
      requestAnimationFrame(() => {
        const list = listRef.current
        if (list) list.scrollTop = list.scrollHeight - previousHeight + previousTop
      })
    } catch (error) {
      toast(friendlyMessage(error), 'error')
      console.error(error)
    } finally {
      loadingOlderRef.current = false
      setLoadingOlder(false)
    }
  }

  async function handleSend(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    if (!profile || sending || !conversation) return
    const text = body.trim()
    if (Array.from(text).length < 1) {
      setComposerError('先写点内容再寄出吧。')
      return
    }
    if (Array.from(text).length > 1000) {
      setComposerError('消息最多 1000 个字。')
      return
    }
    setSending(true)
    setComposerError('')
    try {
      const message = await backend!.sendMessage({
        recipientId: friendId,
        body: text,
        methodId,
        clientToken: crypto.randomUUID(),
      })
      setMessages((previous) => mergeMessages(previous, [message]))
      setConversation((previous) =>
        previous
          ? { ...previous, distanceKm: message.distanceKm, sameCity: message.sameCity }
          : previous,
      )
      setBody('')
      const serverNow = await backend!.getServerNow().catch(() => null)
      if (serverNow !== null) {
        const offset = serverNow - Date.now()
        setClockOffset(offset)
        setNowMs(Date.now() + offset)
      }
      requestAnimationFrame(() => textareaRef.current?.focus())
    } catch (error) {
      console.error(error)
      setComposerError(friendlyMessage(error))
    } finally {
      setSending(false)
    }
  }

  async function handleRemoveFriend() {
    if (removing) return
    setRemoving(true)
    try {
      await backend!.removeFriend(friendId)
      toast('已经解除好友关系。', 'info')
      setRemoveOpen(false)
      navigate('/app', { replace: true })
    } catch (error) {
      toast(friendlyMessage(error), 'error')
      console.error(error)
    } finally {
      setRemoving(false)
    }
  }

  function handleResend(message: Message) {
    if (!message.body) return
    setBody(message.body)
    setMethodId(message.methodId)
    setComposerError('')
    toast('信的内容已经放回输入框，重新选好方式再寄出吧。', 'info')
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }

  if (loading && !conversation) {
    return (
      <div className="chat-page chat-page-state">
        <PixelLoader label="正在拆开信封…" />
      </div>
    )
  }

  if (!conversation) {
    return (
      <div className="chat-page chat-page-state">
        <div className="chat-blocked pixel-card">
          <span className="chat-blocked-icon" aria-hidden="true">
            <Mail width={48} height={48} />
          </span>
          <p className="eyebrow">NOT FRIENDS YET</p>
          <h2>这封信暂时寄不过去</h2>
          <p>{loadError ?? '只有成为好友后，才能互相寄信。'}</p>
          <div className="chat-blocked-actions">
            <Link to="/app" className="btn btn-primary">
              回便利店大厅
            </Link>
            <Link to="/app/add" className="btn btn-ghost">
              去添加好友
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!profile) return null

  const friend = conversation.friend
  const selectedMethod = DELIVERY_METHOD_BY_ID[methodId]
  const previewSeconds = calculateDurationSeconds(conversation.distanceKm, methodId)
  const charCount = Array.from(body).length
  const isOverLimit = charCount > 1000
  const canSend = body.trim().length > 0 && !isOverLimit && !sending
  let previousDay = ''

  return (
    <div className="chat-page">
      <header className="chat-header">
        <Link to="/app" className="icon-button chat-back" aria-label="返回便利店大厅">
          <ArrowLeft width={22} height={22} />
        </Link>
        <Avatar preset={friend.avatarPreset} path={friend.avatarPath} size={48} />
        <div className="chat-header-copy">
          <div className="chat-header-name">
            <h1>{friend.nickname}</h1>
            <span className="friend-badge">街坊 · 好友</span>
          </div>
          <span className="chat-header-uid pixel-num">UID {formatUid(friend.uid)}</span>
        </div>
        <button
          type="button"
          className="icon-button icon-button-soft"
          onClick={() => setRemoveOpen(true)}
          aria-label="解除好友关系"
          title="解除好友关系"
        >
          <UserX width={21} height={21} />
        </button>
      </header>

      <div className="chat-scroll" ref={listRef} onScroll={handleScroll}>
        {hasMore ? (
          <div className="load-older">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => void handleLoadOlder()}
              disabled={loadingOlder}
            >
              {loadingOlder ? '正在翻旧信…' : '展开更早的信'}
            </button>
          </div>
        ) : messages.length > 0 ? (
          <div className="chat-history-start">— 这里是你们信件的起点 —</div>
        ) : null}

        {messages.length === 0 ? (
          <div className="chat-empty">
            <div className="chat-empty-art" aria-hidden="true">
              <ModeIcon methodId="pigeon" size={68} />
              <ModeIcon methodId="car" size={60} />
              <ModeIcon methodId="plane" size={56} />
            </div>
            <p className="eyebrow">A QUIET MAILBOX</p>
            <h2>这里还静悄悄的</h2>
            <p>
              挑一种通讯方式，给 {friend.nickname} 寄出第一封信吧。远一点也没关系，慢一点也很好。
            </p>
          </div>
        ) : (
          <div className="message-list">
            {messages.map((message) => {
              const day = formatDayLabel(message.createdAt)
              const showDay = day !== previousDay
              previousDay = day
              return (
                <div key={message.id} className="message-block">
                  {showDay ? (
                    <div className="chat-day">
                      <span>{day}</span>
                    </div>
                  ) : null}
                  <MessageItem
                    message={message}
                    friend={friend}
                    me={profile}
                    nowMs={nowMs}
                    onResend={handleResend}
                  />
                </div>
              )
            })}
          </div>
        )}
      </div>

      <form ref={formRef} className="composer" onSubmit={(event) => void handleSend(event)} noValidate>
        <div className="composer-quote">
          <ModeIcon methodId={methodId} size={36} />
          <div className="composer-quote-copy">
            <strong>{selectedMethod.name}</strong>
            <span>{selectedMethod.tagline}</span>
          </div>
          <div className="composer-quote-stats">
            <span>
              {conversation.sameCity ? '同城估算' : '城市直线'}约{' '}
              {formatDistance(conversation.distanceKm)} 公里
            </span>
            <span>预计 {formatDuration(previewSeconds)}</span>
            <span>丢失 {formatLossRate(selectedMethod)}</span>
          </div>
        </div>

        <div className="method-strip" role="radiogroup" aria-label="选择通讯方式">
          {DELIVERY_METHODS.map((method) => {
            const selected = method.id === methodId
            return (
              <button
                key={method.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`选择${method.name}`}
                className={`method-option ${selected ? 'is-selected' : ''}`}
                data-method={method.id}
                onClick={() => setMethodId(method.id)}
                disabled={sending}
                title={`${method.name} · ${method.tagline}`}
              >
                <ModeIcon methodId={method.id} size={28} />
                <span>{method.name}</span>
              </button>
            )
          })}
        </div>

        {composerError ? <InlineError>{composerError}</InlineError> : null}

        <div className="composer-input-row">
          <label htmlFor="composer-textarea" className="sr-only">
            消息内容
          </label>
          <textarea
            id="composer-textarea"
            ref={textareaRef}
            className="composer-textarea"
            value={body}
            onChange={(event) => {
              setBody(event.target.value)
              if (composerError) setComposerError('')
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                formRef.current?.requestSubmit()
              }
            }}
            placeholder={`想对 ${friend.nickname} 说点什么？`}
            rows={2}
            disabled={sending}
            aria-describedby="composer-count"
          />
          <button type="submit" className="btn btn-primary send-button" disabled={!canSend}>
            <Send width={20} height={20} aria-hidden="true" />
            {sending ? '正在寄出…' : '寄出'}
          </button>
        </div>
        <div className="composer-foot">
          <span>
            寄出后不能更改通讯方式 · <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd> 寄出
          </span>
          <span
            id="composer-count"
            className={`char-count ${isOverLimit ? 'is-over' : ''}`}
          >
            {charCount}/1000
          </span>
        </div>
      </form>

      <PixelModal
        open={removeOpen}
        onClose={() => {
          if (!removing) setRemoveOpen(false)
        }}
        eyebrow="GOODBYE FOR NOW"
        title="要解除好友关系吗？"
        size="small"
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setRemoveOpen(false)}
              disabled={removing}
            >
              再想想
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleRemoveFriend()}
              disabled={removing}
            >
              {removing ? '正在解除…' : '解除好友'}
            </button>
          </>
        }
      >
        <div className="remove-friend-copy">
          <Avatar preset={friend.avatarPreset} path={friend.avatarPath} size={64} />
          <p>
            解除与 <strong>{friend.nickname}</strong> 的好友关系后，双方不能再互发消息，也暂时看不到这段聊天记录。在途的信件仍会按原计划结算；如果以后重新加为好友，旧记录会再次出现。
          </p>
        </div>
      </PixelModal>
    </div>
  )
}
