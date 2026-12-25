import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Lock, MailOpen } from 'pixelarticons/react'
import { backend, isDemoMode } from '../backend'
import { AuthMinimalLayout } from '../components/AuthLayout'
import { InlineError } from '../components/ui'
import { friendlyMessage } from '../lib/errors'
import { useAuth } from '../state/AuthProvider'
import { useToast } from '../state/ToastProvider'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const { startRecovery } = useAuth()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const normalized = email.trim().toLowerCase()
    if (!EMAIL_PATTERN.test(normalized)) {
      setError('邮箱格式看起来不太对，再检查一下吧。')
      return
    }
    setError('')
    setBusy(true)
    try {
      await backend!.auth.requestPasswordReset(normalized)
      if (isDemoMode) {
        startRecovery()
      } else {
        setSent(true)
      }
    } catch (err) {
      setError(friendlyMessage(err))
      console.error(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthMinimalLayout>
      <div className="auth-card pixel-card">
        <p className="eyebrow">FORGOT YOUR KEY?</p>
        <h2>{sent ? '去看看邮箱吧' : '把密码忘在便利店了？'}</h2>
        {sent ? (
          <>
            <span className="auth-card-icon" aria-hidden="true">
              <MailOpen width={42} height={42} />
            </span>
            <p className="auth-sub">
              如果 <strong>{email.trim()}</strong> 已经注册，你会收到一封重置密码的邮件。请在同一台浏览器里点开邮件里的链接。
            </p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => navigate('/login')}
            >
              好的，回登录页
            </button>
          </>
        ) : (
          <>
            <p className="auth-sub">告诉我注册时的邮箱，我会寄一封重置密码的信过去。</p>
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <label className="field" htmlFor="forgot-email">
                <span className="field-label">注册邮箱</span>
                <input
                  id="forgot-email"
                  className="text-input"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={busy}
                />
              </label>
              <InlineError>{error}</InlineError>
              <button type="submit" className="btn btn-primary btn-block btn-large" disabled={busy}>
                {busy ? '正在寄出…' : '寄出重置邮件'}
              </button>
            </form>
            <div className="auth-link-row">
              <Link to="/login">
                <ArrowLeft width={16} height={16} aria-hidden="true" /> 回去登录
              </Link>
            </div>
          </>
        )}
      </div>
    </AuthMinimalLayout>
  )
}

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const { finishRecovery, signOut } = useAuth()
  const { toast } = useToast()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (password.length < 8) {
      setError('新密码至少需要 8 位，最好混合字母和数字。')
      return
    }
    if (password !== confirm) {
      setError('两次输入的新密码不一样。')
      return
    }
    setError('')
    setBusy(true)
    try {
      await backend!.auth.updatePassword(password)
      finishRecovery()
      toast('新密码设置成功，欢迎回来。', 'success')
      navigate('/', { replace: true })
    } catch (err) {
      setError(friendlyMessage(err))
      console.error(err)
    } finally {
      setBusy(false)
    }
  }

  async function handleLeave() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <AuthMinimalLayout>
      <div className="auth-card pixel-card">
        <span className="auth-card-icon" aria-hidden="true">
          <Lock width={42} height={42} />
        </span>
        <p className="eyebrow">A FRESH KEY</p>
        <h2>重新设一把钥匙</h2>
        <p className="auth-sub">
          {isDemoMode
            ? '本地演示模式不需要邮件验证，直接为新密码上锁吧。'
            : '重置链接已经验证成功。设好新密码，就可以继续进店啦。'}
        </p>
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label className="field" htmlFor="reset-password">
            <span className="field-label">
              新密码 <small>至少 8 位</small>
            </span>
            <input
              id="reset-password"
              className="text-input"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              maxLength={72}
              disabled={busy}
            />
          </label>
          <label className="field" htmlFor="reset-confirm">
            <span className="field-label">再输一次新密码</span>
            <input
              id="reset-confirm"
              className="text-input"
              type="password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="new-password"
              maxLength={72}
              disabled={busy}
            />
          </label>
          <InlineError>{error}</InlineError>
          <button type="submit" className="btn btn-primary btn-block btn-large" disabled={busy}>
            {busy ? '正在换锁…' : '设置新密码'}
          </button>
        </form>
        <div className="auth-link-row">
          <button type="button" className="btn btn-text btn-small" onClick={() => void handleLeave()}>
            <ArrowLeft width={16} height={16} aria-hidden="true" /> 先不换了，回登录页
          </button>
        </div>
      </div>
    </AuthMinimalLayout>
  )
}
