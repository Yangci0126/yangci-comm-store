import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Check, MapPin, Upload } from 'pixelarticons/react'
import { backend } from '../backend'
import {
  AVATAR_PRESETS,
  GENDER_LABELS,
  GENDERS,
  formatUid,
} from '../lib/delivery'
import {
  geolocationErrorMessage,
  getBrowserPosition,
  getCityByCode,
  nearestCity,
  type City,
} from '../lib/cities'
import { friendlyMessage } from '../lib/errors'
import { resizeAvatarToBlob } from '../lib/image'
import type { AvatarPresetId, Gender, Profile } from '../lib/types'
import { useToast } from '../state/ToastProvider'
import { Avatar, InlineError, UidCopy } from './ui'
import { CityPicker } from './CityPicker'

interface ProfileFormProps {
  mode: 'onboarding' | 'profile'
  initialProfile: Profile
  onSaved: (profile: Profile) => void | Promise<void>
}

export function ProfileForm({ mode, initialProfile, onSaved }: ProfileFormProps) {
  const { toast } = useToast()
  const fileInputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [nickname, setNickname] = useState(
    mode === 'onboarding' && initialProfile.nickname === '新朋友' ? '' : initialProfile.nickname,
  )
  const [gender, setGender] = useState<Gender>(initialProfile.gender)
  const [avatarPreset, setAvatarPreset] = useState<AvatarPresetId>(initialProfile.avatarPreset)
  const [avatarPath, setAvatarPath] = useState<string | null>(initialProfile.avatarPath)
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null)
  const [pendingPreview, setPendingPreview] = useState<string | null>(null)
  const [city, setCity] = useState<City | null>(() => getCityByCode(initialProfile.cityCode) ?? null)
  const [cityPickerOpen, setCityPickerOpen] = useState(false)
  const [locating, setLocating] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!pendingPreview) return
    return () => URL.revokeObjectURL(pendingPreview)
  }, [pendingPreview])

  const trimmedNickname = nickname.trim()
  const nicknameLength = Array.from(trimmedNickname).length
  const hasCustomAvatar = Boolean(pendingBlob || avatarPath)

  function handleNickname(event: ChangeEvent<HTMLInputElement>) {
    setNickname(event.target.value)
    if (formError) setFormError('')
  }

  function handleSelectPreset(id: AvatarPresetId) {
    setAvatarPreset(id)
    setPendingBlob(null)
    setPendingPreview(null)
    setAvatarPath(null)
    if (formError) setFormError('')
  }

  function handleRemoveCustom() {
    setPendingBlob(null)
    setPendingPreview(null)
    setAvatarPath(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    toast('已换回内置像素头像，记得保存。', 'info')
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setAvatarBusy(true)
    try {
      const blob = await resizeAvatarToBlob(file)
      if (pendingPreview) URL.revokeObjectURL(pendingPreview)
      const previewUrl = URL.createObjectURL(blob)
      setPendingBlob(blob)
      setPendingPreview(previewUrl)
      setAvatarPath(null)
      if (formError) setFormError('')
    } catch (error) {
      toast(friendlyMessage(error), 'error')
    } finally {
      setAvatarBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleLocate() {
    setLocating(true)
    try {
      const position = await getBrowserPosition()
      const nearest = nearestCity(position.coords.latitude, position.coords.longitude)
      if (!nearest) {
        toast('暂时没有找到合适的城市，请手动选择。', 'error')
        return
      }
      setCity(nearest.city)
      if (formError) setFormError('')
      toast(`定位到啦，已选择最近的收录城市：${nearest.city.name}。`, 'success')
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error) {
        toast(geolocationErrorMessage(error as GeolocationPositionError), 'error')
      } else {
        toast('这个浏览器暂时不能定位，请直接选择城市。', 'error')
      }
    } finally {
      setLocating(false)
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    if (nicknameLength < 1 || nicknameLength > 20) {
      setFormError('昵称需要 1～20 个字。')
      return
    }
    if (!city) {
      setFormError('先选一座城市，才能计算信的送达时间。')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      let nextPath = avatarPath
      if (pendingBlob) {
        nextPath = await backend!.uploadAvatar(pendingBlob)
      }
      const saved = await backend!.saveProfile({
        nickname: trimmedNickname,
        gender,
        avatarPreset,
        avatarPath: nextPath,
        cityCode: city.code,
        cityName: city.name,
        cityLat: city.lat,
        cityLng: city.lng,
      })
      const oldPath = initialProfile.avatarPath
      if (oldPath && oldPath !== saved.avatarPath) {
        void backend!.deleteAvatar(oldPath).catch((error) => console.warn(error))
      }
      setPendingBlob(null)
      setPendingPreview(null)
      setAvatarPath(saved.avatarPath)
      toast(mode === 'onboarding' ? '门牌挂好啦，欢迎进店！' : '小档案已经保存好啦。', 'success')
      await onSaved(saved)
    } catch (error) {
      console.error(error)
      setFormError(friendlyMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <form className={`profile-form profile-form-${mode}`} onSubmit={handleSubmit} noValidate>
        <div className="profile-avatar-pane">
          <div className="profile-avatar-stage">
            <span className="avatar-burst avatar-burst-one" aria-hidden="true" />
            <span className="avatar-burst avatar-burst-two" aria-hidden="true" />
            <Avatar
              preset={avatarPreset}
              path={avatarPath}
              srcOverride={pendingPreview}
              size={132}
              label="头像预览"
            />
            <span className="profile-avatar-tag pixel-num">ID · {formatUid(initialProfile.uid)}</span>
          </div>
          <div className="avatar-actions">
            <label
              className={`btn btn-ghost btn-small ${avatarBusy ? 'is-disabled' : ''}`}
              htmlFor={fileInputId}
              aria-disabled={avatarBusy || saving}
            >
              <Upload width={18} height={18} aria-hidden="true" />
              {avatarBusy ? '正在压缩…' : '上传自定义头像'}
            </label>
            <input
              ref={fileInputRef}
              id={fileInputId}
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFile}
              disabled={avatarBusy || saving}
            />
            {hasCustomAvatar ? (
              <button
                type="button"
                className="btn btn-text btn-small"
                onClick={handleRemoveCustom}
                disabled={saving}
              >
                换回像素头像
              </button>
            ) : null}
          </div>
          <p className="form-hint">
            内置八只小店常驻小伙伴，也可以上传 JPG、PNG 或 WebP，自动裁成 256×256 的方形头像。
          </p>

          <fieldset className="preset-fieldset">
            <legend>内置像素头像</legend>
            <div className="preset-grid">
              {AVATAR_PRESETS.map((preset) => {
                const selected = !hasCustomAvatar && avatarPreset === preset.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-option ${selected ? 'is-selected' : ''}`}
                    onClick={() => handleSelectPreset(preset.id)}
                    aria-pressed={selected}
                    aria-label={`选择${preset.name}头像`}
                    title={preset.name}
                    disabled={saving}
                  >
                    <Avatar preset={preset.id} path={null} size={44} />
                    {selected ? (
                      <span className="preset-check" aria-hidden="true">
                        <Check width={12} height={12} />
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
            <p className="form-hint preset-name">
              {AVATAR_PRESETS.find((preset) => preset.id === avatarPreset)?.name}
            </p>
          </fieldset>
        </div>

        <div className="profile-fields">
          <div className="field">
            <label className="field-label" htmlFor="profile-nickname">
              昵称 <small>1–20 个字</small>
            </label>
            <input
              id="profile-nickname"
              className="text-input"
              type="text"
              value={nickname}
              onChange={handleNickname}
              placeholder="街坊怎么称呼你？"
              autoComplete="nickname"
              maxLength={40}
              disabled={saving}
              aria-invalid={Boolean(formError && nicknameLength > 20)}
            />
            <div className="field-foot">
              <span className="form-hint">以后可以随时在“我的资料”里修改。</span>
              <span className={`char-count ${nicknameLength > 20 ? 'is-over' : ''}`}>
                {nicknameLength}/20
              </span>
            </div>
          </div>

          <fieldset className="gender-fieldset">
            <legend className="field-label">性别</legend>
            <div className="gender-options" role="radiogroup" aria-label="性别">
              {GENDERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={gender === value}
                  className={`gender-option ${gender === value ? 'is-selected' : ''}`}
                  onClick={() => setGender(value)}
                  disabled={saving}
                >
                  {GENDER_LABELS[value]}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="field">
            <span className="field-label">
              当前城市 <small>用来估算城市之间的距离</small>
            </span>
            <div className="city-current">
              <span className="city-pin" aria-hidden="true">
                <MapPin width={22} height={22} />
              </span>
              <div className="city-current-copy">
                {city ? (
                  <>
                    <strong>{city.name}</strong>
                    <span>{city.province === city.name ? '直辖市 / 特别行政区' : city.province}</span>
                  </>
                ) : (
                  <>
                    <strong>还没有选择城市</strong>
                    <span>发送消息前需要先设置哦</span>
                  </>
                )}
              </div>
              <button
                type="button"
                className="btn btn-small btn-ghost"
                onClick={() => setCityPickerOpen(true)}
                disabled={saving}
              >
                {city ? '换一座城市' : '选择城市'}
              </button>
            </div>
            <div className="city-actions">
              <button
                type="button"
                className="btn btn-text btn-small"
                onClick={handleLocate}
                disabled={locating || saving}
              >
                <MapPin width={17} height={17} aria-hidden="true" />
                {locating ? '正在找位置…' : '使用当前位置'}
              </button>
              <span className="form-hint">
                浏览器只把位置用来找最近的城市，不会保存精确坐标。
              </span>
            </div>
            <p className="form-hint city-calc-note">
              跨城按两座城市中心的球面直线距离估算；同城按 10 公里估算。距离不是导航里程。
            </p>
          </div>

          <InlineError>{formError}</InlineError>

          <div className="profile-submit-row">
            <button type="submit" className="btn btn-primary btn-large" disabled={saving || avatarBusy}>
              {saving
                ? '正在挂好门牌…'
                : mode === 'onboarding'
                  ? '挂好门牌，进店！'
                  : '保存小档案'}
            </button>
            {mode === 'onboarding' ? (
              <p className="form-hint">你的 UID 已经自动挂在门牌上啦。</p>
            ) : (
              <UidCopy uid={initialProfile.uid} compact />
            )}
          </div>
        </div>
      </form>

      <CityPicker
        open={cityPickerOpen}
        selectedCode={city?.code}
        onClose={() => setCityPickerOpen(false)}
        onSelect={(nextCity) => {
          setCity(nextCity)
          if (formError) setFormError('')
        }}
      />
    </>
  )
}
