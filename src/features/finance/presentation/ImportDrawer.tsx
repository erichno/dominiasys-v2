import { useEffect, useRef, useState } from 'react'
import { brl, dateBr, monthLabel, todayIso, type EntryInput, type FinAccount } from '../domain/finance'
import { useFinance } from './finance-context'

import {
  entryDateFor,
  findSimilarEntry,
  guessEntryCategory,
  mergeParsed,
  invoiceMonthFor,
  parseStatementText,
  toStatementLines,
  type DraftLine,
  type ParsedText,
} from '../domain/text-import'
import { PdfPasswordError, PdfUnreadableError } from '../application/ports'

import { fillCutDates, mergeReads as mergeParsed2, reconcileDayBalances } from '../domain/vision'
import { useRun } from './use-run'
import { Drawer, Field, type Ctx } from './shared'

type Row = DraftLine & {
  key: number
  include: boolean
  category_id: string
  personal: boolean
  fingerprint: string
  dup: boolean
  similar: string
  title: string
}
type Props = Pick<Ctx, 'data' | 'notify' | 'reload' | 'goto'> & {
  mode: 'conta' | 'cartao'
  account: FinAccount
  initialFile?: File
  initialText?: string
  onClose: () => void
}

export function ImportDrawer({
  data,
  notify,
  reload,
  goto,
  mode,
  account,
  initialFile,
  initialText,
  onClose,
}: Props) {
  const fin = useFinance()
  const [text, setText] = useState(initialText ?? '')
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState('')
  const [pw, setPw] = useState<{ file: File; incorrect: boolean; value: string } | null>(null)
  const [parsed, setParsed] = useState<ParsedText | null>(null)
  const [engineNote, setEngineNote] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [bulk, setBulk] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const started = useRef(false)
  const { busy, run } = useRun(notify, reload)

  const card = mode === 'cartao'
  const cats = data.categories.filter((c) => c.kind === 'saida' && !c.archived_at)
  const targetYm = card && parsed?.dueDate ? invoiceMonthFor(account, parsed.dueDate) : null

  function build(result: ParsedText, name: string) {
    const fps = toStatementLines(result.lines)
    const existingRefs = new Set(
      data.entries.filter((e) => e.source_kind === 'fatura').map((e) => e.source_ref),
    )
    const existingLines = new Set(
      data.lines.filter((l) => l.account_id === account.id).map((l) => `${l.posted_on}|${l.amount_cents}`),
    )
    setRows(
      result.lines.map((l, i) => {
        const fingerprint = fps[i]!.fingerprint
        const dup = card
          ? existingRefs.has(`${account.id}:${fingerprint}`)
          : existingLines.has(`${l.date}|${l.amount_cents}`)
        const sim = card && !dup && l.amount_cents > 0 ? findSimilarEntry(l, data.entries, account.id) : null
        return {
          ...l,
          key: i,
          fingerprint,
          dup,
          title: l.description,
          similar: sim ? `${sim.description} (${dateBr(sim.entry_date).slice(0, 5)})` : '',
          include: !dup && !sim && (!card || l.amount_cents > 0),
          category_id: card ? (guessEntryCategory(l.description, data.entries) ?? '') : '',
          personal: false,
        }
      }),
    )
    setParsed(result)
    setFileName(name)
    setError(null)
  }

  function analyze(source: string, name: string) {
    const result = parseStatementText(source, mode, todayIso())
    if (!result.lines.length) {
      setError(
        card
          ? 'Não encontrei compras neste texto. Copie a parte “Detalhamento da fatura” (linhas com data, descrição e valor), envie o PDF da fatura ou um print da lista de lançamentos.'
          : 'Não encontrei movimentações neste texto. Copie a parte das movimentações do extrato (data, descrição e valor) ou envie o PDF, OFX ou um print.',
      )
      return
    }
    build(result, name)
  }

  /** Print por IA com visão (lê ícone, cor, sinal e "Saldo do dia"); sem IA ou se falhar, cai no leitor básico (OCR). */
  async function readImagesWithAi(files: File[]): Promise<ParsedText> {
    const today = todayIso()
    const parts = []
    for (let i = 0; i < files.length; i++) {
      setProgress(`IA lendo o print ${i + 1} de ${files.length}…`)
      parts.push(await fin.readImageWithAi(files[i]!, mode, today))
    }
    const merged = mergeParsed2(parts)
    if (!merged.lines.length)
      throw new Error(
        merged.note ||
          'A IA não encontrou lançamentos nos prints. Envie um print nítido com a lista de lançamentos visível.',
      )
    const rec = reconcileDayBalances(fillCutDates(merged.lines, today), merged.dayBalances)
    return { ...merged, lines: rec.lines, balanceChecks: rec.checks }
  }

  async function readImagesWithOcr(files: File[]): Promise<ParsedText> {
    const parts: ParsedText[] = []
    for (let i = 0; i < files.length; i++) {
      setProgress(`Lendo imagem ${i + 1} de ${files.length}…`)
      const part = parseStatementText(
        await fin.extractImageText(files[i]!, (pct) =>
          setProgress(`Lendo imagem ${i + 1} de ${files.length}… ${pct}%`),
        ),
        mode,
        todayIso(),
      )
      if (!part.lines.length)
        throw new Error(
          `Não achei lançamentos na imagem ${i + 1}. O leitor básico só entende alguns layouts; com a IA conectada (Administração → Central de IA) ele lê qualquer print.`,
        )
      parts.push(part)
    }
    return mergeParsed(parts)
  }

  async function readImages(files: File[]) {
    setReading(true)
    setError(null)
    setEngineNote(null)
    try {
      const name = files.length === 1 ? files[0]!.name : `${files.length} prints`
      let result: ParsedText | null = null
      if (await fin.visionAvailable()) {
        try {
          result = await readImagesWithAi(files)
        } catch (e) {
          const why = e instanceof Error ? e.message : 'falha desconhecida'
          setEngineNote(
            `A leitura por IA não funcionou (${why}) — usei o leitor básico, que erra mais. Confira tudo.`,
          )
        }
      } else {
        setEngineNote(
          'A IA não está conectada: usei o leitor básico (OCR), que só entende alguns layouts e não vê ícone nem cor. Conecte uma IA em Administração → Central de IA para ler qualquer print.',
        )
      }
      build(result ?? (await readImagesWithOcr(files)), name)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível ler a imagem.')
    } finally {
      setReading(false)
      setProgress('')
    }
  }

  /** PDF: primeiro o texto (rápido, exato). Sem texto ou sem lançamentos reconhecidos, a IA lê as páginas como imagem. */
  async function readPdf(file: File, password?: string) {
    let why = ''
    try {
      const result = parseStatementText(await fin.extractPdfText(file, password), mode, todayIso())
      if (result.lines.length) return build(result, file.name)
      why = 'o texto do PDF não tem lançamentos num formato que eu reconheça'
    } catch (e) {
      if (!(e instanceof PdfUnreadableError)) throw e
      why = e.message.replace(/\.$/, '').toLowerCase()
    }
    if (!(await fin.visionAvailable())) {
      throw new Error(
        `Não consegui ler este PDF: ${why}. Conecte uma IA em Administração → Central de IA (ela lê qualquer PDF ou print), exporte o extrato em OFX/CSV ou cole o texto.`,
      )
    }
    const today = todayIso()
    setProgress('Preparando as páginas…')
    const pages = await fin.renderPdfPages(file, password)
    const read = await fin.readPdfPagesWithAi(pages, mode, today, (done, total) =>
      setProgress(`IA lendo as páginas ${done + 1}–${Math.min(done + 3, total)} de ${total}…`),
    )
    if (!read.lines.length)
      throw new Error(
        read.note ||
          'A IA não encontrou lançamentos neste PDF. Confira se é um extrato ou fatura com a lista de lançamentos.',
      )
    const rec = reconcileDayBalances(fillCutDates(read.lines, today), read.dayBalances)
    setEngineNote(
      `Não consegui ler o texto deste PDF (${why}); as páginas foram lidas por IA. Confira os valores e o sentido de cada linha.`,
    )
    build({ ...read, lines: rec.lines, balanceChecks: rec.checks }, file.name)
  }

  async function readFile(file: File, password?: string) {
    setReading(true)
    setError(null)
    setEngineNote(null)
    try {
      if (/\.pdf$/i.test(file.name)) {
        await readPdf(file, password)
      } else if (/\.(ofx|csv)$/i.test(file.name)) {
        // Cartão em OFX/CSV: o banco informa a compra como valor negativo.
        const list = await fin.parseStatementFile(file)
        const lines: DraftLine[] = list.map((l) => ({
          date: l.posted_on,
          description: l.description,
          amount_cents: card ? -l.amount_cents : l.amount_cents,
          installment_no: null,
          installments_total: null,
        }))
        build({ lines, format: 'generico', dueDate: null, invoiceTotal: null, declared: null }, file.name)
      } else analyze(await file.text(), file.name)
      setPw(null)
    } catch (e) {
      if (e instanceof PdfPasswordError) setPw({ file, incorrect: e.incorrect, value: '' })
      else setError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.')
    } finally {
      setReading(false)
      setProgress('')
    }
  }

  function pick(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/'))
    if (images.length) void readImages(images)
    else if (files[0]) void readFile(files[0])
  }

  useEffect(() => {
    if (initialFile && !started.current) {
      started.current = true
      pick([initialFile])
    } else if (initialText?.trim() && !started.current) {
      started.current = true
      analyze(initialText, 'Texto colado')
    }
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (key: number, p: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)))
  const chosen = rows.filter((r) => r.include)
  const total = chosen.reduce((a, r) => a + Math.abs(r.amount_cents), 0)
  const missing = card ? rows.filter((r) => r.include && !r.category_id).length : 0

  const sumIn = rows.filter((r) => r.amount_cents > 0).reduce((a, r) => a + r.amount_cents, 0)
  const sumOut = rows.filter((r) => r.amount_cents < 0).reduce((a, r) => a - r.amount_cents, 0)

  async function submit() {
    if (!chosen.length) return setError('Marque pelo menos uma linha para importar.')
    if (card) {
      const e: Record<number, string> = {}
      for (const r of chosen) {
        if (!r.title.trim()) e[r.key] = 'Informe a descrição.'
        else if (!r.category_id)
          e[r.key] = cats.length ? 'Escolha o tipo de custo.' : 'Não há tipos de custo. Crie em Cadastros.'
      }
      setErrors(e)
      if (Object.keys(e).length)
        return setError(
          `${Object.keys(e).length} compra(s) sem ${cats.length ? 'tipo de custo' : 'dados'}. Preencha os campos destacados ou desmarque as linhas.`,
        )
    }
    setError(null)
    let auto = 0
    const ok = await run(async () => {
      if (card) {
        const list: EntryInput[] = chosen.map((r) => {
          const { date, moved } = entryDateFor(r.date, account, targetYm)
          return {
            kind: 'saida',
            description: r.title.trim(),
            amount_cents: Math.abs(r.amount_cents),
            entry_date: date,
            status: 'programado',
            category_id: r.category_id,
            account_id: account.id,
            payment_method: null,
            installment_no: r.installment_no,
            installments_total: r.installments_total,
            invoice_issued: null,
            personal: r.personal,
            notes: moved ? `Compra original em ${dateBr(r.date)}.` : null,
            source_kind: 'fatura',
            source_ref: `${account.id}:${r.fingerprint}`,
          }
        })
        await fin.importCardEntries(list)
      } else {
        const lines = toStatementLines(chosen).map((l, i) => ({ ...l, description: chosen[i]!.title }))
        auto = (await fin.importStatementWithRules(account.id, fileName || 'Texto colado', lines)).auto
      }
    })
    if (ok)
      notify(
        'ok',
        card
          ? `${chosen.length} compra(s) importada(s) para a fatura.`
          : `${chosen.length} movimentação(ões) importada(s).${auto ? ` ${auto} já aprovada${auto === 1 ? '' : 's'} pelas suas regras;` : ''} Agora é só conciliar o resto.`,
      )
    if (ok) onClose()
  }

  const nu = parsed?.declared
  const check = nu && !card ? (sumIn === nu.in && sumOut === nu.out ? 'ok' : 'diff') : null

  return (
    <Drawer
      title={card ? `Importar fatura · ${account.name}` : `Importar extrato · ${account.name}`}
      onClose={onClose}
      footer={
        <>
          {parsed && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setParsed(null)
                setRows([])
                setErrors({})
              }}
            >
              Voltar
            </button>
          )}
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          {parsed && (
            <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
              {busy ? 'Importando…' : `Importar ${chosen.length}`}
            </button>
          )}
        </>
      }
    >
      {!parsed ? (
        <>
          <p className="af-note">
            {card
              ? 'Envie o PDF da fatura, um ou mais prints do app, ou cole o texto. Eu leio as compras, você confere e escolhe o tipo de custo de cada uma. O caixa só muda quando você registrar o pagamento da fatura.'
              : 'Envie o PDF do extrato, prints do app ou cole o texto copiado do app/site do banco. Você confere as linhas antes de importar; nada é conciliado sozinho.'}
          </p>
          <input
            ref={picker}
            type="file"
            accept=".pdf,.ofx,.csv,.txt,image/*"
            multiple
            hidden
            onChange={(e) => {
              pick(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => picker.current?.click()}
            disabled={reading}
          >
            {reading ? progress || 'Lendo…' : 'Escolher PDF, print (imagem) ou OFX/CSV'}
          </button>
          {pw && (
            <Field
              label="Senha do PDF"
              required
              error={
                pw.incorrect
                  ? 'Senha incorreta. Confira e tente de novo.'
                  : 'Este PDF é protegido por senha (em geral CPF/CNPJ ou data de nascimento, conforme o banco).'
              }
            >
              <input
                type="password"
                autoFocus
                value={pw.value}
                onChange={(e) => setPw({ ...pw, value: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && pw.value && void readFile(pw.file, pw.value)}
              />
            </Field>
          )}
          {pw && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!pw.value || reading}
              onClick={() => void readFile(pw.file, pw.value)}
            >
              Abrir PDF
            </button>
          )}
          <p className="af-hint">ou</p>
          <Field
            label="Colar o texto"
            hint="Abra o PDF, selecione tudo (Ctrl/⌘+A), copie e cole aqui. Também dá para colar um print (Ctrl/⌘+V). Pode colar só o trecho dos lançamentos."
          >
            <textarea
              rows={9}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onPaste={(e) => {
                const imgs = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'))
                if (imgs.length) {
                  e.preventDefault()
                  void readImages(imgs)
                }
              }}
              placeholder={
                card
                  ? '17/08  PORTO SEGURO AUTO PA/02 BZ  299,16\n01/10  APPLE COM/BILL  19,90 …'
                  : '01 OUT 2026  Total de entradas + 4.572,75\nTransferência recebida pelo Pix …  4.439,00'
              }
            />
          </Field>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={!text.trim()}
            onClick={() => analyze(text, 'Texto colado')}
          >
            Ler texto colado
          </button>
          {error && (
            <p className="form-alert form-alert--error" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <>
          <div className="fin-imp-sum">
            {card && parsed.dueDate && (
              <p>
                <b>Fatura de {monthLabel(targetYm ?? parsed.dueDate.slice(0, 7))}</b> · vence{' '}
                {dateBr(parsed.dueDate)}
                {parsed.invoiceTotal ? ` · total ${brl(parsed.invoiceTotal)}` : ''}
              </p>
            )}
            {card && !parsed.dueDate && (
              <p className="af-note">
                Não achei o vencimento no texto. As compras entram nas faturas pelas datas de compra e o dia
                de fechamento do cartão.
              </p>
            )}
            <p>
              {rows.length} linha{rows.length === 1 ? '' : 's'} lida{rows.length === 1 ? '' : 's'} ·{' '}
              {chosen.length} marcada{chosen.length === 1 ? '' : 's'} ({brl(total)})
            </p>
            {engineNote && <p className="form-alert form-alert--warn">{engineNote}</p>}
            {parsed.format === 'imagem' && (
              <p className="form-alert form-alert--warn">
                Leitura por imagem pode errar letras e valores. Confira cada linha com o print antes de
                importar.
              </p>
            )}
            {parsed.format === 'visao' && (
              <p className="af-note">
                Lido por IA a partir do print. Confira valores e o sentido (entrada/saída) de cada linha; o
                que ficou duvidoso vem destacado.
              </p>
            )}
            {parsed.balanceChecks?.map((c) => (
              <p key={c.date} className={c.status === 'ok' ? 'fin-done' : 'form-alert form-alert--warn'}>
                {c.status === 'ok' ? '✓ ' : ''}
                {c.text}
              </p>
            ))}
            {rows.some((r) => r.similar) && (
              <p className="form-alert form-alert--warn">
                {rows.filter((r) => r.similar).length} linha(s) parecem já estar cadastradas (mesmo valor,
                mesma conta, data próxima) e vieram desmarcadas. Marque só se forem compras diferentes, para
                não duplicar.
              </p>
            )}
            {check === 'ok' && (
              <p className="fin-done">
                ✓ Confere com o resumo do extrato (entradas {brl(nu!.in)} · saídas {brl(nu!.out)}).
              </p>
            )}
            {check === 'diff' && (
              <p className="form-alert form-alert--warn">
                Lido: entradas {brl(sumIn)} e saídas {brl(sumOut)}. O extrato informa entradas {brl(nu!.in)} e
                saídas {brl(nu!.out)}. Pode haver linhas faltando; confira antes de importar.
              </p>
            )}
          </div>
          {card && (
            <Field
              label="Tipo de custo para as compras sem tipo"
              hint="Aplica só nas marcadas que ainda estão sem tipo."
            >
              <select
                value={bulk}
                onChange={(e) => {
                  setBulk(e.target.value)
                  if (e.target.value)
                    setRows((rs) =>
                      rs.map((r) =>
                        r.include && !r.category_id ? { ...r, category_id: e.target.value } : r,
                      ),
                    )
                }}
              >
                <option value="">Selecione…</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {card && !cats.length && (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                onClose()
                goto('cadastros')
              }}
            >
              Ir para Cadastros
            </button>
          )}
          {card && missing > 0 && (
            <p className="af-hint">
              {missing} marcada{missing === 1 ? '' : 's'} sem tipo de custo.
            </p>
          )}
          <div className="fin-imp-list">
            {rows.map((r) => {
              const credit = card && r.amount_cents <= 0
              const moved = card && !credit && entryDateFor(r.date, account, targetYm).moved
              return (
                <div
                  key={r.key}
                  className={`fin-imp-row ${r.include ? '' : 'is-off'} ${errors[r.key] ? 'is-invalid' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={r.include}
                    disabled={credit}
                    aria-label="Importar esta linha"
                    onChange={(e) => patch(r.key, { include: e.target.checked })}
                  />
                  <span className="fin-imp-date">{dateBr(r.date).slice(0, 5)}</span>
                  <input
                    className="fin-imp-desc"
                    value={r.title}
                    onChange={(e) => patch(r.key, { title: e.target.value })}
                    aria-label="Descrição"
                  />
                  <span className={`fin-amount ${r.amount_cents > 0 && !card ? 'is-ok' : ''}`}>
                    {brl(card ? Math.abs(r.amount_cents) * (credit ? -1 : 1) : r.amount_cents)}
                  </span>
                  {card && !credit && (
                    <select
                      value={r.category_id}
                      onChange={(e) => patch(r.key, { category_id: e.target.value })}
                      aria-label="Tipo de custo"
                      disabled={!r.include}
                    >
                      <option value="">Tipo de custo…</option>
                      {cats.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {!card && (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => patch(r.key, { amount_cents: -r.amount_cents })}
                      title="Inverter entrada/saída"
                    >
                      {r.amount_cents > 0 ? 'Entrada' : 'Saída'} ⇄
                    </button>
                  )}
                  <small className="fin-imp-note">
                    {r.dup && 'Já importada antes. '}
                    {r.flipped && <b className="fin-imp-warn">Sentido corrigido pelo saldo do dia. </b>}
                    {r.dirUnsure && !r.flipped && !card && (
                      <b className="fin-imp-warn">Confira se é entrada ou saída. </b>
                    )}
                    {r.similar && <b className="fin-imp-warn">Parece já cadastrada: {r.similar}. </b>}
                    {r.uncertain && (
                      <label className="fin-check">
                        Dia cortado no print, confira:
                        <input
                          type="date"
                          value={r.date}
                          onChange={(e) => patch(r.key, { date: e.target.value, uncertain: false })}
                        />
                      </label>
                    )}
                    {credit && 'Crédito ou pagamento: não vira compra. '}
                    {r.installments_total ? `Parcela ${r.installment_no}/${r.installments_total}. ` : ''}
                    {moved ? 'Compra antiga: entra nesta fatura. ' : ''}
                    {card && !credit && (
                      <label className="fin-check">
                        <input
                          type="checkbox"
                          checked={r.personal}
                          onChange={(e) => patch(r.key, { personal: e.target.checked })}
                        />{' '}
                        Pessoal
                      </label>
                    )}
                  </small>
                  {errors[r.key] && (
                    <span className="af-error-msg" role="alert">
                      {errors[r.key]}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          {error && (
            <p className="form-alert form-alert--error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </Drawer>
  )
}
