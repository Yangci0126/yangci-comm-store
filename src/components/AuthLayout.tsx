import type { ReactNode } from 'react'
import { Clock, Heart, MapPin } from 'pixelarticons/react'
import { StoreScene } from './StoreScene'
import { Brand, ModeIcon } from './ui'

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <section className="auth-showcase" aria-label="小店介绍">
        <div className="auth-showcase-top">
          <Brand />
          <span className="open-pill">OPEN 24H</span>
        </div>
        <div className="auth-copy">
          <p className="eyebrow">A LITTLE SLOW POST OFFICE</p>
          <h1>
            把想说的话，
            <br />
            交给风、马蹄和信鸽。
          </h1>
          <p className="auth-lead">
            在 YangCi 的通讯便利店，挑一种通讯方式，把消息慢慢寄给朋友。它会准时到，也可能……在半路走丢。
          </p>
        </div>
        <div className="auth-scene-wrap">
          <StoreScene className="auth-scene" />
        </div>
        <div className="auth-feature-row" aria-label="应用特色">
          <span className="auth-feature">
            <span className="feature-icon-row">
              <ModeIcon methodId="pigeon" size={26} />
              <ModeIcon methodId="train" size={26} />
              <ModeIcon methodId="internet" size={26} />
            </span>
            八种寄信方式
          </span>
          <span className="auth-feature">
            <MapPin width={22} height={22} aria-hidden="true" />
            按城市距离慢慢算
          </span>
          <span className="auth-feature">
            <Clock width={22} height={22} aria-hidden="true" />
            在途实时倒计时
          </span>
        </div>
        <div className="auth-showcase-foot">
          <span>慢慢寄，也会到。</span>
          <Heart width={18} height={18} aria-hidden="true" />
          <span>今日营业中</span>
        </div>
      </section>
      <main className="auth-panel">
        <div className="auth-mobile-brand">
          <Brand compact />
          <span className="open-pill">OPEN 24H</span>
        </div>
        {children}
        <p className="auth-footnote">小店会认真保管你的账户，但请别把重要的秘密交给信鸽。</p>
      </main>
    </div>
  )
}

export function AuthMinimalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-minimal">
      <span className="bg-pixel bg-pixel-a" aria-hidden="true" />
      <span className="bg-pixel bg-pixel-b" aria-hidden="true" />
      <span className="bg-pixel bg-pixel-c" aria-hidden="true" />
      <div className="auth-minimal-inner">
        <Brand />
        {children}
        <p className="auth-footnote">慢慢寄，也会到。</p>
      </div>
    </div>
  )
}
