// Cria (ou atualiza) um superadmin no Supabase. É o ÚNICO jeito de nascer o primeiro superadmin:
// o cadastro público é desligado e a tela de usuários exige alguém já com acesso.
//
//   npm run user:superadmin -- <email> [nome]
//
// A senha NÃO vai na linha de comando (ficaria no histórico do shell e na lista de processos):
//   - ela é pedida no terminal, sem eco; ou
//   - vem de SUPERADMIN_PASSWORD (uso em automação).
//
// Local: lê URL e chave do `supabase status`. Produção: defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY
// no terminal (Project Settings > API > service_role — nunca no .env do frontend, nunca no repositório).
// Fora do ambiente local o script mostra o destino e pede confirmação (ou --yes).
import { createClient } from '@supabase/supabase-js'
import { createInterface } from 'node:readline'
import { isLocalUrl, localSupabase } from './lib/supabase-env.mjs'

const args = process.argv.slice(2)
const assumeYes = args.includes('--yes')
const [email, name = 'Superadmin'] = args.filter((a) => !a.startsWith('--'))

const MIN_PASSWORD = 10 // alinhado a supabase/config.toml
const fail = (message) => {
  console.error(`✖ ${message}`)
  process.exit(1)
}

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  fail('Uso: npm run user:superadmin -- <email> [nome] [--yes]')

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (hidden) {
      rl._writeToOutput = (text) => {
        if (text.startsWith(question)) rl.output.write(question)
      }
    }
    rl.question(question, (answer) => {
      rl.close()
      if (hidden) process.stdout.write('\n')
      resolve(answer)
    })
  })
}

const target =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ? { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY }
    : (({ url, serviceRoleKey }) => ({ url, key: serviceRoleKey }))(localSupabase())

if (!isLocalUrl(target.url) && !assumeYes) {
  const answer = await ask(
    `⚠ Destino NÃO é local: ${target.url}\n  Criar/atualizar o superadmin ${email} aqui? (digite "sim") `,
  )
  if (answer.trim().toLowerCase() !== 'sim') fail('Cancelado.')
}

const password =
  process.env.SUPERADMIN_PASSWORD ??
  (process.stdin.isTTY ? await ask('Senha do superadmin: ', { hidden: true }) : '')
if (password.length < MIN_PASSWORD || Buffer.byteLength(password) > 72) {
  fail(`A senha precisa ter de ${MIN_PASSWORD} a 72 caracteres.`)
}

const supabase = createClient(target.url, target.key, { auth: { persistSession: false } })

async function findUserByEmail(wanted) {
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const found = data.users.find((u) => u.email?.toLowerCase() === wanted.toLowerCase())
    if (found || data.users.length < 200) return found
  }
}

const existing = await findUserByEmail(email)
let userId
if (existing) {
  const { error } = await supabase.auth.admin.updateUserById(existing.id, {
    password,
    email_confirm: true,
    ban_duration: 'none',
    user_metadata: { ...existing.user_metadata, name },
  })
  if (error) throw error
  userId = existing.id
  console.log(`Usuário existente atualizado: ${email}`)
} else {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  })
  if (error) throw error
  userId = data.user.id
  console.log(`Usuário criado: ${email}`)
}

const { error: profileError } = await supabase
  .from('profiles')
  .update({ full_name: name, role: 'superadmin', active: true, permissions: {} })
  .eq('id', userId)
if (profileError) throw profileError

console.log(`✔ ${email} agora é superadmin (${target.url}).`)
