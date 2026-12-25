import { Check, Lock, Refresh } from 'pixelarticons/react'
import {
  countdownParts,
  DELIVERY_METHOD_BY_ID,
  formatClock,
  formatDistance,
  formatDuration,
  formatLossRate,
  progressPercent,
} from '../lib/delivery'
import type { Message, Profile, PublicProfile } from '../lib/types'
import { Avatar, ModeIcon } from './ui'

interface MessageItemProps {
  message: Message
  friend: PublicProfile
  me: Profile
  nowMs: number
  onResend: (message: Message) => void
}

function countdownAria(remainingMs: number): string {
  const parts = countdownParts(remainingMs)
  const chunks: string[] = []
  if (parts.days) chunks.push(`${parts.days} 天`)
  if (parts.hours) chunks.push(`${parts.hours} 小时`)
  if (parts.minutes) chunks.push(`${parts.minutes} 分`)
  chunks.push(`${parts.seconds} 秒`)
  return chunks.join(' ')
}

export function MessageItem({ message, friend, me, nowMs, onResend }: MessageItemProps) {
  const mine = message.senderId === me.id
  const method = DELIVERY_METHOD_BY_ID[message.methodId]
  const deliverAtMs = new Date(message.deliverAt).getTime()
  const remainingMs = Math.max(0, deliverAtMs - nowMs)
  const countdown = countdownParts(remainingMs)
  const avatar = mine ? me : friend
  const rowLabel =
    message.status === 'delivered'
      ? `${mine ? '你' : friend.nickname} 已送达的消息：${message.body ?? ''}`
      : message.status === 'lost'
        ? `${mine ? '你' : friend.nickname} 寄出的${method.name}消息在路上丢失了`
        : `${mine ? '你' : friend.nickname} 寄出的${method.name}消息正在路上，距离送达还有 ${countdownAria(remainingMs)}`

  const progressEndMs =
    message.status === 'lost' && message.resolvedAt
      ? new Date(message.resolvedAt).getTime()
      : deliverAtMs
  const progress = progressPercent(
    message.createdAt,
    new Date(progressEndMs).toISOString(),
    Math.min(nowMs, progressEndMs),
  )

  const distanceText = `约 ${formatDistance(message.distanceKm)} 公里${
    message.sameCity ? '（同城估算）' : ''
  }`

  return (
    <article
      className={`message-row ${mine ? 'is-mine' : 'is-theirs'}`}
      data-testid="message"
      data-status={message.status}
      data-mine={mine ? 'true' : 'false'}
      data-method={message.methodId}
      aria-label={rowLabel}
    >
      <Avatar
        preset={avatar.avatarPreset}
        path={avatar.avatarPath}
        size={36}
        className="message-avatar"
      />
      <div className="message-content">
        {message.status === 'delivered' ? (
          <>
            <div
              className={`message-bubble bubble-delivered ${mine ? 'bubble-mine' : 'bubble-theirs'}`}
              data-testid="message-body"
            >
              {message.body ?? ''}
            </div>
            <div className="message-meta">
              <span className="message-method-tag">
                <ModeIcon methodId={message.methodId} size={22} />
                <span>{method.name}</span>
              </span>
              <span className="message-delivered-tag">
                <Check width={14} height={14} aria-hidden="true" />
                已送达 · {formatClock(message.deliverAt)}
              </span>
            </div>
          </>
        ) : message.status === 'lost' ? (
          <div
            className={`delivery-card delivery-card-lost ${mine ? 'card-mine' : 'card-theirs'}`}
            data-method={message.methodId}
            data-testid="lost-card"
          >
            <div className="delivery-card-head">
              <ModeIcon methodId={message.methodId} size={46} />
              <div className="delivery-title">
                <span className="delivery-kicker">这封信没能抵达</span>
                <strong>{mine ? '你寄出的信在路上丢失了' : '一封信在路上丢失了'}</strong>
              </div>
              <span className="ticket-stamp stamp-lost">丢失</span>
            </div>
            {mine && message.body ? (
              <p className="card-message-body card-message-lost">{message.body}</p>
            ) : (
              <div className="sealed-letter sealed-letter-lost">
                <span className="sealed-letter-icon" aria-hidden="true">
                  <Lock width={26} height={26} />
                </span>
                <span>
                  <strong>信的内容没有被打开</strong>
                  <small>它没能送到你手上，正文不会显示。</small>
                </span>
              </div>
            )}
            <p className="loss-note">
              {mine
                ? '没关系，把内容放回输入框，换一种方式再寄一次吧。'
                : '这封信在途中走丢了。等寄信人重新寄一封吧。'}
            </p>
            <div className="delivery-facts">
              <span>{distanceText}</span>
              <span>{method.name}</span>
              <span>寄出于 {formatClock(message.createdAt)}</span>
              {message.resolvedAt ? (
                <span>丢失于 {formatClock(message.resolvedAt)}</span>
              ) : null}
            </div>
            {mine && message.body ? (
              <button
                type="button"
                className="btn btn-ghost btn-small resend-button"
                onClick={() => onResend(message)}
              >
                <Refresh width={17} height={17} aria-hidden="true" />
                放回输入框，重新寄送
              </button>
            ) : null}
          </div>
        ) : (
          <div
            className={`delivery-card delivery-card-transit ${mine ? 'card-mine' : 'card-theirs'}`}
            data-method={message.methodId}
            data-testid="transit-card"
          >
            <div className="delivery-card-head">
              <span className="moving-icon">
                <ModeIcon methodId={message.methodId} size={46} />
              </span>
              <div className="delivery-title">
                <span className="delivery-kicker">
                  {mine ? '你的信正在路上' : `${friend.nickname} 寄来一封信`}
                </span>
                <strong>
                  {mine
                    ? `乘坐「${method.name}」出发啦`
                    : `一封乘坐「${method.name}」的信正在路上`}
                </strong>
              </div>
              <span className="ticket-stamp stamp-transit">在途</span>
            </div>

            {mine ? (
              <p className="card-message-body">{message.body ?? ''}</p>
            ) : (
              <div className="sealed-letter">
                <span className="sealed-letter-icon" aria-hidden="true">
                  <Lock width={26} height={26} />
                </span>
                <span>
                  <strong>信的内容封得好好的</strong>
                  <small>等它抵达，再拆开看吧。</small>
                </span>
              </div>
            )}

            <div className="countdown-panel">
              <span className="countdown-caption">距离送达还有</span>
              <div
                className="countdown-display pixel-num"
                data-testid="countdown"
                aria-label={`距离送达还有 ${countdownAria(remainingMs)}`}
              >
                {countdown.days > 0 ? (
                  <span className="countdown-days">
                    {countdown.days}
                    <small>天</small>
                  </span>
                ) : null}
                <span className="countdown-clock">{countdown.hms}</span>
              </div>
              <div
                className="progress-track"
                role="progressbar"
                aria-label="寄送进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
              >
                <span className="progress-fill" style={{ width: `${progress}%` }} />
              </div>
              <div className="progress-legend">
                <span>出发 · {formatClock(message.createdAt)}</span>
                <span>预计到达 · {formatClock(message.deliverAt)}</span>
              </div>
            </div>

            <div className="delivery-facts">
              <span>{distanceText}</span>
              <span>全程约 {formatDuration(message.durationSeconds)}</span>
              <span>丢失率 {formatLossRate(method)}</span>
            </div>
          </div>
        )}
      </div>
    </article>
  )
}
