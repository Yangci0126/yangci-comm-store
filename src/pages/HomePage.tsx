import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ChevronRight,
  Heart,
  Inbox,
  UserPlus,
  Users,
} from 'pixelarticons/react'
import { backend } from '../backend'
import { IncomingRequestList } from '../components/FriendRequests'
import { StoreScene } from '../components/StoreScene'
import { Avatar, InlineError, ModeIcon, PixelLoader, UidCopy } from '../components/ui'
import { useFriendOverview } from '../hooks/useFriendOverview'
import { formatDateTime, formatUid } from '../lib/delivery'
import { friendlyMessage } from '../lib/errors'
import type { FriendRequest } from '../lib/types'
import { useAuth } from '../state/AuthProvider'
import { useToast } from '../state/ToastProvider'

const STATUS_LABELS = {
  transit: '在途',
  delivered: '已送达',
  lost: '丢失',
} as const

function helloByHour(hour: number): string {
  if (hour < 5) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export function HomePage() {
  const { profile } = useAuth()
  const { overview, loading, error, reload } = useFriendOverview()
  const { toast } = useToast()
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null)

  if (!profile) return null
  const greeting = helloByHour(new Date().getHours())
  const friends = overview?.friends ?? []
  const incoming = overview?.incomingRequests ?? []
  const outgoing = overview?.outgoingRequests ?? []

  async function respond(request: FriendRequest, accept: boolean) {
    if (busyRequestId) return
    setBusyRequestId(request.id)
    try {
      await backend!.respondFriendRequest(request.id, accept)
      toast(
        accept
          ? `你和 ${request.other.nickname} 成为好友啦，去打个招呼吧。`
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

  return (
    <div className="page home-page">
      <section className="home-hero">
        <div className="home-hero-copy">
          <p className="eyebrow">THE STORE IS OPEN</p>
          <h1>
            {greeting}，{profile.nickname}
          </h1>
          <p>今天想把哪句话，交给哪种方式送出去？</p>
          <div className="home-hero-chips">
            <span className="soft-chip">
              <ModeIcon methodId="pigeon" size={24} /> 信鸽正在待命
            </span>
            <span className="soft-chip">
              <Heart width={16} height={16} aria-hidden="true" /> 只有好友能互寄
            </span>
          </div>
          <div className="home-uid-line">
            <span>你的门牌</span>
            <UidCopy uid={profile.uid} compact />
          </div>
        </div>
        <div className="home-hero-art" aria-hidden="true">
          <StoreScene className="home-scene" />
        </div>
      </section>

      {incoming.length > 0 ? (
        <section className="requests-panel pixel-card" aria-labelledby="incoming-title">
          <header className="section-heading">
            <div className="section-heading-with-icon">
              <span className="section-icon section-icon-pink">
                <UserPlus width={24} height={24} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">KNOCK KNOCK</p>
                <h2 id="incoming-title">
                  叮咚，有人来敲门 <span className="count-badge">{incoming.length}</span>
                </h2>
              </div>
            </div>
          </header>
          <IncomingRequestList
            requests={incoming}
            busyId={busyRequestId}
            onRespond={(request, accept) => void respond(request, accept)}
          />
        </section>
      ) : null}

      <section className="home-section" aria-labelledby="friends-title">
        <header className="section-heading">
          <div>
            <p className="eyebrow">NEIGHBORS</p>
            <h2 id="friends-title">
              街坊通讯录{' '}
              {overview ? <span className="count-badge">{friends.length}</span> : null}
            </h2>
          </div>
          <Link to="/app/add" className="btn btn-primary btn-small">
            <UserPlus width={18} height={18} aria-hidden="true" />
            添加好友
          </Link>
        </header>

        {loading && !overview ? (
          <div className="page-state page-state-inline">
            <PixelLoader label="正在翻通讯录…" />
          </div>
        ) : error && !overview ? (
          <div className="page-state page-state-inline">
            <InlineError>{error}</InlineError>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => void reload()}>
              再试一次
            </button>
          </div>
        ) : friends.length === 0 ? (
          <div className="empty-card pixel-card">
            <span className="empty-card-icon" aria-hidden="true">
              <Inbox width={48} height={48} />
            </span>
            <div>
              <h3>通讯录里还静悄悄的</h3>
              <p>带着你的 UID 去敲敲门，认识第一位街坊吧。成为好友后，就可以互相慢慢寄信了。</p>
            </div>
            <Link to="/app/add" className="btn btn-primary btn-small">
              <UserPlus width={18} height={18} aria-hidden="true" />
              去认识第一位街坊
            </Link>
          </div>
        ) : (
          <ul className="friend-list">
            {friends.map((friend) => {
              const last = friend.lastMessage
              return (
                <li key={friend.id}>
                  <Link className="friend-row" to={`/app/chat/${friend.id}`}>
                    <Avatar
                      preset={friend.avatarPreset}
                      path={friend.avatarPath}
                      size={56}
                    />
                    <div className="friend-row-main">
                      <div className="friend-row-head">
                        <strong>{friend.nickname}</strong>
                        <span className="mini-uid pixel-num">UID {formatUid(friend.uid)}</span>
                      </div>
                      {last ? (
                        <div className="friend-row-preview">
                          <span className={`status-pill status-${last.status}`}>
                            {STATUS_LABELS[last.status]}
                          </span>
                          <span className="friend-preview-text">{last.preview}</span>
                          <span className="friend-preview-time">{formatDateTime(last.createdAt)}</span>
                        </div>
                      ) : (
                        <div className="friend-row-preview friend-row-empty">
                          还没有寄过信，去打个招呼吧。
                        </div>
                      )}
                    </div>
                    <div className="friend-row-side" aria-hidden="true">
                      {last ? <ModeIcon methodId={last.methodId} size={32} /> : null}
                      <ChevronRight width={22} height={22} />
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {outgoing.length > 0 ? (
        <p className="outgoing-note">
          <Users width={17} height={17} aria-hidden="true" />
          你寄出的 {outgoing.length} 份好友申请还在等回应，{' '}
          <Link to="/app/add">去“添加好友”看看</Link>。
        </p>
      ) : null}
    </div>
  )
}
