import { Mail, MapPin, Store, Tools } from 'pixelarticons/react'

export function SetupScreen() {
  return (
    <div className="setup-page">
      <div className="setup-card pixel-card">
        <span className="setup-icon" aria-hidden="true">
          <Store width={52} height={52} />
        </span>
        <p className="eyebrow">YANGCI&apos;S COMMS STORE</p>
        <h1>小店还在等一张云端门牌</h1>
        <p className="setup-lead">
          现在还没有配置 Supabase，所以注册、好友和消息后台暂时不能营业。
        </p>
        <div className="setup-steps">
          <div className="setup-step">
            <span className="setup-step-icon">
              <Tools width={22} height={22} aria-hidden="true" />
            </span>
            <div>
              <strong>想直接看页面？</strong>
              <p>
                运行 <code>pnpm install</code> 后执行 <code>pnpm dev:demo</code>，会用本地演示后台打开整间小店。
              </p>
            </div>
          </div>
          <div className="setup-step">
            <span className="setup-step-icon setup-step-icon-blue">
              <Mail width={22} height={22} aria-hidden="true" />
            </span>
            <div>
              <strong>想正式营业？</strong>
              <p>
                在 <code>.env.local</code> 中设置 <code>VITE_SUPABASE_URL</code> 和{' '}
                <code>VITE_SUPABASE_ANON_KEY</code>，然后重新构建。部署步骤见 README。
              </p>
            </div>
          </div>
          <div className="setup-step">
            <span className="setup-step-icon setup-step-icon-pink">
              <MapPin width={22} height={22} aria-hidden="true" />
            </span>
            <div>
              <strong>别忘了数据库</strong>
              <p>把 supabase/migrations 里的迁移应用到项目，注册、好友和投递规则才会开始工作。</p>
            </div>
          </div>
        </div>
        <p className="setup-foot">配置好之后，这间可爱的小店就会正式开门。</p>
      </div>
    </div>
  )
}
