import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type { SupabaseClient }

/** Único ponto que cria o cliente Supabase do navegador (só com a anon key: o RLS protege os dados). */
export function createSupabaseClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } })
}
