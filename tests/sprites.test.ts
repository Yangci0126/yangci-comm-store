import { describe, expect, it } from 'vitest'
import { AVATAR_SPRITES } from '../src/sprites/avatarSprites'
import { MODE_SPRITES } from '../src/sprites/modeSprites'
import { AVATAR_PRESET_IDS, DELIVERY_METHODS } from '../src/lib/delivery'

describe('pixel sprites', () => {
  it('has one 12×12 avatar for every preset', () => {
    for (const id of AVATAR_PRESET_IDS) {
      const sprite = AVATAR_SPRITES[id]
      expect(sprite.rows).toHaveLength(12)
      for (const row of sprite.rows) expect(row).toHaveLength(12)
    }
  })

  it('has one 16×16 icon for every delivery method', () => {
    for (const method of DELIVERY_METHODS) {
      const sprite = MODE_SPRITES[method.id]
      expect(sprite.rows).toHaveLength(16)
      for (const row of sprite.rows) expect(row).toHaveLength(16)
    }
  })

  it('defines a colour for every non-transparent sprite pixel', () => {
    for (const sprite of [...Object.values(AVATAR_SPRITES), ...Object.values(MODE_SPRITES)]) {
      for (const row of sprite.rows) {
        for (const pixel of row) {
          if (pixel !== '.') expect(sprite.palette[pixel], `missing palette for ${pixel}`).toBeTruthy()
        }
      }
    }
  })
})
