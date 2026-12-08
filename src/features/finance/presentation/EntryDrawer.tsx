import { useState } from 'react'
import {
  PAYMENT_METHODS,
  STATUS_LABEL,
  STATUSES_BY_KIND,
  dateBr,
  expandRepeat,
  invoiceYm,
  monthLabel,
  moneyField,
  parseMoney,
  todayIso,
  type EntryInput,
  type EntryKind,
  type EntryStatus,
  type FinData,
  type FinEntry,
  type RoleOverride,
} from '../domain/finance'
import { findSimilarEntry } from '../domain/text-import'
import { useRun } from './use-run'
import { Drawer, Field, type EntryTarget, type Notify, type TabKey } from './shared'
import { confirmDelete } from './confirm'
import { useFinance } from './finance-context'

type Props = {
  data: FinData
  ym: string
  target: EntryTarget
  notify: Notify
  reload: () => void
  onClose: () => void
  goto: (t: TabKey) => void
  /** Abre a projeção (copiar nos próximos meses) a partir deste lançamento já salvo. */
  onProject?: (entry: FinEntry) => void
}

const defaultDate = (ym: string) => {
  const t = todayIso()
  return t.startsWith(ym) ? t : `${ym}-01`
}

export function EntryDrawer({ data, ym, target, notify, reload, onClose, goto, onProject }: Props) {
  const fin = useFinance()
  const { entry, preset } = target
  const editing = !!entry
  const accounts = data.accounts.filter((a) => !a.archived_at || a.id === entry?.account_id)
  const init = entry ?? preset
  const firstConta = accounts.find((a) => a.kind === 'conta')
  const [kind, setKind] = useState<EntryKind>(init?.kind ?? 'entrada')
  const [description, setDescription] = useState(init?.description ?? '')
  const [amount, setAmount] = useState(init?.amount_cents ? moneyField(Math.abs(init.amount_cents)) : '')
  const [refund, setRefund] = useState((init?.amount_cents ?? 0) < 0)
  const [date, setDate] = useState(init?.entry_date ?? defaultDate(ym))
  const [accountId, setAccountId] = useState(init?.account_id ?? firstConta?.id ?? '')
  const [categoryId, setCategoryId] = useState(init?.category_id ?? '')
  const [status, setStatus] = useState<EntryStatus>(
    init?.status ?? (init?.kind === 'saida' ? 'em_aberto' : 'a_receber'),
  )
  const [method, setMethod] = useState(init?.payment_method ?? '')
  const [invoice, setInvoice] = useState<'' | 'sim' | 'nao'>(
    init?.invoice_issued == null ? '' : init.invoice_issued ? 'sim' : 'nao',
  )
  const [personal, setPersonal] = useState(init?.personal ?? false)
  const [role, setRole] = useState<'' | RoleOverride>(init?.contract_role ?? '')
  const [notes, setNotes] = useState(init?.notes ?? '')
  // Correção pontual da natureza do custo (vence a conta de custo e a categoria); vazio = automático.
  const [costNature, setCostNature] = useState<'' | 'fixo' | 'variavel' | 'misto'>(init?.cost_nature ?? '')
  const [costPct, setCostPct] = useState(String(Math.round((init?.cost_fixed_bps ?? 5000) / 100)))
  const [repeat, setRepeat] = useState('1')
  const [repeatMode, setRepeatMode] = useState<'each' | 'split'>('each')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [dupWarn, setDupWarn] = useState<string | null>(null)
  const { busy, run } = useRun(notify, reload)

  const account = accounts.find((a) => a.id === accountId)
  const onCard = account?.kind === 'cartao'
  const effKind: EntryKind = onCard ? 'saida' : kind
  const categories = data.categories.filter(
    (c) => c.kind === effKind && (!c.archived_at || c.id === entry?.category_id),
  )
  const statuses = STATUSES_BY_KIND[effKind]
  const effStatus: EntryStatus = onCard ? 'programado' : statuses.includes(status) ? status : statuses[0]!
  const repeatCount = Math.max(1, Math.min(60, Number(repeat) || 1))
  const isRefund = onCard && refund
  const invoiceInfo = onCard && account?.closing_day && date ? invoiceYm(date, account.closing_day) : null

  function switchKind(k: EntryKind) {
    setKind(k)
    setStatus(k === 'entrada' ? 'a_receber' : 'em_aberto')
    setCategoryId('')
  }

  function validate() {
    const e: Record<string, string> = {}
    if (!description.trim()) e.description = 'Descreva o lançamento (ex.: Diagnóstico — Empresa X).'
    const cents = parseMoney(amount)
    if (!cents) e.amount = 'Informe o valor (ex.: 1.250,00).'
    else if (cents < 0 && !onCard)
      e.amount =
        'Valor negativo só vale para estorno ou crédito em um cartão. Aqui, informe um valor maior que zero.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) e.date = 'Informe a data.'
    if (!accountId) e.account = 'Escolha a conta ou o cartão. Se ainda não há nenhum, cadastre em Cadastros.'
    if (!categoryId)
      e.category = categories.length
        ? `Escolha ${effKind === 'entrada' ? 'o segmento' : 'o tipo de custo'}.`
        : `Não há ${effKind === 'entrada' ? 'segmentos' : 'tipos de custo'} cadastrados. Crie em Cadastros.`
    if (!editing && (!Number.isInteger(Number(repeat)) || Number(repeat) < 1 || Number(repeat) > 60))
      e.repeat = 'Use um número de 1 a 60.'
    setErrors(e)
    return e
  }

  async function submit() {
    if (Object.keys(validate()).length) return
    const cents = Math.abs(parseMoney(amount)!)
    const signed = isRefund || parseMoney(amount)! < 0 ? -cents : cents
    if (!editing && !dupWarn) {
      const same = findSimilarEntry(
        { date, amount_cents: cents },
        data.entries.filter((e) => e.kind === effKind && e.amount_cents < 0 === signed < 0),
        accountId,
        3,
      )
      if (same) {
        const sameInv =
          onCard && account?.closing_day
            ? ` (na fatura de ${monthLabel(invoiceYm(same.entry_date, account.closing_day))})`
            : ''
        const here = invoiceInfo ? ` Este novo entraria na fatura de ${monthLabel(invoiceInfo)}.` : ''
        setDupWarn(
          `Já existe “${same.description}” de ${dateBr(same.entry_date)}${sameInv} com o mesmo valor nesta conta.${here} Se for outro lançamento, clique em “Salvar mesmo assim”.`,
        )
        return
      }
    }
    const input: EntryInput = {
      id: entry?.id,
      kind: effKind,
      description,
      amount_cents: signed,
      entry_date: date,
      status: effStatus,
      category_id: categoryId,
      account_id: accountId,
      payment_method: onCard ? null : method || null,
      installment_no: entry?.installment_no ?? null,
      installments_total: entry?.installments_total ?? null,
      invoice_issued: onCard || effKind === 'saida' || !invoice ? null : invoice === 'sim',
      personal: onCard ? personal : false,
      notes,
    }
    // Só manda o campo quando há o que gravar (ou limpar): lançamentos comuns seguem salvando mesmo antes da migração da coluna.
    const wantRole = effKind === 'entrada' && !onCard && role ? role : null
    if (wantRole || entry?.contract_role) input.contract_role = wantRole
    // Mesmo cuidado com a natureza do custo: só vai quando há o que gravar ou limpar.
    const pct = Math.max(0, Math.min(100, Number(costPct) || 0))
    if (effKind === 'saida' && costNature) {
      input.cost_nature = costNature
      input.cost_fixed_bps = costNature === 'misto' ? Math.round(pct * 100) : null
    } else if (entry?.cost_nature) {
      input.cost_nature = null
      input.cost_fixed_bps = null
    }
    const ok = await run(
      async () => {
        if (!editing && repeatCount > 1) await fin.createEntries(expandRepeat(input, repeatCount, repeatMode))
        else await fin.saveEntry(input)
      },
      editing
        ? 'Lançamento atualizado.'
        : repeatCount > 1
          ? `${repeatCount} lançamentos criados.`
          : signed < 0 && invoiceInfo
            ? `Crédito lançado na fatura de ${monthLabel(invoiceInfo)}${invoiceInfo !== ym ? ` (você está vendo ${monthLabel(ym)}; mude o mês para vê-lo)` : ''}: abate o valor da fatura.`
            : invoiceInfo
              ? `Compra salva na fatura de ${monthLabel(invoiceInfo)}${invoiceInfo !== ym ? ` (você está vendo ${monthLabel(ym)}; mude o mês para vê-la)` : ''}.`
              : 'Lançamento salvo.',
    )
    if (ok) onClose()
  }

  async function remove() {
    if (!entry || !confirmDelete('este lançamento')) return
    if (await run(() => fin.deleteEntry(entry.id), 'Lançamento apagado.')) onClose()
  }

  return (
    <Drawer
      title={editing ? 'Editar lançamento' : 'Novo lançamento'}
      onClose={onClose}
      footer={
        <>
          {editing && (
            <button
              type="button"
              className="btn btn-ghost btn-sm fin-danger-btn"
              onClick={remove}
              disabled={busy}
            >
              Apagar
            </button>
          )}
          {editing && onProject && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onProject(entry)}
              disabled={busy}
              title="Copiar este lançamento para os próximos meses ou anos (parcelas, contas fixas, renovações)"
            >
              Projetar…
            </button>
          )}
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
            {busy ? 'Salvando…' : dupWarn ? 'Salvar mesmo assim' : 'Salvar'}
          </button>
        </>
      }
    >
      {dupWarn && (
        <p className="form-alert form-alert--warn" role="alert">
          {dupWarn}
        </p>
      )}
      {!onCard && (
        <div className="segmented fin-seg" role="group" aria-label="Tipo">
          {(['entrada', 'saida'] as const).map((k) => (
            <button
              key={k}
              type="button"
              className={effKind === k ? 'is-active' : ''}
              onClick={() => switchKind(k)}
              aria-pressed={effKind === k}
            >
              {k === 'entrada' ? 'Entrada' : 'Saída'}
            </button>
          ))}
        </div>
      )}
      <Field label="Descrição" required error={errors.description}>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Ex.: Diagnóstico — Empresa X"
        />
      </Field>
      <div className="fin-grid2">
        <Field
          label={isRefund ? 'Valor do crédito (R$)' : 'Valor (R$)'}
          required
          error={errors.amount}
          hint={
            !editing && repeatCount > 1 && repeatMode === 'split'
              ? 'Valor total, dividido nas parcelas.'
              : undefined
          }
        >
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
          />
        </Field>
        <Field
          label={
            onCard
              ? 'Data da compra'
              : effKind === 'entrada'
                ? 'Data prevista / recebida'
                : 'Vencimento / pagamento'
          }
          required
          error={errors.date}
        >
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Conta ou cartão" required error={errors.account}>
        <select
          value={accountId}
          onChange={(e) => {
            setAccountId(e.target.value)
            setCategoryId('')
          }}
        >
          <option value="">Selecione…</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.kind === 'cartao' ? 'Cartão · ' : ''}
              {a.name}
              {a.last4 ? ` ••${a.last4}` : ''}
            </option>
          ))}
        </select>
      </Field>
      {effKind === 'saida' && !(onCard && personal) && (
        <Field
          label="Natureza do custo"
          hint="Automática: vale a classificação da conta (nome do gasto) ou da categoria, em Finanças → Custos. Escolha aqui só para corrigir este lançamento."
        >
          <select value={costNature} onChange={(e) => setCostNature(e.target.value as typeof costNature)}>
            <option value="">Automática</option>
            <option value="fixo">Fixo</option>
            <option value="variavel">Variável</option>
            <option value="misto">Misto</option>
          </select>
          {costNature === 'misto' && (
            <label className="fin-cost-pct">
              % fixo{' '}
              <input
                type="number"
                min={0}
                max={100}
                value={costPct}
                onChange={(e) => setCostPct(e.target.value)}
                aria-label="Percentual fixo deste lançamento"
              />
            </label>
          )}
        </Field>
      )}
      {onCard && (
        <label className="af-checkbox-row">
          <input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} />
          <span>É estorno ou crédito (compra devolvida, IOF devolvido…): abate o valor da fatura</span>
        </label>
      )}
      {invoiceInfo && (
        <p className="af-note">
          Compra no cartão: não mexe no caixa agora. Com esta data, entra na{' '}
          <b>fatura de {monthLabel(invoiceInfo)}</b>
          {account?.closing_day
            ? ` (a fatura fecha dia ${account.closing_day}: compras a partir do dia ${account.closing_day + 1} vão para a fatura seguinte)`
            : ''}
          . O caixa só sente quando você registrar o pagamento da fatura.
        </p>
      )}
      <Field label={effKind === 'entrada' ? 'Segmento' : 'Tipo de custo'} required error={errors.category}>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Selecione…</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      {errors.category && !categories.length && (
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
      {!onCard && (
        <div className="fin-grid2">
          <Field label="Status">
            <select value={effStatus} onChange={(e) => setStatus(e.target.value as EntryStatus)}>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Forma de pagamento">
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="">Não informar</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
        </div>
      )}
      {!onCard && effKind === 'entrada' && (
        <Field label="Nota fiscal">
          <select value={invoice} onChange={(e) => setInvoice(e.target.value as '' | 'sim' | 'nao')}>
            <option value="">Não informar</option>
            <option value="sim">Emitida</option>
            <option value="nao">Sem nota</option>
          </select>
        </Field>
      )}
      {!onCard && effKind === 'entrada' && (
        <Field
          label="Conta como"
          hint="Nos relatórios de contratos fechados. Automático: venda extra pelo texto, parcela do campo de parcela, pagamento parcelado de cliente que já tinha lançamento, ou contrato novo. Corrija aqui quando errar."
        >
          <select value={role} onChange={(e) => setRole(e.target.value as '' | RoleOverride)}>
            <option value="">Automático</option>
            <option value="novo">Contrato novo</option>
            <option value="parcela">Parcela de contrato já fechado</option>
            <option value="extra">Venda extra (extensão do contrato)</option>
            <option value="outra">Outra entrada (devolução, avulso)</option>
          </select>
        </Field>
      )}
      {onCard && (
        <label className="af-checkbox-row">
          <input type="checkbox" checked={personal} onChange={(e) => setPersonal(e.target.checked)} />
          <span>Compra pessoal (não é custo da empresa)</span>
        </label>
      )}
      {!editing && (
        <div className="fin-repeat">
          <Field
            label="Repetir / parcelar (meses)"
            error={errors.repeat}
            hint="1 = lançamento único. Para custo fixo, repita o mesmo valor; para venda parcelada, divida o total."
          >
            <input inputMode="numeric" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          </Field>
          {repeatCount > 1 && (
            <div className="segmented fin-seg" role="group" aria-label="Como repetir">
              <button
                type="button"
                className={repeatMode === 'each' ? 'is-active' : ''}
                onClick={() => setRepeatMode('each')}
              >
                Mesmo valor todo mês
              </button>
              <button
                type="button"
                className={repeatMode === 'split' ? 'is-active' : ''}
                onClick={() => setRepeatMode('split')}
              >
                Dividir o total
              </button>
            </div>
          )}
        </div>
      )}
      {entry?.installments_total && (
        <p className="af-note">
          Parcela {entry.installment_no}/{entry.installments_total}
        </p>
      )}
      {(entry?.source_kind === 'checkout' ||
        entry?.source_kind === 'inscricao' ||
        entry?.source_kind === 'pagamento') && (
        <p className="af-note">Importado de um pagamento confirmado no sistema (Pagamentos).</p>
      )}
      <Field label="Observação">
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Drawer>
  )
}
