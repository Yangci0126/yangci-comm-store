import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Heart, Logout, Refresh } from 'pixelarticons/react'
import { backend, isDemoMode } from '../backend'
import { ProfileForm } from '../components/ProfileForm'
import { InlineError, PixelLoader, UidCopy } from '../components/ui'
import { formatDateTime } from '../lib/delivery'
import type { Profile } from '../lib/types'
import { useAuth } from '../state/AuthProvider'
import { useToast } from '../state/ToastProvider'

function DemoPanel() {
  const { toast } = useToast()
  const [armed, setArmed] = useState(() => backend?.demo?.isNextLossArmed() ?? false)

  if (!backend?.demo) return null

  function handleArm() {
    backend!.demo!.armNextLoss()
    setArmed(true)
    toast('好，下一封寄出的信一定会在路上丢失（仅本地演示）。', 'info')
  }

  function handleReset() {
    const confirmed = window.confirm(
      '确定要清空本地演示数据吗？所有演示账号、好友和消息都会消失，此操作不能撤销。',
    )
    if (!confirmed) return
    backend!.demo!.resetAllData()
    window.location.hash = '#/login'
    window.location.reload()
  }

  return (
    <section className="account-card pixel-card demo-tools-card">
      <div className="account-card-head">
        <span className="account-card-icon">
          <Refresh width={24} height={24} aria-hidden="true" />
        </span>
        <div>
          <p className="eyebrow">LOCAL DEMO TOOLS</p>
          <h2>本地演示工具</h2>
        </div>
      </div>
      <p className="form-hint">
        这些开关只在本地演示模式出现。线上版本不会提供改概率或强制丢信的入口。
      </p>
      <div className="demo-tool-row">
        <button type="button" className="btn btn-ghost btn-small" onClick={handleArm} disabled={armed}>
          {armed ? '已设置：下一封信必定丢失' : '让下一封信必定丢失'}
        </button>
        <button type="button" className="btn btn-text btn-small btn-danger-text" onClick={handleReset}>
          清空本地演示数据
        </button>
      </div>
    </section>
  )
}

export function ProfilePage() {
  const navigate = useNavigate()
  const { profile, setProfile, session, signOut, profileLoading, profileError, refreshProfile } = useAuth()
  const { toast } = useToast()
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    if (isDemoMode) window.scrollTo({ top: 0 })
  }, [])

  if (profileLoading && !profile) {
    return (
      <div className="page-state">
        <PixelLoader label="正在翻开你的小档案…" />
      </div>
    )
  }
  if (!profile) {
    return (
      <div className="page-state">
        <InlineError>{profileError ?? '没有找到你的个人资料。'}</InlineError>
        <button type="button" className="btn btn-ghost" onClick={() => void refreshProfile()}>
          再试一次
        </button>
      </div>
    )
  }

  async function handleSaved(saved: Profile) {
    setProfile(saved)
  }

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
      toast('已退出登录，下次再来逛呀。', 'info')
      navigate('/login', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="page profile-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">MY LITTLE PROFILE</p>
          <h1>我的小档案</h1>
          <p className="page-subtitle">头像、昵称和城市都可以随时修改，UID 会一直跟着你。</p>
        </div>
        <span className="heading-sticker heading-sticker-pink" aria-hidden="true">
          <Heart width={28} height={28} />
        </span>
      </header>

      <section className="profile-card pixel-card">
        <ProfileForm mode="profile" initialProfile={profile} onSaved={handleSaved} />
      </section>

      <div className="profile-secondary-grid">
        <section className="account-card pixel-card">
          <div className="account-card-head">
            <span className="account-card-icon">
              <Heart width={24} height={24} aria-hidden="true" />
            </span>
            <div>
              <p className="eyebrow">ACCOUNT</p>
              <h2>小店账本</h2>
            </div>
          </div>
          <dl className="account-list">
            <div>
              <dt>登录邮箱</dt>
              <dd>{session?.email ?? '—'}</dd>
            </div>
            <div>
              <dt>专属 UID</dt>
              <dd>
                <UidCopy uid={profile.uid} compact />
              </dd>
            </div>
            <div>
              <dt>入店时间</dt>
              <dd>{formatDateTime(profile.createdAt)}</dd>
            </div>
            <div>
              <dt>常驻城市</dt>
              <dd>{profile.cityName || '还没有选择'}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            <Logout width={18} height={18} aria-hidden="true" />
            {signingOut ? '正在关灯…' : '退出登录'}
          </button>
        </section>
        {isDemoMode ? (
          <DemoPanel />
        ) : (
          <section className="account-card pixel-card account-note">
            <div className="account-card-head">
              <span className="account-card-icon account-card-icon-yellow">
                <Heart width={24} height={24} aria-hidden="true" />
              </span>
              <div>
                <p className="eyebrow">A SMALL REMINDER</p>
                <h2>小店温馨提示</h2>
              </div>
            </div>
            <p>
              城市只精确到市，用来估算两座城市的直线距离。你的精确位置不会被保存，也不会展示给朋友。
            </p>
            <p>
              消息一旦寄出，通讯方式和送达时间就锁定了；即使换城市也不会改变在途的那封信。
            </p>
          </section>
        )}
      </div>
    </div>
  )
}
