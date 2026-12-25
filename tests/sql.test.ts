import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { calculateDurationSeconds, deliveryDistanceKm } from '../src/lib/delivery'
import {
  completeProfile,
  createTestDb,
  makeFriends,
  type TestDb,
} from './sqlHarness'

interface City { code: string; name: string; province: string; lat: number; lng: number }
const CITIES = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../src/data/china-cities.json'), 'utf8'),
) as City[]
const city = (code: string): City => CITIES.find((candidate) => candidate.code === code)!

let t: TestDb
beforeAll(async () => {
  t = await createTestDb()
})
afterAll(async () => {
  await t.close()
})

async function onboard(email: string, nickname: string, cityCode: string) {
  const user = await t.createUser(email)
  const place = city(cityCode)
  await completeProfile(t, user.id, {
    nickname,
    cityCode: place.code,
    cityName: place.name,
    cityLat: place.lat,
    cityLng: place.lng,
  })
  return user
}

function token() {
  return crypto.randomUUID()
}

describe('profiles, UID and friends', () => {
  it('auto-creates an 8-digit non-sequential UID for every account', async () => {
    const a = await t.createUser('uid-a@example.com')
    const b = await t.createUser('uid-b@example.com')
    expect(a.uid).toMatch(/^[1-9]\d{7}$/)
    expect(b.uid).toMatch(/^[1-9]\d{7}$/)
    expect(a.uid).not.toBe(b.uid)
    const anon = await t.rpc<Record<string, unknown>>(a.id, 'get_me')
    expect(anon.uid).toBe(a.uid)
    expect(anon.nickname).toBe('新朋友')
    expect(anon.onboardedAt).toBeNull()
  })

  it('validates profiles, keeps coordinates private and never leaks email or city', async () => {
    const a = await onboard('profile-a@example.com', '阿北', '110000')
    const b = await onboard('profile-b@example.com', '小沪', '310000')
    await expect(
      completeProfile(t, a.id, {
        nickname: '',
        cityCode: '110000',
        cityName: '北京市',
        cityLat: 40.2481,
        cityLng: 116.63287,
      }),
    ).rejects.toThrow(/INVALID_NICKNAME/)
    await expect(
      completeProfile(t, a.id, {
        nickname: '阿北',
        cityCode: '110000',
        cityName: '北京市',
        cityLat: 999,
        cityLng: 116.63287,
      }),
    ).rejects.toThrow(/INVALID_CITY/)

    const me = await t.rpc<Record<string, unknown>>(a.id, 'get_me')
    expect(me).toMatchObject({
      uid: a.uid,
      nickname: '阿北',
      cityCode: '110000',
      cityName: '北京市',
    })
    expect(me).not.toHaveProperty('cityLat')
    expect(me).not.toHaveProperty('cityLng')
    expect(JSON.stringify(me)).not.toContain('profile-a@example.com')

    const found = await t.rpc<Record<string, unknown>>(a.id, 'find_user_by_uid', [
      `${b.uid.slice(0, 4)} ${b.uid.slice(4)}`,
    ])
    expect(found).toMatchObject({ id: b.id, uid: b.uid, nickname: '小沪', relation: 'none' })
    expect(found).not.toHaveProperty('email')
    expect(found).not.toHaveProperty('cityName')
    expect(found).not.toHaveProperty('cityLat')
    expect(await t.rpc(a.id, 'find_user_by_uid', [a.uid])).toMatchObject({ relation: 'self' })
    expect(await t.rpc(a.id, 'find_user_by_uid', ['99999999'])).toBeNull()
    await expect(t.rpc(a.id, 'find_user_by_uid', ['123'])).rejects.toThrow(/INVALID_UID/)
  })

  it('requires mutual-consent friendship before any message can be sent', async () => {
    const a = await onboard('friend-a@example.com', '甲', '330100')
    const b = await onboard('friend-b@example.com', '乙', '320100')
    await expect(
      t.rpc(a.id, 'send_message', [b.id, '还没加好友', 'internet', token()]),
    ).rejects.toThrow(/NOT_FRIENDS/)

    const sent = await t.rpc<{ status: string; requestId: string }>(
      a.id,
      'send_friend_request',
      [b.uid],
    )
    expect(sent.status).toBe('pending')
    expect(await t.rpc(a.id, 'find_user_by_uid', [b.uid])).toMatchObject({
      relation: 'outgoing',
      requestId: sent.requestId,
    })
    expect(await t.rpc(b.id, 'find_user_by_uid', [a.uid])).toMatchObject({
      relation: 'incoming',
      requestId: sent.requestId,
    })
    await expect(t.rpc(a.id, 'send_friend_request', [b.uid])).rejects.toThrow(
      /REQUEST_ALREADY_SENT/,
    )
    const overviewBefore = await t.rpc<{ friends: unknown[]; incomingRequests: unknown[] }>(
      b.id,
      'get_friend_overview',
    )
    expect(overviewBefore.friends).toHaveLength(0)
    expect(overviewBefore.incomingRequests).toHaveLength(1)

    await t.rpc(b.id, 'respond_friend_request', [sent.requestId, true])
    expect(await t.rpc(a.id, 'find_user_by_uid', [b.uid])).toMatchObject({ relation: 'friends' })
    const overview = await t.rpc<{ friends: { id: string }[]; incomingRequests: unknown[] }>(
      a.id,
      'get_friend_overview',
    )
    expect(overview.friends.map((friend) => friend.id)).toContain(b.id)
    expect(overview.incomingRequests).toHaveLength(0)

    const message = await t.rpc<{ id: string; status: string }>(a.id, 'send_message', [
      b.id,
      '现在可以寄信啦',
      'internet',
      token(),
    ])
    expect(message.status).toBe('transit')
    await t.rpc(a.id, 'remove_friend', [b.id])
    await expect(
      t.rpc(a.id, 'send_message', [b.id, '被解除后不能发', 'internet', token()]),
    ).rejects.toThrow(/NOT_FRIENDS/)
    await expect(t.rpc(a.id, 'get_conversation', [b.id])).rejects.toThrow(/NOT_FRIENDS/)
  })

  it('auto-accepts mutual requests and handles decline, cancel and resend', async () => {
    const c = await onboard('auto-c@example.com', '丙', '430100')
    const d = await onboard('auto-d@example.com', '丁', '420100')
    await t.rpc(c.id, 'send_friend_request', [d.uid])
    const auto = await t.rpc<{ status: string }>(d.id, 'send_friend_request', [c.uid])
    expect(auto.status).toBe('friends')
    const overview = await t.rpc<{ friends: { id: string }[] }>(c.id, 'get_friend_overview')
    expect(overview.friends.map((friend) => friend.id)).toContain(d.id)

    const e = await onboard('decline-e@example.com', '戊', '370100')
    const f = await onboard('decline-f@example.com', '己', '360100')
    const request = await t.rpc<{ requestId: string }>(e.id, 'send_friend_request', [f.uid])
    await t.rpc(f.id, 'respond_friend_request', [request.requestId, false])
    expect(await t.rpc(e.id, 'find_user_by_uid', [f.uid])).toMatchObject({ relation: 'none' })
    const again = await t.rpc<{ requestId: string }>(e.id, 'send_friend_request', [f.uid])
    expect(again.requestId).toBe(request.requestId)
    await t.rpc(e.id, 'cancel_friend_request', [again.requestId])
    expect(await t.rpc(e.id, 'find_user_by_uid', [f.uid])).toMatchObject({ relation: 'none' })
    await expect(t.rpc(f.id, 'respond_friend_request', [again.requestId, true])).rejects.toThrow(
      /REQUEST_NOT_FOUND/,
    )
    await expect(t.rpc(c.id, 'send_friend_request', [c.uid])).rejects.toThrow(/CANNOT_ADD_SELF/)
  })

  it('throttles exact UID lookups to 30 per user per minute', async () => {
    const seeker = await onboard('lookup-seeker@example.com', '找找', '440100')
    const target = await onboard('lookup-target@example.com', '被找', '440300')
    for (let index = 0; index < 30; index++) {
      const found = await t.rpc<{ id: string }>(seeker.id, 'find_user_by_uid', [target.uid])
      expect(found.id).toBe(target.id)
    }
    await expect(t.rpc(seeker.id, 'find_user_by_uid', [target.uid])).rejects.toThrow(/RATE_LIMITED/)
  })
})

