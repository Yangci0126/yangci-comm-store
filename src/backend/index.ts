import type { Backend } from './backend'
import { createDemoBackend } from './demo'
import { createSupabaseBackend } from './supabase'

const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

export const backend: Backend | null = demoMode
  ? createDemoBackend()
  : supabaseUrl && supabaseAnonKey
    ? createSupabaseBackend(supabaseUrl, supabaseAnonKey)
    : null

export const isDemoMode = demoMode

export function requireBackend(): Backend {
  if (!backend) throw new Error('Backend is not configured')
  return backend
}
