export interface AppConfig {
  readonly supabaseUrl: string
  readonly supabaseAnonKey: string
  /** Canal de contato da página principal (mailto:, https://wa.me/…). Opcional. */
  readonly contactUrl: string | null
}

export type ConfigResult = { ok: true; config: AppConfig } | { ok: false; missing: string[] }

type Env = Record<string, string | undefined>

const clean = (value: string | undefined) => value?.trim() || undefined

/** Lê e valida as variáveis de ambiente do Vite. Falha cedo e dizendo o que falta. */
export function readConfig(env: Env): ConfigResult {
  const supabaseUrl = clean(env.VITE_SUPABASE_URL)
  const supabaseAnonKey = clean(env.VITE_SUPABASE_ANON_KEY)
  const missing = [
    ...(supabaseUrl ? [] : ['VITE_SUPABASE_URL']),
    ...(supabaseAnonKey ? [] : ['VITE_SUPABASE_ANON_KEY']),
  ]
  if (!supabaseUrl || !supabaseAnonKey) return { ok: false, missing }
  return {
    ok: true,
    config: { supabaseUrl, supabaseAnonKey, contactUrl: clean(env.VITE_CONTACT_URL) ?? null },
  }
}