describe('messages, distance, timers and secrecy', () => {
  it('uses real city distances, locks the ETA and returns the vehicle formula', async () => {
    const a = await onboard('msg-a@example.com', '北北', '110000')
    const b = await onboard('msg-b@example.com', '海海', '310000')
    await makeFriends(t, a, b)
    const beijing = city('110000')
    const shanghai = city('310000')
    const expectedDistance = deliveryDistanceKm(beijing, shanghai)
    const conv = await t.rpc<{
      distanceKm: number
      sameCity: boolean
      messages: unknown[]
      friend: { id: string }
    }>(a.id, 'get_conversation', [b.id])
    expect(conv.distanceKm).toBeCloseTo(expectedDistance, 2)
    expect(conv.sameCity).toBe(false)
    expect(conv.messages).toHaveLength(0)
    expect(conv.friend).toMatchObject({ id: b.id, nickname: '海海' })

    const body = '这是一封坐汽车去上海的信。'
    const sent = await t.rpc<{
      id: string
      status: string
      body: string
      durationSeconds: number
      createdAt: string
      deliverAt: string
      distanceKm: number
    }>(a.id, 'send_message', [b.id, body, 'car', token()])
    expect(sent.status).toBe('transit')
    expect(sent.body).toBe(body)
    expect(sent.durationSeconds).toBe(calculateDurationSeconds(conv.distanceKm, 'car'))
    expect(new Date(sent.deliverAt).getTime() - new Date(sent.createdAt).getTime()).toBe(
      sent.durationSeconds * 1000,
    )

    const recipientView = await t.rpc<{
      messages: { id: string; status: string; body: string | null; distanceKm: number }[]
    }>(b.id, 'get_conversation', [a.id])
    expect(recipientView.messages).toHaveLength(1)
    expect(recipientView.messages[0]).toMatchObject({
      id: sent.id,
      status: 'transit',
      body: null,
    })
    const senderState = await t.rpc<{ id: string; status: string; body: string | null }[]>(
      a.id,
      'get_message_states',
      [[sent.id]],
    )
    expect(senderState[0]).toMatchObject({ status: 'transit', body })
    const recipientState = await t.rpc<{ status: string; body: string | null }[]>(
      b.id,
      'get_message_states',
      [[sent.id]],
    )
    expect(recipientState[0]).toMatchObject({ status: 'transit', body: null })

    const overviewB = await t.rpc<{ friends: { lastMessage: { status: string; preview: string } }[] }>(
      b.id,
      'get_friend_overview',
    )
    expect(overviewB.friends[0]!.lastMessage.status).toBe('transit')
    expect(overviewB.friends[0]!.lastMessage.preview).not.toContain(body)
  })

  it('validates message content/method and is idempotent by client token', async () => {
    const a = await onboard('validate-a@example.com', '甲甲', '330100')
    const b = await onboard('validate-b@example.com', '乙乙', '320100')
    await makeFriends(t, a, b)
    await expect(t.rpc(a.id, 'send_message', [b.id, '   ', 'car', token()])).rejects.toThrow(
      /MESSAGE_EMPTY/,
    )
    await expect(
      t.rpc(a.id, 'send_message', [b.id, '字'.repeat(1001), 'car', token()]),
    ).rejects.toThrow(/MESSAGE_TOO_LONG/)
    await expect(t.rpc(a.id, 'send_message', [b.id, '你好', 'teleport', token()])).rejects.toThrow(
      /INVALID_METHOD/,
    )
    const sameToken = token()
    const first = await t.rpc<{ id: string }>(a.id, 'send_message', [b.id, '只寄一次', 'car', sameToken])
    const retry = await t.rpc<{ id: string }>(a.id, 'send_message', [b.id, '只寄一次', 'car', sameToken])
    expect(retry.id).toBe(first.id)
    const rows = await t.db.query<{ n: number }>(
      'select count(*)::int as n from public.messages where sender_id = $1',
      [a.id],
    )
    expect(rows.rows[0]!.n).toBe(1)
  })

  it('derives delivery and loss on the server and never hands a lost/transit body to the recipient', async () => {
    const a = await onboard('deliver-a@example.com', '寄寄', '510100')
    const b = await onboard('deliver-b@example.com', '收收', '500000')
    await makeFriends(t, a, b)

    const fast = await t.rpc<{ id: string; durationSeconds: number; deliverAt: string }>(
      b.id,
      'send_message',
      [a.id, '互联网应该很快到达', 'internet', token()],
    )
    expect(fast.durationSeconds).toBe(3)
    // Move timestamps into the past instead of waiting three seconds.
    await t.db.query(
      "update public.messages set created_at = created_at - interval '5 seconds', deliver_at = deliver_at - interval '5 seconds' where id = $1",
      [fast.id],
    )
    const delivered = await t.rpc<{ status: string; body: string | null; resolvedAt: string }[]>(
      a.id,
      'get_message_states',
      [[fast.id]],
    )
    expect(delivered[0]).toMatchObject({ status: 'delivered', body: '互联网应该很快到达' })
    expect(new Date(delivered[0]!.resolvedAt).getTime()).toBe(
      new Date(fast.deliverAt).getTime() - 5000,
    )
    const deliveredConv = await t.rpc<{ messages: { status: string; body: string | null }[] }>(
      a.id,
      'get_conversation',
      [b.id],
    )
    expect(deliveredConv.messages[0]).toMatchObject({
      status: 'delivered',
      body: '互联网应该很快到达',
    })
    const overviewA = await t.rpc<{ friends: { lastMessage: { preview: string; status: string } }[] }>(
      a.id,
      'get_friend_overview',
    )
    expect(overviewA.friends[0]!.lastMessage).toMatchObject({
      status: 'delivered',
      preview: '互联网应该很快到达',
    })

    const slow = await t.rpc<{ id: string; body: string }>(a.id, 'send_message', [
      b.id,
      '这封信会在半路消失',
      'car',
      token(),
    ])
    await t.db.query('update private.message_secrets set loss_after_seconds = 2 where message_id = $1', [
      slow.id,
    ])
    await t.db.query(
      "update public.messages set created_at = now() - interval '4 seconds', deliver_at = now() + interval '500 seconds' where id = $1",
      [slow.id],
    )
    const lostForRecipient = await t.rpc<
      { status: string; body: string | null; resolvedAt: string }[]
    >(b.id, 'get_message_states', [[slow.id]])
    expect(lostForRecipient[0]).toMatchObject({ status: 'lost', body: null })
    const lostForSender = await t.rpc<{ status: string; body: string | null }[]>(a.id, 'get_message_states', [
      [slow.id],
    ])
    expect(lostForSender[0]).toMatchObject({ status: 'lost', body: '这封信会在半路消失' })
    const recipientLostConv = await t.rpc<{
      messages: { id: string; status: string; body: string | null }[]
    }>(b.id, 'get_conversation', [a.id])
    const slowForB = recipientLostConv.messages.find((message) => message.id === slow.id)!
    expect(slowForB.status).toBe('lost')
    expect(slowForB.body).toBeNull()
    const overviewB = await t.rpc<
      { friends: { lastMessage: { status: string; preview: string } }[] }
    >(b.id, 'get_friend_overview')
    expect(overviewB.friends[0]!.lastMessage.status).toBe('lost')
    expect(overviewB.friends[0]!.lastMessage.preview).not.toContain('这封信会在半路消失')
    expect(
      await t.rpc(b.id, 'get_message_states', [[token()]]),
    ).toEqual([])
  })

  it('uses the 10 km same-city placeholder and the method-specific minimums', async () => {
    const a = await onboard('same-a@example.com', '同城甲', '330100')
    const b = await onboard('same-b@example.com', '同城乙', '330100')
    await makeFriends(t, a, b)
    const conv = await t.rpc<{ distanceKm: number; sameCity: boolean }>(a.id, 'get_conversation', [b.id])
    expect(conv.distanceKm).toBe(10)
    expect(conv.sameCity).toBe(true)
    const car = await t.rpc<{ durationSeconds: number; distanceKm: number }>(a.id, 'send_message', [
      b.id,
      '同城汽车',
      'car',
      token(),
    ])
    expect(car.distanceKm).toBe(10)
    expect(car.durationSeconds).toBe(300)
    const pigeon = await t.rpc<{ durationSeconds: number }>(a.id, 'send_message', [
      b.id,
      '同城信鸽',
      'pigeon',
      token(),
    ])
    expect(pigeon.durationSeconds).toBe(515)
    const internet = await t.rpc<{ durationSeconds: number }>(a.id, 'send_message', [
      b.id,
      '同城互联网',
      'internet',
      token(),
    ])
    expect(internet.durationSeconds).toBe(3)
    const time = await t.rpc<string | Date>(a.id, 'get_server_time')
    expect(Math.abs(new Date(time).getTime() - Date.now())).toBeLessThan(5000)
  })
})

