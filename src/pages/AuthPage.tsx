import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Mail, MailOpen } from 'pixelarticons/react'
import { backend, isDemoMode } from '../backend'
import { AuthLayout } from '../components/AuthLayout'
import { InlineError } from '../components/ui'
import { asAppError, friendlyMessage } from '../lib/errors'
import { useToast } from '../state/ToastProvider'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [unconfirmedEmail, setUnconfirmedEmail] = useState('')
  const [pendingEmail, setPendingEmail] = useState('')
  const [resending, setResending] = useState(false)

  useEffect(() => {
    setError('')
    setUnconfirmedEmail('')
  }, [mode])

  async function resendVerification(targetEmail: string) {
    if (!targetEmail || resending) return
    setResending(true)
    try {
      await backend!.auth.resendConfirmation(targetEmail)
      toast('验证邮件又寄出一封啦，请查收。', 'success')
    } catch (err) {
      toast(friendlyMessage(err), 'error')
    } finally {
      setResending(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const normalizedEmail = email.trim().toLowerCase()
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError('邮箱格式看起来不太对，再检查一下吧。')
      return
    }
    if (mode === 'register') {
      if (password.length < 8) {
        setError('密码至少需要 8 位，最好混合字母和数字。')
        return
      }
      if (password !== confirmPassword) {
        setError('两次输入的密码不一样，再确认一下。')
        return
      }
    } else if (!password) {
      setError('请输入密码。')
      return
    }

    setError('')
    setUnconfirmedEmail('')
    setBusy(true)
    try {
      if (mode === 'login') {
        await backend!.auth.signIn(normalizedEmail, password)
        navigate('/', { replace: true })
      } else {
        const result = await backend!.auth.signUp(normalizedEmail, password)
        if (result.needsEmailConfirmation) {
          setPendingEmail(normalizedEmail)
        } else {
          navigate('/', { replace: true })
        }
      }
    } catch (err) {
      const code = asAppError(err).code
      if (code === 'EMAIL_NOT_CONFIRMED') setUnconfirmedEmail(normalizedEmail)
      setError(friendlyMessage(err))
      console.error(err)
    } finally {
      setBusy(false)
    }
  }

  if (pendingEmail) {
    return (
      <AuthLayout>
        <div className="auth-card pixel-card auth-pending">
          <span className="auth-card-icon" aria-hidden="true">
            <MailOpen width={42} height={42} />
          </span>
          <p className="eyebrow">ONE MORE STEP</p>
          <h2>去邮箱里取门牌吧</h2>
          <p className="auth-sub">
            验证邮件已经寄往 <strong>{pendingEmail}</strong>。点开邮件里的验证链接，就会自动回到小店，继续挂门牌、领 UID。
          </p>
          <div className="pending-tip">
            <Mail width={20} height={20} aria-hidden="true" />
            <span>没看到？翻翻垃圾邮件，或再让我寄一封。</span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => void resendVerification(pendingEmail)}
            disabled={resending}
          >
            {resending ? '正在重新寄出…' : '再寄一封验证邮件'}
          </button>
          <button
            type="button"
            className="btn btn-text btn-block"
            onClick={() => {
              setPendingEmail('')
              setPassword('')
              setConfirmPassword('')
            }}
          >
            <ArrowLeft width={18} height={18} aria-hidden="true" />
            返回，换个邮箱
          </button>
        </div>
      </AuthLayout>
    )
  }

  const isLogin = mode === 'login'
  return (
    <AuthLayout>
      <div className="auth-card pixel-card">
        {isDemoMode ? (
          <div className="demo-ribbon">
            <span className="demo-dot" aria-hidden="true" />
            本地演示模式 · 数据只保存在这个浏览器
          </div>
        ) : null}
        <p className="eyebrow">{isLogin ? 'WELCOME BACK' : 'NEW NEIGHBOR'}</p>
        <h2>{isLogin ? '欢迎回到小店' : '来领一张街坊门牌'}</h2>
        <p className="auth-sub">
          {isLogin
            ? '登录后，看看有哪些信正在路上。'
            : '注册后会立刻自动匹配一个 8 位 UID，再取个昵称就能进店。'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label className="field" htmlFor="auth-email">
            <span className="field-label">邮箱</span>
            <input
              id="auth-email"
              className="text-input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
              maxLength={254}
              disabled={busy}
            />
          </label>
          <label className="field" htmlFor="auth-password">
            <span className="field-label">
              密码 {isLogin ? '' : <small>至少 8 位</small>}
            </span>
            <span className="password-wrap">
              <input
                id="auth-password"
                className="text-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isLogin ? '输入密码' : '设一个只有你知道的密码'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                maxLength={72}
                disabled={busy}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                tabIndex={-1}
              >
                {showPassword ? '隐藏' : '显示'}
              </button>
            </span>
          </label>
          {!isLogin ? (
            <label className="field" htmlFor="auth-confirm">
              <span className="field-label">再输一次密码</span>
              <input
                id="auth-confirm"
                className="text-input"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="确认刚刚的密码"
                autoComplete="new-password"
                maxLength={72}
                disabled={busy}
              />
            </label>
          ) : null}

          {error ? (
            <div className="auth-error-wrap">
              <InlineError>{error}</InlineError>
              {unconfirmedEmail ? (
                <button
                  type="button"
                  className="btn btn-text btn-small"
                  onClick={() => void resendVerification(unconfirmedEmail)}
                  disabled={resending}
                >
                  {resending ? '正在重新寄出…' : '重新发送验证邮件'}
                </button>
              ) : null}
            </div>
          ) : null}

          <button type="submit" className="btn btn-primary btn-block btn-large" disabled={busy}>
            {busy ? '请稍等一下…' : isLogin ? '推门进店' : '领取我的 UID'}
          </button>
        </form>

        {isLogin ? (
          <div className="auth-link-row">
            <Link to="/forgot-password">把密码忘在店里了？</Link>
          </div>
        ) : null}

        <div className="auth-switch">
          {isLogin ? (
            <>
              还是新街坊？<Link to="/register">来领一张门牌</Link>
            </>
          ) : (
            <>
              已经有门牌了？<Link to="/login">直接推门进店</Link>
            </>
          )}
        </div>
      </div>
    </AuthLayout>
  )
}
