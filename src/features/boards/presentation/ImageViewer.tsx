import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { stepIndex } from '../domain/attachment'
import { Button, Spinner } from '@/shared/ui'

export interface ViewerImage {
  readonly id: string
  readonly name: string
  /** Ainda pode não ter chegado (o endereço é pedido ao servidor). */
  readonly url: string | undefined
}

interface ImageViewerProps {
  images: readonly ViewerImage[]
  index: number
  onIndexChange: (index: number) => void
  onClose: () => void
  onDownload: (id: string) => void
}

/** Distância mínima (px) de um deslize horizontal para trocar de imagem. */
const SWIPE = 50

/**
 * Imagem ampliada em tela cheia: setas, teclado (← → Esc), deslize no celular e toque para alternar entre
 * "caber na tela" e tamanho real. O Esc é tratado aqui e NÃO chega ao painel do card (que fecharia junto).
 */
export function ImageViewer({ images, index, onIndexChange, onClose, onDownload }: ImageViewerProps) {
  const [zoomed, setZoomed] = useState(false)
  const swipeStart = useRef<number | null>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const current = images[index]
  const many = images.length > 1

  const go = (delta: number) => {
    setZoomed(false)
    onIndexChange(stepIndex(index, delta, images.length))
  }

  useEffect(() => {
    dialog.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      } else if (event.key === 'ArrowRight' && many) go(1)
      else if (event.key === 'ArrowLeft' && many) go(-1)
    }
    // Captura no documento: chega antes do atalho de Esc do painel do card, que está na janela.
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` só depende de `index`/`images`, já listados
  }, [index, images.length, many, onClose])

  if (!current) return null

  return createPortal(
    <div
      ref={dialog}
      tabIndex={-1}
      className="bd-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={`Imagem ${index + 1} de ${images.length}: ${current.name}`}
      onPointerDown={(event) => {
        if (event.pointerType === 'touch') swipeStart.current = event.clientX
      }}
      onPointerUp={(event) => {
        const start = swipeStart.current
        swipeStart.current = null
        if (start === null || !many || zoomed) return
        const moved = event.clientX - start
        if (Math.abs(moved) >= SWIPE) go(moved < 0 ? 1 : -1)
      }}
    >
      <header className="bd-viewer__bar">
        <p className="bd-viewer__title">
          <strong>{current.name}</strong>
          <span className="bd-muted">
            {index + 1} / {images.length}
          </span>
        </p>
        <Button variant="secondary" size="sm" onClick={() => onDownload(current.id)}>
          Baixar
        </Button>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Fechar imagem">
          ✕
        </Button>
      </header>

      <div
        className={`bd-viewer__stage${zoomed ? ' is-zoomed' : ''}`}
        onClick={(event) => event.target === event.currentTarget && onClose()}
      >
        {current.url ? (
          <img
            key={current.id}
            src={current.url}
            alt={current.name}
            onClick={() => setZoomed((value) => !value)}
            title={zoomed ? 'Toque para ajustar à tela' : 'Toque para ver no tamanho real'}
          />
        ) : (
          <Spinner />
        )}
      </div>

      {many && (
        <>
          <button
            type="button"
            className="bd-viewer__nav bd-viewer__nav--prev"
            onClick={() => go(-1)}
            aria-label="Imagem anterior"
          >
            ‹
          </button>
          <button
            type="button"
            className="bd-viewer__nav bd-viewer__nav--next"
            onClick={() => go(1)}
            aria-label="Próxima imagem"
          >
            ›
          </button>
        </>
      )}
    </div>,
    document.body,
  )
}
