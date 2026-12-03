import { execSync } from 'node:child_process'

/** Credenciais do Supabase LOCAL (`supabase status -o env`). Exige `npm run db:start` rodando. */
export function localSupabase() {
  let out
  try {
    out = execSync('supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    throw new Error('Não consegui ler o Supabase local. Rode `npm run db:start` primeiro.')
  }
  const env = Object.fromEntries(
    out
      .split('\n')
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  )
  return { url: env.API_URL, anonKey: env.ANON_KEY, serviceRoleKey: env.SERVICE_ROLE_KEY }
}

export const isLocalUrl = (url) => /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url)
