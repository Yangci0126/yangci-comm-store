import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Store, User, UserPlus } from 'pixelarticons/react'
import { isDemoMode } from '../backend'
import { useAuth } from '../state/AuthProvider'
import { Brand, ModeIcon, UidCopy, Avatar } from './ui'

const NAV_ITEMS = [
  { to: '/app', label: '便利店大厅', icon: Store, end: true },
  { to: '/app/add', label: '添加好友', icon: UserPlus, end: false },
  { to: '/app/me', label: '我的资料', icon: User, end: false },
] as const

export function StoreLayout() {
  const { profile } = useAuth()
  const location = useLocation()
  const isChat = location.pathname.startsWith('/app/chat/')

  useEffect(() => {
    if (isChat) {
      document.title = '聊天 · YangCi的通讯便利店'
      return
    }
    const current = NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    )
    document.title = `${current?.label ?? '便利店大厅'} · YangCi的通讯便利店`
  }, [isChat, location.pathname])

  if (!profile) return null

  return (
    <div className={`app-shell ${isChat ? 'is-chat' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <Brand />
          {isDemoMode ? (
            <span className="demo-badge" title="本地演示模式：数据只保存在这个浏览器">
              <span className="demo-dot" aria-hidden="true" />
              本地演示
            </span>
          ) : (
            <span className="open-pill open-pill-small">OPEN 24H</span>
          )}
        </div>

        <nav className="side-nav" aria-label="主导航">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `side-nav-item ${isActive ? 'is-active' : ''}`}
            >
              <Icon width={22} height={22} aria-hidden="true" />
              <span>{label}</span>
              <span className="side-nav-arrow" aria-hidden="true">
                →
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-profile">
          <div className="sidebar-profile-head">
            <Avatar preset={profile.avatarPreset} path={profile.avatarPath} size={46} />
            <div>
              <strong>{profile.nickname}</strong>
              <span>{profile.cityName || '还没选城市'} · 常驻街坊</span>
            </div>
          </div>
          <UidCopy uid={profile.uid} compact />
        </div>

        <div className="sidebar-tip">
          <ModeIcon methodId="pigeon" size={38} />
          <div>
            <strong>慢慢寄，也会到。</strong>
            <span>今日营业中 · 随时来寄信</span>
          </div>
        </div>
      </aside>

      <header className="mobile-header">
        <Brand compact />
        <div className="mobile-header-right">
          {isDemoMode ? <span className="demo-dot" title="本地演示模式" /> : null}
          <NavLink to="/app/me" className="mobile-avatar-link" aria-label="打开我的资料">
            <Avatar preset={profile.avatarPreset} path={profile.avatarPath} size={34} />
          </NavLink>
        </div>
      </header>

      <main className={`store-main ${isChat ? 'store-main-chat' : ''}`}>
        <Outlet />
      </main>

      <nav className="mobile-nav" aria-label="移动端主导航">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `mobile-nav-item ${isActive ? 'is-active' : ''}`}
          >
            <Icon width={22} height={22} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
