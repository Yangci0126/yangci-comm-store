import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  Close,
  Mail,
  Search,
  UserPlus,
} from 'pixelarticons/react'
import { backend } from '../backend'
import { IncomingRequestList } from '../components/FriendRequests'
import { Avatar, InlineError, PixelLoader, UidCopy } from '../components/ui'
import { useFriendOverview } from '../hooks/useFriendOverview'
import {
  formatDateTime,
  formatUid,
  GENDER_LABELS,
  normalizeUidInput,
} from '../lib/delivery'
import { friendlyMessage } from '../lib/errors'
import type { FoundUser, FriendRequest } from '../lib/types'
import { useAuth } from '../state/AuthProvider'
import { useToast } from '../state/ToastProvider'

function displayInput(digits: string): string {
  return digits.length > 4 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits
}

export function AddFriendPage() {
  const { profile } = useAuth()
  const { overview, loading, reload } = useFriendOverview()
  const { toast } = useToast()
  const [input, setInput] = useState('')
  const [searching, setSearching] = useState(false)
  const [result, setResult] = useState<FoundUser | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null)

  const digits = normalizeUidInput(input)
  const incoming = overview?.incomingRequests ?? []
  const outgoing = overview?.outgoingRequests ?? []

  // Keep a visible search result in sync with polling / actions elsewhere.
  useEffect(() => {
    if (!overview) return
    setResult((previous) => {
      if (!previous || previous.relation === 'self') return previous
      const isFriend = overview.friends.some((friend) => friend.id === previous.id)
      const incomingRequest = overview.incomingRequests.find(
        (request) => request.other.id === previous.id,
      )
      const outgoingRequest = overview.outgoingRequests.find(
        (request) => request.other.id === previous.id,
      )
      let relation: FoundUser['relation'] = 'none'
      let requestId: string | null = null
      if (isFriend) relation = 'friends'
      else if (incomingRequest) {
        relation = 'incoming'
        requestId = incomingRequest.id
      } else if (outgoingRequest) {
        relation = 'outgoing'
        requestId = outgoingRequest.id
      }
      if (relation === previous.relation && requestId === previous.requestId) return previous
      return { ...previous, relation, requestId }
    })
  }, [overview])

  function handleInputChange(value: string) {
    setInput(displayInput(normalizeUidInput(value)))
    setResult(null)
    setNotFound(false)
    setSearchError('')
  }

  async function handleSearch(event: FormEvent) {
    event.preventDefault()
    if (searching) return
    if (digits.length !== 8) {
      setSearchError('UID 是 8 位数字，再检查一下有没有少输一位。')
      setResult(null)
      setNotFound(false)
      return
    }
    setSearching(true)
    setSearchError('')
    setResult(null)
    setNotFound(false)
    try {
      const found = await backend!.findUserByUid(digits)
      if (found) setResult(found)
      else setNotFound(true)
    } catch (err) {
      setSearchError(friendlyMessage(err))
      console.error(err)
    } finally {
      setSearching(false)
    }
  }

  async function handleSendRequest() {
    if (!result || actionBusy) return
    setActionBusy('send')
    try {
      const response = await backend!.sendFriendRequest(result.uid)
      if (response.status === 'friends') {
        setResult({ ...result, relation: 'friends', requestId: null })
        toast(`你和 ${result.nickname} 成为好友啦，去打个招呼吧。`, 'success')
      } else {
        setResult({ ...result, relation: 'outgoing', requestId: response.requestId })
        toast('好友申请已经寄出，等对方点头啦。', 'success')
      }
      await reload({ silent: true })
    } catch (err) {
      toast(friendlyMessage(err), 'error')
      console.error(err)
    } finally {
      setActionBusy(null)
    }
  }

  async function handleResultResponse(accept: boolean) {
    if (!result || !result.requestId || actionBusy) return
    setActionBusy(accept ? 'accept' : 'decline')
    try {
      await backend!.respondFriendRequest(result.requestId, accept)
      toast(
        accept ? `你和 ${result.nickname} 成为好友啦。` : '已经婉拒这份好友申请。',
        accept ? 'success' : 'info',
      )
      await reload({ silent: true })
      setResult((previous) =>
        previous
          ? {
              ...previous,
              relation: accept ? 'friends' : 'none',
              requestId: null,
            }
          : previous,
      )
    } catch (err) {
      toast(friendlyMessage(err), 'error')
      console.error(err)
    } finally {
      setActionBusy(null)
    }
  }

  async function handleRequestResponse(request: FriendRequest, accept: boolean) {
    if (busyRequestId) return
    setBusyRequestId(request.id)
    try {
      await backend!.respondFriendRequest(request.id, accept)
      toast(
        accept
          ? `你和 ${request.other.nickname} 成为好友啦。`
          : '已经婉拒这份好友申请。',
        accept ? 'success' : 'info',
      )
      await reload({ silent: true })
    } catch (err) {
      toast(friendlyMessage(err), 'error')
      console.error(err)
    } finally {
      setBusyRequestId(null)
    }
  }

  async function handleCancel(request: FriendRequest) {
    if (busyRequestId) return
    setBusyRequestId(request.id)
    try {
      await backend!.cancelFriendRequest(request.id)
      toast('好友申请已经撤回。', 'info')
      if (result?.requestId === request.id) {
        setResult({ ...result, relation: 'none', requestId: null })
      }
      await reload({ silent: true })
    } catch (err) {
      toast(friendlyMessage(err), 'error')
      console.error(err)
    } finally {
      setBusyRequestId(null)
    }
  }

  if (!profile) return null

  return (
    <div className="page add-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">FIND A NEIGHBOR</p>
          <h1>按 UID 找朋友</h1>
          <p className="page-subtitle">
            每个人都有一个 8 位 UID。输入对方的 UID，先看看是谁，再敲敲门。
          </p>
        </div>
        <span className="heading-sticker heading-sticker-blue" aria-hidden="true">
          <Search width={28} height={28} />
        </span>
      </header>

      <section className="uid-search-card pixel-card">
        <form className="uid-search-form" onSubmit={handleSearch} noValidate>
          <label htmlFor="uid-search-input" className="sr-only">
            输入对方的 8 位 UID
          </label>
          <span className="uid-hash" aria-hidden="true">
            #
          </span>
          <input
            id="uid-search-input"
            className="uid-search-input pixel-num"
            value={input}
            onChange={(event) => handleInputChange(event.target.value)}
            placeholder="输入 8 位 UID，例如 1234 5678"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            maxLength={9}
            disabled={searching}
          />
          <button type="submit" className="btn btn-primary" disabled={searching}>
            <Search width={18} height={18} aria-hidden="true" />
            {searching ? '正在敲门…' : '找一找'}
          </button>
        </form>
        <div className="uid-search-foot">
          <span>只能一位一位精确查找，不支持模糊搜索，也不会公开其他街坊的 UID。</span>
          <span className="uid-search-own">
            我的 UID <UidCopy uid={profile.uid} compact />
          </span>
        </div>
        {searchError ? <InlineError>{searchError}</InlineError> : null}
      </section>

      {searching ? (
        <div className="page-state page-state-inline">
          <PixelLoader label="正在翻 UID 小本本…" />
        </div>
      ) : null}

      {notFound ? (
        <section className="not-found-card pixel-card" role="status">
          <span className="not-found-icon" aria-hidden="true">
            <Mail width={42} height={42} />
          </span>
          <div>
            <p className="eyebrow">NOBODY HOME</p>
            <h2>没有找到这位街坊</h2>
            <p>
              UID <strong className="pixel-num">{displayInput(digits)}</strong>{' '}
              没有对上号。检查一下有没有输错数字，或请对方再发一次 UID。
            </p>
          </div>
        </section>
      ) : null}

      {result ? (
        <article className="found-card pixel-card" aria-live="polite">
          <div className="found-avatar">
            <Avatar
              preset={result.avatarPreset}
              path={result.avatarPath}
              size={106}
              label={`${result.nickname}的头像`}
            />
            <span className="found-stamp" aria-hidden="true">
              FOUND
            </span>
          </div>
          <div className="found-info">
            <p className="eyebrow">{result.relation === 'self' ? 'THAT IS YOU' : 'A NEIGHBOR'}</p>
            <h2>{result.nickname}</h2>
            <div className="found-meta">
              <span className="gender-chip">{GENDER_LABELS[result.gender]}</span>
              <UidCopy uid={result.uid} compact />
            </div>
            {result.relation === 'none' ? (
              <p className="found-note">
                还没有成为好友。递一张好友申请，等对方点头后就能互寄信件。
              </p>
            ) : null}
            {result.relation === 'outgoing' ? (
              <p className="found-note">
                好友申请已经寄出，正在等对方回应。确认之前，你们还不能互发消息。
              </p>
            ) : null}
            {result.relation === 'incoming' ? (
              <p className="found-note">对方已经先来敲你的门啦！同意后就能成为好友。</p>
            ) : null}
            {result.relation === 'friends' ? (
              <p className="found-note">你们已经是好友啦，可以互相寄信、慢慢等它送达。</p>
            ) : null}
            {result.relation === 'self' ? (
              <p className="found-note">这是你自己的门牌号码，把它交给朋友，等他们来敲门吧。</p>
            ) : null}
          </div>
          <div className="found-action">
            {result.relation === 'none' ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleSendRequest()}
                disabled={actionBusy !== null}
              >
                <UserPlus width={18} height={18} aria-hidden="true" />
                {actionBusy === 'send' ? '正在递申请…' : '加为好友'}
              </button>
            ) : null}
            {result.relation === 'outgoing' ? (
              <span className="relation-badge relation-badge-waiting">申请已寄出</span>
            ) : null}
            {result.relation === 'incoming' ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleResultResponse(true)}
                  disabled={actionBusy !== null}
                >
                  <Check width={18} height={18} aria-hidden="true" />
                  {actionBusy === 'accept' ? '正在同意…' : '同意并成为好友'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => void handleResultResponse(false)}
                  disabled={actionBusy !== null}
                >
                  <Close width={16} height={16} aria-hidden="true" />
                  婉拒
                </button>
              </>
            ) : null}
            {result.relation === 'friends' ? (
              <Link to={`/app/chat/${result.id}`} className="btn btn-primary">
                去找 TA 聊天
                <ArrowRight width={18} height={18} aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </article>
      ) : null}

      {incoming.length > 0 || outgoing.length > 0 ? (
        <div className="add-requests-grid">
          {incoming.length > 0 ? (
            <section className="requests-box pixel-card">
              <header className="box-heading">
                <span className="section-icon section-icon-pink">
                  <UserPlus width={22} height={22} aria-hidden="true" />
                </span>
                <div>
                  <p className="eyebrow">INCOMING</p>
                  <h2>
                    来敲门的街坊 <span className="count-badge">{incoming.length}</span>
                  </h2>
                </div>
              </header>
              <IncomingRequestList
                requests={incoming}
                busyId={busyRequestId}
                onRespond={(request, accept) => void handleRequestResponse(request, accept)}
                compact
              />
            </section>
          ) : null}
          {outgoing.length > 0 ? (
            <section className="requests-box pixel-card">
              <header className="box-heading">
                <span className="section-icon section-icon-blue">
                  <Mail width={22} height={22} aria-hidden="true" />
                </span>
                <div>
                  <p className="eyebrow">ON THE WAY</p>
                  <h2>
                    等回应的申请 <span className="count-badge">{outgoing.length}</span>
                  </h2>
                </div>
              </header>
              <ul className="outgoing-list">
                {outgoing.map((request) => (
                  <li key={request.id} className="outgoing-row">
                    <Avatar
                      preset={request.other.avatarPreset}
                      path={request.other.avatarPath}
                      size={44}
                    />
                    <div className="outgoing-copy">
                      <strong>{request.other.nickname}</strong>
                      <span>
                        UID {formatUid(request.other.uid)} · {formatDateTime(request.createdAt)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={() => void handleCancel(request)}
                      disabled={busyRequestId !== null}
                    >
                      撤回
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      <section className="add-tip-card pixel-card">
        <div className="add-tip-icon" aria-hidden="true">
          <Mail width={26} height={26} />
        </div>
        <div>
          <h2>怎么找到我的 UID？</h2>
          <p>
            UID 在“我的资料”和大厅里都能看到，点一下旁边的复制按钮就能发给朋友。注册时系统会自动分配，不需要自己取，也不能修改。
          </p>
        </div>
        {loading && !overview ? <PixelLoader label="正在整理申请…" /> : null}
      </section>
    </div>
  )
}