describe('database privileges', () => {
  it('lets signed-in participants read only their own envelopes and hides secrets/profiles from the client role', async () => {
    const a = await onboard('rls-a@example.com', '权限甲', '340100')
    const b = await onboard('rls-b@example.com', '权限乙', '350100')
    await makeFriends(t, a, b)
    const message = await t.rpc<{ id: string }>(a.id, 'send_message', [
      b.id,
      '只在服务端可见',
      'internet',
      token(),
    ])
    await t.db.exec('set role authenticated')
    try {
      await t.db.query("select set_config('request.jwt.claim.sub', $1, false)", [a.id])
      const visible = await t.db.query<{ id: string; sender_id: string; recipient_id: string }>(
        'select id, sender_id, recipient_id from public.messages',
      )
      expect(visible.rows.length).toBeGreaterThan(0)
      expect(visible.rows.every((row) => row.sender_id === a.id || row.recipient_id === a.id)).toBe(true)
      expect(visible.rows.some((row) => row.id === message.id)).toBe(true)

      const me = await t.db.query<{ result: { uid: string } }>('select public.get_me() as result')
      expect(me.rows[0]!.result.uid).toBe(a.uid)
      const methods = await t.db.query<{ n: number }>(
        'select count(*)::int as n from public.delivery_methods',
      )
      expect(methods.rows[0]!.n).toBe(8)

      await expect(t.db.query('select * from private.message_secrets')).rejects.toThrow(
        /permission denied/i,
      )
      await expect(t.db.query('select * from private.profile_cities')).rejects.toThrow(
        /permission denied/i,
      )
      await expect(t.db.query('select * from public.profiles')).rejects.toThrow(/permission denied/i)
      await expect(
        t.db.query(
          "insert into public.messages (client_token, sender_id, recipient_id, method_id, distance_km, duration_seconds, deliver_at) values (gen_random_uuid(), $1, $1, 'car', 10, 300, now() + interval '5 minutes')",
          [a.id],
        ),
      ).rejects.toThrow(/permission denied/i)
    } finally {
      await t.db.exec('reset role')
    }
    await t.db.exec('set role anon')
    try {
      await expect(t.db.query('select public.get_me() as result')).rejects.toThrow(
        /permission denied/i,
      )
    } finally {
      await t.db.exec('reset role')
    }
  })
})
