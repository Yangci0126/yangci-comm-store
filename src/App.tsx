import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Brand, FullPageLoader } from './components/ui'
import { StoreLayout } from './components/StoreLayout'
import { AddFriendPage } from './pages/AddFriendPage'
import { AuthPage } from './pages/AuthPage'
import { ChatPage } from './pages/ChatPage'
import { HomePage } from './pages/HomePage'
import { OnboardingPage } from './pages/OnboardingPage'
import { ForgotPasswordPage, ResetPasswordPage } from './pages/PasswordPages'
import { ProfilePage } from './pages/ProfilePage'
import { useAuth } from './state/AuthProvider'

const PUBLIC_PATHS = ['/login', '/register', '/forgot-password']

function ProfileLoadError({ message }: { message: string }) {
  const { refreshProfile, signOut } = useAuth()
  return (
    <div className="full-page-error">
      <Brand />
      <div className="full-page-error-card pixel-card">
        <p className="eyebrow">A LITTLE PAPERWORK PROBLEM</p>
        <h1>小档案没有翻出来</h1>
        <p>{message}</p>
        <div className="full-page-error-actions">
          <button type="button" className="btn btn-primary" onClick={() => void refreshProfile()}>
            再翻一次
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void signOut()}>
            重新登录
          </button>
        </div>
      </div>
    </div>
  )
}

function AppRoutes() {
  const location = useLocation()
  const {
    session,
    profile,
    authLoading,
    profileError,
    recovery,
  } = useAuth()

  if (authLoading) return <FullPageLoader label="正在打开小店的门…" />

  if (recovery) return <ResetPasswordPage />

  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  if (!profile) {
    if (profileError) return <ProfileLoadError message={profileError} />
    return <FullPageLoader label="正在找你的门牌…" />
  }

  if (!profile.onboardedAt) {
    if (location.pathname === '/onboarding') return <OnboardingPage />
    return <Navigate to="/onboarding" replace />
  }

  if (
    location.pathname === '/' ||
    location.pathname === '/onboarding' ||
    PUBLIC_PATHS.includes(location.pathname)
  ) {
    return <Navigate to="/app" replace />
  }

  return (
    <Routes>
      <Route path="/app" element={<StoreLayout />}>
        <Route index element={<HomePage />} />
        <Route path="add" element={<AddFriendPage />} />
        <Route path="me" element={<ProfilePage />} />
        <Route path="chat/:friendId" element={<ChatPage />} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  )
}

export default function App() {
  return <AppRoutes />
}
