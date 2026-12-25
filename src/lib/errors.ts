export class AppError extends Error {
  code: string

  constructor(code: string, message?: string) {
    super(message ?? code)
    this.name = 'AppError'
    this.code = code
  }
}

const KNOWN_CODES = [
  'AUTH_REQUIRED',
  'INVALID_UID',
  'RATE_LIMITED',
  'USER_NOT_FOUND',
  'CANNOT_ADD_SELF',
  'ALREADY_FRIENDS',
  'REQUEST_ALREADY_SENT',
  'REQUEST_NOT_FOUND',
  'REQUEST_NOT_PENDING',
  'INVALID_REQUEST',
  'NOT_FRIENDS',
  'CITY_REQUIRED',
  'INVALID_NICKNAME',
  'INVALID_GENDER',
  'INVALID_AVATAR',
  'INVALID_CITY',
  'INVALID_METHOD',
  'INVALID_RECIPIENT',
  'INVALID_CLIENT_TOKEN',
  'INVALID_DURATION',
  'MESSAGE_EMPTY',
  'MESSAGE_TOO_LONG',
  'PROFILE_NOT_FOUND',
  'UID_GENERATION_FAILED',
  'PERMISSION_DENIED',
  'MIGRATION_MISSING',
  'CONFIG_ERROR',
  'NETWORK_ERROR',
  'INVALID_CREDENTIALS',
  'EMAIL_NOT_CONFIRMED',
  'EMAIL_EXISTS',
  'WEAK_PASSWORD',
  'INVALID_EMAIL',
  'SIGNUPS_DISABLED',
  'SAME_PASSWORD',
  'AVATAR_TOO_LARGE',
  'AVATAR_UNSUPPORTED',
  'AVATAR_UPLOAD_FAILED',
] as const

export function asAppError(error: unknown): AppError {
  if (error instanceof AppError) return error

  let message = ''
  let code = ''
  let status = 0
  if (typeof error === 'string') {
    message = error
  } else if (error && typeof error === 'object') {
    const e = error as { message?: unknown; code?: unknown; status?: unknown; error_description?: unknown }
    if (typeof e.message === 'string') message = e.message
    if (typeof e.code === 'string') code = e.code
    if (typeof e.status === 'number') status = e.status
    if (!message && typeof e.error_description === 'string') message = e.error_description
  }

  const upper = message.toUpperCase()
  for (const known of KNOWN_CODES) {
    if (upper.includes(known)) return new AppError(known, message)
  }

  if (/invalid login credentials|invalid credentials/i.test(message)) return new AppError('INVALID_CREDENTIALS', message)
  if (/email not confirmed|email.*not.*verified/i.test(message)) return new AppError('EMAIL_NOT_CONFIRMED', message)
  if (/user already registered|already been registered|user already exists|email exists/i.test(message)) return new AppError('EMAIL_EXISTS', message)
  if (/password should be at least|password is too short|weak password/i.test(message)) return new AppError('WEAK_PASSWORD', message)
  if (/should be different from the old password/i.test(message)) return new AppError('SAME_PASSWORD', message)
  if (/unable to validate email|invalid email|email address.*invalid/i.test(message)) return new AppError('INVALID_EMAIL', message)
  if (/signups not allowed|signup.*disabled/i.test(message)) return new AppError('SIGNUPS_DISABLED', message)
  if (/rate limit|security purposes|too many requests|request this after/i.test(message)) return new AppError('RATE_LIMITED', message)
  if (/failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(message)) return new AppError('NETWORK_ERROR', message)
  if (/could not find the function|schema cache|does not exist/i.test(message)) return new AppError('MIGRATION_MISSING', message)
  if (/permission denied/i.test(message)) return new AppError('PERMISSION_DENIED', message)
  if (/invalid api key|supabase url is required|supabasekey is required/i.test(message)) return new AppError('CONFIG_ERROR', message)
  if (/bucket not found|object not found|payload too large|mime type/i.test(message)) return new AppError('AVATAR_UPLOAD_FAILED', message)
  if (/auth session missing|jwt expired|invalid jwt|refresh token/i.test(message)) return new AppError('AUTH_REQUIRED', message)
  if (status === 401) return new AppError('AUTH_REQUIRED', message)

  return new AppError(code && code.startsWith('P') ? 'UNKNOWN' : 'UNKNOWN', message)
}

const FRIENDLY: Record<string, string> = {
  AUTH_REQUIRED: '登录状态已过期，请重新登录。',
  INVALID_UID: 'UID 应该是 8 位数字。',
  RATE_LIMITED: '操作有点快，请休息一会儿再试。',
  USER_NOT_FOUND: '没有找到这个 UID 的街坊。',
  CANNOT_ADD_SELF: '这是你自己的 UID 呀。',
  ALREADY_FRIENDS: '你们已经是好友啦。',
  REQUEST_ALREADY_SENT: '申请已经寄出，正等对方回应。',
  REQUEST_NOT_FOUND: '这份好友申请已经失效了。',
  REQUEST_NOT_PENDING: '这份好友申请已经处理过了。',
  INVALID_REQUEST: '这个操作不太对，请再试一次。',
  NOT_FRIENDS: '只有成为好友后，才能互相寄信。',
  CITY_REQUIRED: '需要先设置城市，才能计算送达时间。',
  INVALID_NICKNAME: '昵称需要 1～20 个字。',
  INVALID_GENDER: '请选择一个性别选项。',
  INVALID_AVATAR: '头像没有保存成功，请换一张试试。',
  INVALID_CITY: '请从列表里选择一个城市。',
  INVALID_METHOD: '这个通讯方式暂时不可用。',
  INVALID_RECIPIENT: '收信人似乎不对。',
  INVALID_CLIENT_TOKEN: '发送标识无效，请再试一次。',
  MESSAGE_EMPTY: '先写点内容再寄出吧。',
  MESSAGE_TOO_LONG: '消息最多 1000 个字。',
  PROFILE_NOT_FOUND: '没有找到你的个人资料，请重新登录。',
  UID_GENERATION_FAILED: 'UID 生成失败了，请稍后再注册。',
  PERMISSION_DENIED: '没有权限执行这个操作。',
  MIGRATION_MISSING: '服务端还没有初始化，请检查数据库迁移是否执行。',
  CONFIG_ERROR: 'Supabase 配置不正确，请检查环境变量。',
  NETWORK_ERROR: '网络好像打了个盹，请检查连接后再试。',
  INVALID_CREDENTIALS: '邮箱或密码不对，再检查一下吧。',
  EMAIL_NOT_CONFIRMED: '邮箱还没验证，先去收件箱点一下验证链接。',
  EMAIL_EXISTS: '这个邮箱已经注册过啦，可以直接登录。',
  WEAK_PASSWORD: '密码至少需要 8 位，最好混合字母和数字。',
  SAME_PASSWORD: '新密码不能和旧密码一样。',
  INVALID_EMAIL: '邮箱格式看起来不太对。',
  SIGNUPS_DISABLED: '便利店暂时没有开放注册，请稍后再来。',
  AVATAR_TOO_LARGE: '头像图片太大了，请换一张小一点的。',
  AVATAR_UNSUPPORTED: '头像只支持 JPG、PNG 或 WebP 图片。',
  AVATAR_UPLOAD_FAILED: '头像没有上传成功，请稍后再试。',
  UNKNOWN: '出了点小状况，请稍后再试。',
}

export function friendlyMessage(error: unknown): string {
  const appError = asAppError(error)
  return FRIENDLY[appError.code] ?? FRIENDLY.UNKNOWN!
}
