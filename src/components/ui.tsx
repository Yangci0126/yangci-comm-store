import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Loader, SquareAlert, Store } from 'pixelarticons/react'
import { backend } from '../backend'
import { AVATAR_SPRITES } from '../sprites/avatarSprites'
import { MODE_SPRITES } from '../sprites/modeSprites'
import { DELIVERY_METHOD_BY_ID, formatUid } from '../lib/delivery'
import type { AvatarPresetId, DeliveryMethodId } from '../lib/types'
import { copyText } from '../lib/clipboard'
import { useToast } from '../state/ToastProvider'
import { PixelSprite } from './PixelSprite'

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link className={`brand ${compact ? 'brand-compact' : ''}`} to="/" aria-label="YangCi的通讯便利店">
      <span className="brand-mark" aria-hidden="true">
        <Store width={30} height={30} />
        <span className="brand-mark-dot" />
      </span>
      <span className="brand-copy">
        <span className="brand-small">YangCi的</span>
        <span className="brand-large">通讯便利店</span>
      </span>
    </Link>
  )
}

interface AvatarProps {
  preset: AvatarPresetId
  path: string | null
  size?: number
  className?: string
  label?: string
  srcOverride?: string | null
}

export function Avatar({
  preset,
  path,
  size = 48,
  className = '',
  label,
  srcOverride = null,
}: AvatarProps) {
  const [broken, setBroken] = useState(false)
  const src = srcOverride ?? (!broken && path ? backend?.getAvatarUrl(path) : null)
  const style = {
    width: size,
    height: size,
    backgroundColor: AVATAR_SPRITES[preset].bg,
    '--avatar-size': `${size}px`,
  } as CSSProperties
  return (
    <span
      className={`avatar ${className}`}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {src ? (
        <img src={src} alt="" draggable={false} onError={() => setBroken(true)} />
      ) : (
        <PixelSprite sprite={AVATAR_SPRITES[preset]} size="100%" />
      )}
    </span>
  )
}

interface ModeIconProps {
  methodId: DeliveryMethodId
  size?: number
  className?: string
  label?: boolean
}

export function ModeIcon({ methodId, size = 36, className = '', label = false }: ModeIconProps) {
  const name = DELIVERY_METHOD_BY_ID[methodId].name
  return (
    <span
      className={`mode-icon ${className}`}
      data-method={methodId}
      style={{ width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label ? `${name}图标` : undefined}
      aria-hidden={label ? undefined : true}
    >
      <PixelSprite sprite={MODE_SPRITES[methodId]} size={Math.round(size * 0.82)} />
    </span>
  )
}

export function UidCopy({
  uid,
  compact = false,
  light = false,
}: {
  uid: string
  compact?: boolean
  light?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const { toast } = useToast()

  async function handleCopy() {
    const ok = await copyText(uid)
    if (!ok) {
      toast('复制没有成功，可以长按 UID 手动复制。', 'error')
      return
    }
    setCopied(true)
    toast('UID 已复制，去交给朋友吧。', 'success')
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <span className={`uid-copy ${compact ? 'uid-copy-compact' : ''} ${light ? 'uid-copy-light' : ''}`}>
      <span className="uid-label">UID</span>
      <span className="uid-digits pixel-num">{formatUid(uid)}</span>
      <button
        type="button"
        className="uid-copy-button"
        onClick={handleCopy}
        aria-label="复制 UID"
        title="复制 UID"
      >
        {copied ? <Check width={16} height={16} /> : <Copy width={16} height={16} />}
      </button>
    </span>
  )
}

export function PixelLoader({ label = '邮差正在赶来的路上…' }: { label?: string }) {
  return (
    <div className="pixel-loader" role="status" aria-live="polite">
      <Loader width={34} height={34} className="pixel-loader-icon" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function FullPageLoader({ label }: { label?: string }) {
  return (
    <div className="full-page-loader">
      <Brand />
      <PixelLoader label={label} />
    </div>
  )
}

export function InlineError({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <div className="inline-error" role="alert">
      <SquareAlert width={20} height={20} aria-hidden="true" />
      <span>{children}</span>
    </div>
  )
}
