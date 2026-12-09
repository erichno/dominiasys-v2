import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { WEEKDAYS, WEEKDAYS_SHORT, formatInt, heatGrid, type HeatCell } from '../domain/report'

// Gráficos feitos à mão em SVG/HTML (a aplicação não usa biblioteca de gráficos). Cores vêm das variáveis
// --sa-1…3 (paleta validada para a superfície escura) e todo gráfico tem uma versão em tabela na tela.

// ---------------------------------------------------------------- linhas no tempo

export interface TrendSeries {
  key: string
  label: string
  color: string
  values: readonly number[]
  /** Pinta a área sob a linha (só a primeira série costuma usar). */
  area?: boolean
}

interface TrendProps {
  labels: readonly string[]
  /** Nome longo do dia para a dica ("segunda, 07/12"). */
  describe: (index: number) => string
  /** Texto curto do eixo ("07/12"). */
  tick: (index: number) => string
  series: readonly TrendSeries[]
  /** Pontos de ocorrência (ex.: dias com contato), desenhados na base do gráfico. */
  markers?: { label: string; color: string; values: readonly number[] }
  ariaLabel: string
}

const PAD = { l: 44, r: 14, t: 14, b: 30 }

/** Largura real do espaço do gráfico: ele se desenha nela (texto em tamanho normal, inclusive no celular). */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(720)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry?.contentRect.width ?? 0)
      if (w > 0) setWidth(w)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

/** Maior valor "redondo" do eixo (1, 2, 5 × 10ⁿ) com 4 faixas. */
function niceMax(max: number) {
  if (max <= 4) return 4
  const raw = max / 4
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow
  return step * 4
}

