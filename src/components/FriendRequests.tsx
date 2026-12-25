import { Check, Close } from 'pixelarticons/react'
import { formatDateTime, formatUid } from '../lib/delivery'
import type { FriendRequest } from '../lib/types'
import { Avatar } from './ui'

interface IncomingRequestListProps {
  requests: FriendRequest[]
  busyId: string | null
  onRespond: (request: FriendRequest, accept: boolean) => void
  compact?: boolean
}

export function IncomingRequestList({
  requests,
  busyId,
  onRespond,
  compact = false,
}: IncomingRequestListProps) {
  return (
    <ul className={`request-list ${compact ? 'request-list-compact' : ''}`}>
      {requests.map((request) => {
        const busy = busyId === request.id
        return (
          <li key={request.id} className="request-row">
            <Avatar
              preset={request.other.avatarPreset}
              path={request.other.avatarPath}
              size={48}
            />
            <div className="request-copy">
              <strong>{request.other.nickname}</strong>
              <span className="request-meta">
                UID {formatUid(request.other.uid)} · {formatDateTime(request.createdAt)}
              </span>
              <span className="request-line">想加你为好友，一起慢慢寄信。</span>
            </div>
            <div className="request-actions">
              <button
                type="button"
                className="btn btn-primary btn-small"
                onClick={() => onRespond(request, true)}
                disabled={busyId !== null}
              >
                <Check width={16} height={16} aria-hidden="true" />
                {busy ? '正在同意…' : '同意'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => onRespond(request, false)}
                disabled={busyId !== null}
              >
                {!busy && <Close width={16} height={16} aria-hidden="true" />}
                婉拒
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
