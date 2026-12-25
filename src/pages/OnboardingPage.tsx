import { useNavigate } from 'react-router-dom'
import { Heart } from 'pixelarticons/react'
import { Brand, ModeIcon, UidCopy } from '../components/ui'
import { ProfileForm } from '../components/ProfileForm'
import type { Profile } from '../lib/types'
import { useAuth } from '../state/AuthProvider'

export function OnboardingPage() {
  const navigate = useNavigate()
  const { profile, setProfile } = useAuth()
  if (!profile) return null

  async function handleSaved(saved: Profile) {
    setProfile(saved)
    navigate('/app', { replace: true })
  }

  return (
    <div className="onboarding-page">
      <header className="onboarding-top">
        <Brand />
        <span className="open-pill">新街坊登记处</span>
      </header>
      <main className="onboarding-main">
        <section className="onboarding-intro">
          <div>
            <p className="eyebrow">WELCOME, NEW NEIGHBOR</p>
            <h1>欢迎光临，新街坊！</h1>
            <p className="onboarding-lead">
              你的专属 UID 已经自动挂在门牌上啦。再花一分钟，给自己挑个头像、取个昵称，再告诉我你在哪座城市。
            </p>
            <div className="onboarding-uid">
              <span>你的门牌号码</span>
              <UidCopy uid={profile.uid} />
            </div>
          </div>
          <div className="onboarding-sticker" aria-hidden="true">
            <span className="sticker-tape" />
            <span className="sticker-row">
              <ModeIcon methodId="pigeon" size={42} />
              <ModeIcon methodId="horse" size={42} />
              <ModeIcon methodId="car" size={42} />
            </span>
            <strong>慢慢寄，也会到</strong>
            <small>YANGCI&apos;S COMMS STORE</small>
          </div>
        </section>

        <section className="onboarding-card pixel-card" aria-label="设置个人资料">
          <ProfileForm mode="onboarding" initialProfile={profile} onSaved={handleSaved} />
        </section>
      </main>
      <footer className="onboarding-foot">
        <Heart width={16} height={16} aria-hidden="true" />
        <span>门牌挂好之后，就可以按 UID 去找朋友啦。</span>
      </footer>
    </div>
  )
}
