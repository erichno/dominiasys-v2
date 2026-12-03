// Guarda do registro de funcionalidades e permissões (ver docs/arquitetura.md, "Permissões").
//
// 1. Toda funcionalidade declarada num manifest do front (key: '...') precisa estar registrada no banco
//    por uma migration (`select public.register_feature('<key>', ...)`) — senão o menu mostraria uma
//    área para a qual NINGUÉM (exceto superadmin) tem permissão.
// 2. As funções que calculam a permissão só podem ser (re)definidas pela migration base. No projeto de
//    referência, cada feature nova reescrevia essas funções e uma delas apagou permissões das outras.
//    Mudar a REGRA de acesso é decisão deliberada: inclua a migration em ALLOWED_RULE_MIGRATIONS e
//    atualize supabase/tests/access_control.sql.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const MIGRATIONS = join(root, 'supabase/migrations')
const PROTECTED_FUNCTIONS = [
  'role_default',
  'perm_level_of',
  'perm_level',
  'has_perm',
  'my_permissions',
  'role_defaults',
]
const ALLOWED_RULE_MIGRATIONS = new Set(['20261203000100_features_permissions.sql'])

const errors = []
const migrations = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort()
const sqlByFile = Object.fromEntries(migrations.map((f) => [f, readFileSync(join(MIGRATIONS, f), 'utf8')]))

// 2. Funções da regra de acesso.
for (const [file, sql] of Object.entries(sqlByFile)) {
  if (ALLOWED_RULE_MIGRATIONS.has(file)) continue
  for (const fn of PROTECTED_FUNCTIONS) {
    if (new RegExp(`create\\s+(or\\s+replace\\s+)?function\\s+public\\.${fn}\\s*\\(`, 'i').test(sql)) {
      errors.push(
        `${file}: redefine public.${fn}(). Cadastre funcionalidades com public.register_feature(); para mudar a regra de acesso, inclua a migration em ALLOWED_RULE_MIGRATIONS (scripts/check-features-registry.mjs) e atualize supabase/tests/access_control.sql.`,
      )
    }
  }
}

// 1. Manifests × banco.
const registered = new Set()
for (const sql of Object.values(sqlByFile)) {
  for (const m of sql.matchAll(/register_feature\(\s*'([a-z_]+)'/g)) registered.add(m[1])
}

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/manifests?\.ts$/.test(name)) out.push(path)
  }
  return out
}
for (const file of walk(join(root, 'src'))) {
  for (const m of readFileSync(file, 'utf8').matchAll(/\bkey:\s*'([a-z_]+)'/g)) {
    if (!registered.has(m[1])) {
      errors.push(
        `${file.replace(`${root}/`, '')}: a funcionalidade "${m[1]}" não está registrada no banco. Crie uma migration com: select public.register_feature('${m[1]}', 'Rótulo', 'Dica', <posição>, <admin 0-2>, <equipe 0-2>);`,
      )
    }
  }
}

if (errors.length) {
  console.error(`✖ ${errors.length} problema(s) no registro de funcionalidades:\n`)
  for (const e of errors) console.error(`  • ${e}`)
  process.exit(1)
}
console.log(
  `✔ Registro de funcionalidades: ${registered.size} cadastradas no banco; manifests coerentes; regra de acesso intacta.`,
)