export function TrendChart({ labels, describe, tick, series, markers, ariaLabel }: TrendProps) {
  const [hover, setHover] = useState<number | null>(null)
  const { ref, width: W } = useWidth()
  const H = W < 520 ? 210 : 250
  const n = labels.length
  const iw = W - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)))
  const x = (i: number) => PAD.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1))
  const y = (v: number) => PAD.t + ih - (v / max) * ih
  const line = (values: readonly number[]) =>
    values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const ticks = useMemo(() => {
    const count = Math.max(2, Math.min(n, 7, Math.floor(W / 80)))
    return Array.from(
      new Set(Array.from({ length: count }, (_, k) => Math.round((k * (n - 1)) / Math.max(1, count - 1)))),
    )
  }, [n, W])

  function at(clientX: number, rect: DOMRect) {
    const px = ((clientX - rect.left) / rect.width) * W
    return Math.max(0, Math.min(n - 1, Math.round(((px - PAD.l) / iw) * (n - 1))))
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') setHover((h) => Math.min(n - 1, (h ?? -1) + 1))
    else if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? n) - 1))
    else if (e.key === 'Escape') setHover(null)
    else return
    e.preventDefault()
  }

  return (
    <div className="sa-trend" ref={ref}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
        onPointerMove={(e) => setHover(at(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setHover(null)}
      >
        {[0, 1, 2, 3, 4].map((k) => {
          const v = (max / 4) * k
          return (
            <g key={k}>
              <line className="sa-grid" x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} />
              <text className="sa-axis" x={PAD.l - 8} y={y(v) + 4} textAnchor="end">
                {formatInt(v)}
              </text>
            </g>
          )
        })}
        {ticks.map((i) => (
          <text
            key={i}
            className="sa-axis"
            x={x(i)}
            y={H - 8}
            textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
          >
            {tick(i)}
          </text>
        ))}
        {series.map((s) =>
          s.area ? (
            <path
              key={`${s.key}-area`}
              d={`${line(s.values)} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`}
              fill={s.color}
              opacity={0.14}
            />
          ) : null,
        )}
        {series.map((s) => (
          <path
            key={s.key}
            d={line(s.values)}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {markers?.values.map((v, i) =>
          v > 0 ? (
            <circle key={i} className="sa-marker" cx={x(i)} cy={y(0) - 1} r={5} fill={markers.color} />
          ) : null,
        )}
        {hover != null && (
          <g pointerEvents="none">
            <line className="sa-cross" x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} />
            {series.map((s) => (
              <circle
                key={s.key}
                className="sa-dot"
                cx={x(hover)}
                cy={y(s.values[hover] ?? 0)}
                r={4.5}
                fill={s.color}
              />
            ))}
          </g>
        )}
      </svg>
      {hover != null && (
        <div
          className="sa-tip"
          role="status"
          style={{ left: `${(x(hover) / W) * 100}%` }}
          data-side={x(hover) / W > 0.62 ? 'left' : 'right'}
        >
          <b>{describe(hover)}</b>
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} aria-hidden />
              {s.label}
              <strong>{formatInt(s.values[hover] ?? 0)}</strong>
            </span>
          ))}
          {markers && (markers.values[hover] ?? 0) > 0 && (
            <span>
              <i className="sa-tip-marker" style={{ background: markers.color }} aria-hidden />
              {markers.label}
              <strong>{formatInt(markers.values[hover] ?? 0)}</strong>
            </span>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- lista de barras

export interface BarItem {
  key: string
  label: string
  value: number
  /** Texto à direita; por padrão, o valor. */
  valueLabel?: string
  hint?: string
}

export function BarList({
  items,
  color = 'var(--sa-1)',
  empty,
}: {
  items: readonly BarItem[]
  color?: string
  empty: string
}) {
  const max = Math.max(1, ...items.map((i) => i.value))
  if (!items.length) return <p className="sa-empty">{empty}</p>
  return (
    <ul className="sa-bars">
      {items.map((item) => (
        <li key={item.key} title={item.hint}>
          <span className="sa-bar-label">{item.label}</span>
          <span className="sa-bar-value">{item.valueLabel ?? formatInt(item.value)}</span>
          <span className="sa-bar-track" aria-hidden>
            <span style={{ width: `${Math.max(2, (item.value / max) * 100)}%`, background: color }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------- barra dividida

export interface SplitPart {
  key: string
  label: string
  value: number
  color: string
}

/** Uma barra única repartida entre poucas partes (aparelhos, novos × recorrentes), com legenda e valores. */
export function SplitBar({ parts, ariaLabel }: { parts: readonly SplitPart[]; ariaLabel: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  if (total <= 0) return <p className="sa-empty">Sem dados no período.</p>
  return (
    <div>
      <div className="sa-split" role="img" aria-label={ariaLabel}>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <span
              key={p.key}
              style={{ flexGrow: p.value, background: p.color }}
              title={`${p.label}: ${formatInt(p.value)}`}
            />
          ))}
      </div>
      <ul className="sa-legend">
        {parts.map((p) => (
          <li key={p.key}>
            <i style={{ background: p.color }} aria-hidden />
            <span>{p.label}</span>
            <b>{formatInt(p.value)}</b>
            <small>{Math.round((p.value / total) * 100)}%</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------- mapa de calor

export function Heatmap({ cells }: { cells: readonly HeatCell[] }) {
  const { grid, max } = useMemo(() => heatGrid(cells), [cells])
  const [active, setActive] = useState<{ d: number; h: number } | null>(null)
  const caption = useId()
  const describe = (d: number, h: number) => {
    const v = grid[d]![h]!
    return `${WEEKDAYS[d]!.replace(/^./, (c) => c.toUpperCase())}, ${String(h).padStart(2, '0')}h: ${formatInt(v)} ${v === 1 ? 'visualização' : 'visualizações'}`
  }
  return (
    <div className="sa-heat">
      <p id={caption} className="sa-heat-caption" aria-live="polite">
        {active ? describe(active.d, active.h) : 'Passe o mouse (ou toque) em um quadrado para ver o número.'}
      </p>
      <div
        className="sa-heat-grid"
        role="group"
        aria-describedby={caption}
        aria-label="Visualizações por dia da semana e hora"
      >
        <div className="sa-heat-row" aria-hidden>
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="sa-heat-hour">
              {h % 3 === 0 ? h : ''}
            </span>
          ))}
        </div>
        {grid.map((row, d) => (
          <div key={d} className="sa-heat-row">
            <span className="sa-heat-day">{WEEKDAYS_SHORT[d]}</span>
            {row.map((v, h) => (
              <button
                key={h}
                type="button"
                className="sa-heat-cell"
                aria-label={describe(d, h)}
                style={{ '--heat': max ? Math.sqrt(v / max) : 0 } as React.CSSProperties}
                data-empty={v === 0}
                onPointerEnter={() => setActive({ d, h })}
                onFocus={() => setActive({ d, h })}
                onClick={() => setActive({ d, h })}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
