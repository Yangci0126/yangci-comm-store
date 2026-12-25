import { AppError } from './errors'

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_SOURCE_BYTES = 8 * 1024 * 1024
const AVATAR_SIZE = 256

/** Centre-crop any JPG/PNG/WebP to a 256×256 WebP under 1 MB. */
export async function resizeAvatarToBlob(file: File): Promise<Blob> {
  if (!ACCEPTED_TYPES.includes(file.type)) throw new AppError('AVATAR_UNSUPPORTED')
  if (file.size > MAX_SOURCE_BYTES) throw new AppError('AVATAR_TOO_LARGE')

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new AppError('AVATAR_UNSUPPORTED')
  }

  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const sx = Math.max(0, (bitmap.width - side) / 2)
    const sy = Math.max(0, (bitmap.height - side) / 2)
    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_SIZE
    canvas.height = AVATAR_SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new AppError('AVATAR_UPLOAD_FAILED')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86))
    if (!blob) throw new AppError('AVATAR_UPLOAD_FAILED')
    if (blob.size > 1024 * 1024) throw new AppError('AVATAR_TOO_LARGE')
    return blob
  } finally {
    bitmap.close()
  }
}
