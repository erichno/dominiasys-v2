// Verifica as fronteiras da arquitetura hexagonal (ver docs/arquitetura.md). Falha o build se alguém
// violar a regra de dependência. Sem dependências externas: lê os imports com regex e resolve os caminhos.
//
//   node scripts/check-architecture.mjs
//
// Regra de dependência (só aponta "para dentro"):
//
//   presentation ─┐
//                 ├─▶ application ─▶ domain ─▶ (nada)
//   infrastructure┘
//
// - domain: puro — nem React, nem Supabase, nem outras camadas.
// - application: portas (interfaces) e casos de uso — só domain.
// - infrastructure: adaptadores das portas (Supabase) — domain + application.
// - presentation: React — domain + application + shared/ui. NUNCA infrastructure.
// - uma feature só importa outra pela API pública (src/features/<x>/index.ts);
// - só src/app (raiz de composição) conhece a infraestrutura das features;
// - shared/ui/provisional só é importado por shared/ui/index.ts (a fronteira do design system).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const root = process.cwd()
const SRC = join(root, 'src')
const LAYERS = ['domain', 'application', 'infrastructure', 'presentation', 'testing']

/** Pacotes externos permitidos por zona (null = qualquer). Imports relativos/@/ não passam por aqui. */
const EXTERNALS = {
  kernel: ['react'],
  'shared-infra': ['@supabase/supabase-js'],
  ui: ['react'],
  'ui-provisional': ['react', '@fontsource/'],
  domain: [],
  application: [],
  testing: [],
  infrastructure: ['@supabase/supabase-js', 'pdfjs-dist/', 'tesseract.js'],
  presentation: ['react', 'react-dom', 'react-router-dom', '@dnd-kit/'],
  'feature-root': ['react'],
  app: null,
  test: null,
}

const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) out.push(path)
  }
  return out
}

const rel = (path) => relative(root, path).replaceAll('\\', '/')

/** Zona arquitetural de um arquivo de src/. */
function classify(file) {
  const p = rel(file)
  if (/\.test\.(ts|tsx)$/.test(p) || p.startsWith('src/test/')) return { zone: 'test' }
  if (p === 'src/main.tsx' || p.startsWith('src/app/')) return { zone: 'app' }
  if (p.startsWith('src/shared/kernel/')) return { zone: 'kernel' }
  if (p.startsWith('src/shared/infrastructure/')) return { zone: 'shared-infra' }
  if (p.startsWith('src/shared/ui/provisional/')) return { zone: 'ui-provisional' }
  if (p.startsWith('src/shared/ui/')) return { zone: 'ui' }
  const m = p.match(/^src\/features\/([a-z-]+)\/(?:([a-z]+)\/)?/)
  if (m) {
    const [, feature, dir] = m
    if (dir && LAYERS.includes(dir)) return { zone: dir, feature }
    return { zone: 'feature-root', feature }
  }
  return { zone: 'unknown' }
}

function resolveInternal(from, spec) {
  let base
  if (spec.startsWith('@/')) base = join(SRC, spec.slice(2))
  else if (spec.startsWith('.')) base = resolve(dirname(from), spec)
  else return null
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c
  }
  return undefined // caminho interno que não existe (ou é asset, como .css)
}

const IMPORT_RE =
  /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g

const violations = []
const report = (file, message) => violations.push(`${rel(file)}: ${message}`)

/** O destino é permitido para quem importa? Devolve a razão da recusa, ou null. */
function denies(from, to) {
  const f = from
  const t = to
  const sameFeature = f.feature && f.feature === t.feature

  if (t.zone === 'ui-provisional' && f.zone !== 'ui' && f.zone !== 'ui-provisional') {
    return 'importa o design system provisório direto; use `@/shared/ui` (fronteira do design system)'
  }
  if (f.zone === 'app') {
    if (t.feature && t.zone !== 'infrastructure' && !t.isPublicApi)
      return 'a raiz de composição só usa a API pública (index.ts) das features'
    return null
  }
  if (t.feature && !sameFeature && !t.isPublicApi) {
    return `importa o interior da feature "${t.feature}"; use apenas \`@/features/${t.feature}\` (index.ts)`
  }

  const allowed = {
    kernel: ['kernel'],
    'shared-infra': ['kernel', 'shared-infra'],
    ui: ['ui', 'ui-provisional'],
    'ui-provisional': ['ui-provisional', 'kernel'],
    domain: ['domain', 'kernel'],
    application: ['domain', 'application', 'kernel'],
    testing: ['domain', 'application', 'testing', 'kernel'],
    infrastructure: ['domain', 'application', 'infrastructure', 'kernel', 'shared-infra'],
    presentation: ['domain', 'application', 'presentation', 'kernel', 'ui'],
    'feature-root': ['domain', 'application', 'presentation', 'feature-root', 'kernel', 'ui'],
    test: null,
  }[f.zone]
  if (allowed === null) return null
  if (!allowed) return `zona desconhecida (${f.zone})`

  // Outra feature, pela API pública: só camadas "de cima" (presentation/feature-root) podem.
  if (t.feature && !sameFeature) {
    return ['presentation', 'feature-root'].includes(f.zone)
      ? null
      : `a camada "${f.zone}" não pode depender de outra feature`
  }
  return allowed.includes(t.zone) ? null : `a camada "${f.zone}" não pode depender de "${t.zone}"`
}

for (const file of walk(SRC)) {
  const from = classify(file)
  if (from.zone === 'test') continue
  if (from.zone === 'unknown') {
    report(file, 'arquivo fora da estrutura (src/app, src/shared, src/features/<feature>/...)')
    continue
  }
  // Linhas de comentário não são imports (a documentação cita exemplos de import).
  const source = readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\/\*|\*)/.test(line))
    .join('\n')
  for (const match of source.matchAll(IMPORT_RE)) {
    const spec = match[1] ?? match[2] ?? match[3]
    const internal = resolveInternal(file, spec)

    if (internal === null) {
      // Pacote externo.
      const allowedExternals = EXTERNALS[from.zone]
      if (allowedExternals === null || allowedExternals === undefined) continue
      if (spec.startsWith('node:')) {
        report(file, `usa módulo do Node (${spec}) no código do navegador`)
        continue
      }
      if (
        !allowedExternals.some(
          (prefix) =>
            spec === prefix ||
            spec.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`) ||
            spec === prefix.replace(/\/$/, ''),
        )
      ) {
        report(file, `a camada "${from.zone}" não pode importar o pacote externo "${spec}"`)
      }
      continue
    }
    if (internal === undefined) continue // asset (.css etc.)

    const toRel = rel(internal)
    const to = classify(internal)
    to.isPublicApi = /^src\/features\/[a-z-]+\/index\.ts$/.test(toRel)
    const reason = denies(from, to)
    if (reason) report(file, `${reason} (import "${spec}")`)
  }
}

if (violations.length) {
  console.error(`✖ ${violations.length} violação(ões) da arquitetura:\n`)
  for (const v of violations) console.error(`  • ${v}`)
  console.error('\nVeja docs/arquitetura.md.')
  process.exit(1)
}
console.log('✔ Arquitetura: fronteiras entre camadas e features respeitadas.')
