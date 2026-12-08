import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  STATUS_LABEL,
  brl,
  isOverdue,
  type EntryInput,
  type EntryStatus,
  type FinData,
  type FinEntry,
  type Slice,
} from '../domain/finance'
import type { Notify } from './use-run'

export type { Notify }
export type EntryTarget = { entry?: FinEntry; preset?: Partial<EntryInput> }
export type TabKey =
  'visao' | 'balanco' | 'lancamentos' | 'extratos' | 'cartoes' | 'fundos' | 'custos' | 'metas' | 'cadastros'

/** O que toda tela do módulo recebe. */
export type Ctx = {
  data: FinData
  ym: string
  canEdit: boolean
  notify: Notify
  reload: () => void
  openEntry: (t?: EntryTarget) => void
  goto: (tab: TabKey) => void
  setMonth: (ym: string) => void
}

const TONE: Record<EntryStatus, string> = {
  recebido: 'ok',
  pago: 'neutral',
  a_receber: 'warn',
  em_aberto: 'danger',
  programado: 'info',
}

export function StatusPill({
  entry,
  onClick,
  disabled,
}: {
  entry: Pick<FinEntry, 'status' | 'entry_date'>
  onClick?: () => void
  disabled?: boolean
}) {
  const late = isOverdue(entry)
  const cls = `fin-pill fin-pill--${late ? 'danger' : TONE[entry.status]}`
  const label = late ? `${STATUS_LABEL[entry.status]} · vencido` : STATUS_LABEL[entry.status]
  return onClick ? (
    <button
      type="button"
      className={cls}
      onClick={onClick}
      disabled={disabled}
      title={disabled ? undefined : 'Clique para alternar o status'}
    >
      {label}
    </button>
  ) : (
    <span className={cls}>{label}</span>
  )
}

export function BarList({
  items,
  tone,
}: {
  items: { label: string; value: string; pct: number }[]
  tone?: 'ink'
}) {
  if (!items.length) return <p className="muted fin-empty-line">Sem lançamentos neste mês.</p>
  return (
    <div className="fin-bars">
      {items.map((it) => (
        <div key={it.label} className="fin-bar">
          <div className="fin-bar-top">
            <span>{it.label}</span>
            <b>{it.value}</b>
          </div>
          <div className="fin-bar-track">
            <div
              className={`fin-bar-fill ${tone === 'ink' ? 'is-ink' : ''}`}
              style={{ width: `${Math.max(2, it.pct)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Cores das fatias (a ordem acompanha as maiores): tons do painel, sem competir entre si. */
const SLICE_COLORS = ['#38bdf8', '#2563eb', '#10b981', '#f59e0b', '#a78bfa', '#94a3b8', '#f472b6']
const WARN_COLOR = '#f87171'
const REST_COLOR = '#64748b'

/** Rosca com a fatia (%) de cada categoria + legenda com valor. A fatia de aporte aparece em vermelho. */
export function ShareChart({
  slices,
  total,
  label,
  totalLabel,
}: {
  slices: Slice[]
  total: number
  label: string
  totalLabel: string
}) {
  const [openRest, setOpenRest] = useState(false)
  if (!slices.length) return <p className="muted fin-empty-line">Sem lançamentos neste mês.</p>
  // Onde cada fatia começa na volta (soma das anteriores).
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((a, x) => a + x.pct, 0))
  const colorOf = (s: Slice, i: number) =>
    s.warn ? WARN_COLOR : s.label.startsWith('Outras (') ? REST_COLOR : SLICE_COLORS[i % SLICE_COLORS.length]
  const pct1 = (n: number) =>
    `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
  return (
    <div className="fin-share">
      <div className="fin-share-donut">
        <svg
          viewBox="0 0 42 42"
          role="img"
          aria-label={`${label}: ${slices.map((s) => `${s.label} ${pct1(s.pct)}`).join(', ')}`}
        >
          <circle cx="21" cy="21" r="15.9155" fill="none" stroke="#1b3550" strokeWidth="6" />
          {slices.map((s, i) => {
            const len = Math.max(0, s.pct - (slices.length > 1 ? 0.6 : 0))
            const off = 25 - starts[i]!
            return (
              <circle
                key={s.label}
                cx="21"
                cy="21"
                r="15.9155"
                fill="none"
                stroke={colorOf(s, i)}
                strokeWidth="6"
                strokeDasharray={`${len} ${100 - len}`}
                strokeDashoffset={off}
              />
            )
          })}
        </svg>
        <div className="fin-share-center">
          <small>{totalLabel}</small>
          <b>{brl(total)}</b>
        </div>
      </div>
      <ul className="fin-share-legend">
        {slices.map((s, i) => (
          <li key={s.label} className={s.warn ? 'is-warn' : ''}>
            <i style={{ background: colorOf(s, i) }} aria-hidden />
            <span className="fin-share-name">
              {s.rest ? (
                <button
                  type="button"
                  className="fin-share-toggle"
                  aria-expanded={openRest}
                  onClick={() => setOpenRest((v) => !v)}
                >
                  {s.label}
                  <em>{openRest ? 'ocultar o que está dentro' : 'ver o que está dentro'}</em>
                </button>
              ) : (
                s.label
              )}
              {s.warn && <em>dinheiro de fora</em>}
            </span>
            <b className="fin-share-pct">{pct1(s.pct)}</b>
            <span className="fin-share-val">{brl(s.cents)}</span>
            {s.rest && openRest && (
              <ul className="fin-share-rest" aria-label={`O que está em ${s.label}`}>
                {s.rest.map((r) => (
                  <li key={r.label}>
                    <span className="fin-share-name">{r.label}</span>
                    <b className="fin-share-pct">{pct1(r.pct)}</b>
                    <span className="fin-share-val">{brl(r.cents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Kpi({
  label,
  value,
  sub,
  tone,
}: {
  label: string
  value: string
  sub?: string
  tone?: 'ok' | 'danger'
}) {
  return (
    <div className="fin-kpi">
      <span className="fin-kpi-label">{label}</span>
      <strong className={`fin-kpi-value ${tone ? `is-${tone}` : ''}`}>{value}</strong>
      {sub && <span className="fin-kpi-sub">{sub}</span>}
    </div>
  )
}

/** Gaveta lateral (tela cheia no celular). Esc e clique fora fecham. */
export function Drawer({
  title,
  onClose,
  children,
  footer,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    ref.current?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea')?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fin-drawer" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="fin-drawer-backdrop" aria-label="Fechar" onClick={onClose} />
      <aside className="fin-drawer-panel" ref={ref}>
        <div className="fin-drawer-head">
          <h2>{title}</h2>
          <button type="button" className="fin-x" aria-label="Fechar" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="fin-drawer-body">{children}</div>
        {footer && <div className="fin-drawer-foot">{footer}</div>}
      </aside>
    </div>
  )
}

/** Campo com rótulo, dica e mensagem de erro no próprio campo (nada falha em silêncio). */
export function Field({
  label,
  error,
  hint,
  required,
  children,
}: {
  label: string
  error?: string | null
  hint?: string
  required?: boolean
  children: ReactNode
}) {
  return (
    <label className={`af-field ${error ? 'is-invalid' : ''}`}>
      <span className="af-label">
        {label}
        {required && <span className="af-req"> *</span>}
      </span>
      {children}
      {error ? (
        <span className="af-error-msg" role="alert">
          {error}
        </span>
      ) : hint ? (
        <small className="af-hint">{hint}</small>
      ) : null}
    </label>
  )
}

export function EmptyCta({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty-state fin-empty">
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  )
}
