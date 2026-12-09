import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const configured = Boolean(url && key)
// Only the publishable key ever reaches the browser; Row Level Security does the authorization.
export const supabase = createClient(url || 'http://localhost:54321', key || 'not-configured')

/** Unwraps a Supabase response so failures always surface as errors. */
export function must<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message)
  return res.data as NonNullable<T>
}
export function check(res: { error: { message: string } | null }) {
  if (res.error) throw new Error(res.error.message)
}
