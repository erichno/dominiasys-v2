// Gera .env.local (front) e supabase/functions/.env a partir do Supabase local em execução.
//   npm run db:start && npm run setup:local
// Não sobrescreve arquivos existentes (use --force).
import { existsSync, writeFileSync } from 'node:fs'
import { localSupabase } from './lib/supabase-env.mjs'

const force = process.argv.includes('--force')
const { url, anonKey } = localSupabase()
if (!url || !anonKey) {
  console.error('✖ Não consegui ler URL/ANON_KEY do `supabase status`.')
  process.exit(1)
}

function write(path, content) {
  if (existsSync(path) && !force) return console.log(`• ${path} já existe (use --force para recriar).`)
  writeFileSync(path, content)
  console.log(`✔ ${path} criado.`)
}

write('.env.local', `VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_ANON_KEY=${anonKey}\nVITE_CONTACT_URL=\n`)
write('supabase/functions/.env', 'ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173\n')
