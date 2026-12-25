import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const SCHEMA_SQL = readFileSync(
  resolve(ROOT, 'supabase/migrations/20261225000100_schema.sql'),
  'utf8',
)

const BOOTSTRAP_SQL = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create or replace function auth.uid() returns uuid
  language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`

export interface TestDb {
  db: PGlite
  asUser: <T>(userId: string, fn: () => Promise<T>) => Promise<T>
  rpc: <T = Record<string, unknown>>(userId: string, fn: string, args?: unknown[]) => Promise<T>
  createUser: (email: string) => Promise<{ id: string; uid: string }>
  close: () => Promise<void>
}

export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite()
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(SCHEMA_SQL)

  async function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId])
    try {
      return await fn()
    } finally {
      await db.query("select set_config('request.jwt.claim.sub', '', false)")
    }
  }

  async function rpc<T = Record<string, unknown>>(
    userId: string,
    fn: string,
    args: unknown[] = [],
  ): Promise<T> {
    return asUser(userId, async () => {
      const placeholders = args.map((_, index) => `$${index + 1}`).join(', ')
      const { rows } = await db.query<{ result: T }>(
        `select public.${fn}(${placeholders}) as result`,
        args,
      )
      return rows[0]!.result
    })
  }

  async function createUser(email: string): Promise<{ id: string; uid: string }> {
    const id = randomUUID()
    await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email])
    const { rows } = await db.query<{ uid: string }>('select uid from public.profiles where id = $1', [
      id,
    ])
    return { id, uid: rows[0]!.uid }
  }

  return { db, asUser, rpc, createUser, close: () => db.close() }
}

export function cityInput(code: string, name: string, lat: number, lng: number) {
  return { cityCode: code, cityName: name, cityLat: lat, cityLng: lng }
}

export async function completeProfile(
  testDb: TestDb,
  userId: string,
  options: {
    nickname: string
    cityCode: string
    cityName: string
    cityLat: number
    cityLng: number
    gender?: string
    avatarPreset?: string
  },
) {
  return testDb.rpc<Record<string, unknown>>(userId, 'save_profile', [
    options.nickname,
    options.gender ?? 'secret',
    options.avatarPreset ?? 'cat',
    null,
    options.cityCode,
    options.cityName,
    options.cityLat,
    options.cityLng,
  ])
}

export async function makeFriends(testDb: TestDb, a: { id: string; uid: string }, b: { id: string; uid: string }) {
  await testDb.rpc(a.id, 'send_friend_request', [b.uid])
  const overview = await testDb.rpc<{ incomingRequests: { id: string }[] }>(b.id, 'get_friend_overview')
  const requestId = overview.incomingRequests[0]!.id
  await testDb.rpc(b.id, 'respond_friend_request', [requestId, true])
}
