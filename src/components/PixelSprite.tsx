import type { CSSProperties } from 'react'
import type { SpriteData } from '../sprites/avatarSprites'

interface PixelSpriteProps {
  sprite: SpriteData
  size?: number | string
  label?: string
  className?: string
  style?: CSSProperties
}

export function PixelSprite({ sprite, size = 48, label, className, style }: PixelSpriteProps) {
  const height = sprite.rows.length
  const width = Math.max(...sprite.rows.map((row) => row.length))
  // Merge horizontal runs, which keeps the SVG light even in long lists.
  const runs: { x: number; y: number; w: number; fill: string }[] = []
  sprite.rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const char = row[x]!
      let end = x + 1
      while (end < row.length && row[end] === char) end++
      const fill = char === '.' ? undefined : sprite.palette[char]
      if (fill) runs.push({ x, y, w: end - x, fill })
      x = end
    }
  })

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${width} ${height}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
      style={{ display: 'block', flexShrink: 0, imageRendering: 'pixelated', ...style }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {runs.map((run, index) => (
        <rect key={index} x={run.x} y={run.y} width={run.w} height={1} fill={run.fill} />
      ))}
    </svg>
  )
}
