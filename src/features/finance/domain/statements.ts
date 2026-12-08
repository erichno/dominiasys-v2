// Leitura de extratos (OFX e CSV) e sugestão de conciliação com os lançamentos.
import {
  daysBetween,
  parseMoney,
  type FinData,
  type FinEntry,
  type ParsedLine,
  type StatementLine,
} from './finance'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const tokens = (s: string) =>
  norm(s)
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2)

export function fingerprintsFor(
  rows: Omit<ParsedLine, 'fingerprint'>[],
  fitids: (string | null)[],
): ParsedLine[] {
  // Sem código do banco (FITID), distingue linhas idênticas do mesmo dia pela ordem em que aparecem.
  const seen = new Map<string, number>()
  return rows.map((r, i) => {
    const fit = fitids[i]
    if (fit) return { ...r, fingerprint: `fit:${fit}:${r.amount_cents}` }
    const key = `${r.posted_on}|${r.amount_cents}|${norm(r.description).replace(/\s+/g, ' ')}`
    const n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    return { ...r, fingerprint: `${key}#${n}` }
  })
}

function isoDate(raw: string): string | null {
  const s = raw.trim()
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return valid(m[1]!, m[2]!, m[3]!)
  m = s.match(/^(\d{2})[/.-](\d{2})[/.-](\d{4})/)
  if (m) return valid(m[3]!, m[2]!, m[1]!)
  m = s.match(/^(\d{2})[/.-](\d{2})[/.-](\d{2})$/)
  if (m) return valid(`20${m[3]}`, m[2]!, m[1]!)
  m = s.match(/^(\d{4})(\d{2})(\d{2})/)
  if (m) return valid(m[1]!, m[2]!, m[3]!)
  return null
}
function valid(y: string, mo: string, d: string) {
  const dt = new Date(Number(y), Number(mo) - 1, Number(d))
  return dt.getFullYear() === Number(y) && dt.getMonth() === Number(mo) - 1 && dt.getDate() === Number(d)
    ? `${y}-${mo}-${d}`
    : null
}

export function parseOfx(text: string): ParsedLine[] {
  const blocks = text.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi) ?? []
  const tag = (block: string, name: string) =>
    block.match(new RegExp(`<${name}>\\s*([^<\\r\\n]*)`, 'i'))?.[1]!.trim() ?? ''
  const rows: Omit<ParsedLine, 'fingerprint'>[] = []
  const fits: (string | null)[] = []
  for (const b of blocks) {
    const date = isoDate(tag(b, 'DTPOSTED'))
    const amount = parseMoney(tag(b, 'TRNAMT'))
    if (!date || amount === null || amount === 0) continue
    rows.push({
      posted_on: date,
      description: tag(b, 'MEMO') || tag(b, 'NAME') || tag(b, 'TRNTYPE') || 'Sem descrição',
      amount_cents: amount,
    })
    fits.push(tag(b, 'FITID') || null)
  }
  return fingerprintsFor(rows, fits)
}

function splitCsv(text: string, delim: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [],
    cur = '',
    q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') q = false
      else cur += ch
    } else if (ch === '"') q = true
    else if (ch === delim) {
      row.push(cur)
      cur = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cur)
      cur = ''
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
    } else cur += ch
  }
  row.push(cur)
  if (row.some((c) => c.trim())) rows.push(row)
  return rows
}

export function parseCsv(text: string): ParsedLine[] {
  const clean = text.replace(/^﻿/, '')
  const first = clean.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const delim = [';', '\t', ',']
    .map((d) => [d, first.split(d).length] as const)
    .sort((a, b) => b[1] - a[1])[0]![0]
  const all = splitCsv(clean, delim)
  const header = all.findIndex((r) => r.some((c) => /^(data|date|dt)\b/i.test(norm(c).trim())))
  const cols = header >= 0 ? all[header]!.map((c) => norm(c).trim()) : []
  const find = (re: RegExp) => cols.findIndex((c) => re.test(c))
  let iDate = find(/^(data|date|dt)/),
    iDesc = find(/descri|hist|memo|lancamento|estabelec|detalhe|title|nome/),
    iAmt = find(/^(valor|amount|value|quantia)/)
  const iCred = find(/credito|entrada/),
    iDeb = find(/debito|saida/)
  const body = header >= 0 ? all.slice(header + 1) : all
  if (header < 0) {
    iDate = 0
    iDesc = 1
    iAmt = Math.max(...body.map((r) => r.length)) - 1
  }
  if (iDesc < 0) iDesc = cols.findIndex((_, i) => i !== iDate && i !== iAmt && i !== iCred && i !== iDeb)
  if (iDate < 0 || (iAmt < 0 && iCred < 0 && iDeb < 0))
    throw new Error(
      'Não encontrei as colunas de data e valor no CSV. A primeira linha precisa ter títulos como “Data”, “Descrição” e “Valor” (ou “Crédito” e “Débito”).',
    )
  const rows: Omit<ParsedLine, 'fingerprint'>[] = []
  let bad = 0
  for (const r of body) {
    const date = isoDate(r[iDate] ?? '')
    let amount: number | null = null
    if (iAmt >= 0) amount = parseMoney(r[iAmt] ?? '')
    else {
      const c = parseMoney(r[iCred] ?? '') ?? 0,
        d = parseMoney(r[iDeb] ?? '') ?? 0
      amount = Math.abs(c) - Math.abs(d)
    }
    if (!date || amount === null || amount === 0) {
      bad++
      continue
    }
    rows.push({
      posted_on: date,
      description: (r[iDesc] ?? '').trim() || 'Sem descrição',
      amount_cents: amount,
    })
  }
  if (!rows.length)
    throw new Error(
      `Nenhuma linha válida no CSV (${bad} ignorada${bad === 1 ? '' : 's'}). Confira se a data está como 31/12/2026 e o valor como 1.234,56.`,
    )
  return fingerprintsFor(
    rows,
    rows.map(() => null),
  )
}

