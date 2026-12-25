import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { completeProfile, createTestDb, makeFriends, type TestDb } from './sqlHarness'

let t: TestDb
beforeAll(async () => {
  t = await createTestDb()
})
afterAll(async () => {
  await t.close()
})

describe('SQL core flow', () => {
  it('migrates, creates profiles and talks through RPCs', async () => {
    const alice = await t.createUser('alice@example.com')
    const bob = await t.createUser('bob@example.com')
    expect(alice.uid).toMatch(/^[1-9]\d{7}$/)
    expect(bob.uid).not.toBe(alice.uid)

    const aliceProfile = await completeProfile(t, alice.id, {
      nickname: '爱丽丝',
      cityCode: '110000',
      cityName: '北京市',
      cityLat: 39.9042,
      cityLng: 116.4074,
    })
    await completeProfile(t, bob.id, {
      nickname: '鲍勃',
      cityCode: '310000',
      cityName: '上海市',
      cityLat: 31.2304,
      cityLng: 121.4737,
    })
    expect(aliceProfile.nickname).toBe('爱丽丝')

    await makeFriends(t, alice, bob)
    const overview = await t.rpc<{ friends: { id: string }[] }>(alice.id, 'get_friend_overview')
    expect(overview.friends).toHaveLength(1)
    expect(overview.friends[0]!.id).toBe(bob.id)

    const conv = await t.rpc<{ distanceKm: number }>(alice.id, 'get_conversation', [bob.id])
    expect(conv.distanceKm).toBeGreaterThan(1000)

    const message = await t.rpc<{ id: string; status: string; body: string }>(alice.id, 'send_message', [
      bob.id,
      '你好呀，上海的朋友',
      'car',
      crypto.randomUUID(),
    ])
    expect(message.status).toBe('transit')
    expect(message.body).toBe('你好呀，上海的朋友')

    const bobView = await t.rpc<{ messages: { body: string | null; status: string }[] }>(
      bob.id,
      'get_conversation',
      [alice.id],
    )
    expect(bobView.messages).toHaveLength(1)
    expect(bobView.messages[0]!.status).toBe('transit')
    expect(bobView.messages[0]!.body).toBeNull()
  })
})