/** Um lançamento só pode estar ligado a uma linha. */
export function suggestMatches(
  lines: StatementLine[],
  entries: FinEntry[],
  windowDays = 15,
): Map<string, FinEntry> {
  const linked = new Set(lines.filter((l) => l.entry_id).map((l) => l.entry_id))
  const pairs: { line: StatementLine; entry: FinEntry; diff: number }[] = []
  for (const l of lines.filter((x) => x.status === 'pendente')) {
    for (const e of entries) {
      if (linked.has(e.id) || e.account_id !== l.account_id) continue
      if (l.amount_cents > 0 !== (e.kind === 'entrada') || e.amount_cents !== Math.abs(l.amount_cents))
        continue
      const diff = Math.abs(daysBetween(l.posted_on, e.entry_date))
      if (diff <= windowDays) pairs.push({ line: l, entry: e, diff })
    }
  }
  pairs.sort((a, b) => a.diff - b.diff || a.line.posted_on.localeCompare(b.line.posted_on))
  const out = new Map<string, FinEntry>()
  const used = new Set<string>()
  for (const p of pairs) {
    if (out.has(p.line.id) || used.has(p.entry.id)) continue
    out.set(p.line.id, p.entry)
    used.add(p.entry.id)
  }
  return out
}

const key2 = (s: string) => tokens(s).slice(0, 2).join(' ')

/** Categoria provável de uma linha sem correspondência: a da última linha parecida já conciliada. */
export function guessCategory(line: StatementLine, data: Pick<FinData, 'lines' | 'entries'>): string | null {
  const k = key2(line.description)
  if (!k) return null
  const byId = new Map(data.entries.map((e) => [e.id, e]))
  const hit = [...data.lines]
    .reverse()
    .find(
      (l) =>
        l.status === 'conciliado' &&
        l.entry_id &&
        l.amount_cents > 0 === line.amount_cents > 0 &&
        key2(l.description) === k &&
        byId.get(l.entry_id)?.category_id,
    )
  return hit?.entry_id ? (byId.get(hit.entry_id)?.category_id ?? null) : null
}

const BANK_PREFIX =
  /^(pix|ted|doc|deb|cred|pgto|pagto|pag|transf|compra|rec|env|aut|automatico|aplic|resgate|tarifa)\b[\s.:-]*/i
/** Descrição do banco → título legível ("PIX REC ANA PAULA S" → "Ana Paula S"). */
export function friendlyTitle(raw: string) {
  let s = raw.replace(/\s+/g, ' ').trim()
  for (let i = 0; i < 3 && BANK_PREFIX.test(s) && s.replace(BANK_PREFIX, '').length > 2; i++)
    s = s.replace(BANK_PREFIX, '')
  if (s === s.toUpperCase()) s = s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
  return s || raw
}

/** Lê o conteúdo de um arquivo de extrato (OFX ou CSV). PDF e outros formatos são recusados com a explicação. */
export function parseStatementContent(fileName: string, text: string): ParsedLine[] {
  const name = fileName.toLowerCase()
  if (name.endsWith('.pdf'))
    throw new Error(
      'PDF não é lido automaticamente. No app do banco, exporte o extrato em OFX (preferível) ou CSV e envie aqui.',
    )
  const lines =
    name.endsWith('.ofx') || /<OFX>|<STMTTRN>/i.test(text)
      ? parseOfx(text)
      : name.endsWith('.csv') || name.endsWith('.txt')
        ? parseCsv(text)
        : null
  if (!lines) throw new Error('Formato não reconhecido. Envie um arquivo .ofx ou .csv.')
  if (!lines.length)
    throw new Error(
      'Não encontrei transações neste arquivo. Confira se é o extrato da conta (OFX ou CSV) e se o período tem movimentação.',
    )
  return lines
}
