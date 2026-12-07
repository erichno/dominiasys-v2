import { useEffect, useState } from 'react'
import { useBoards } from './boards-context'
import { canPreviewInline, type CardAttachment } from '../domain/attachment'

/** Endereços temporários das imagens do card (miniaturas e visualizador), pedidos uma vez por anexo. */
export function useImageUrls(items: readonly CardAttachment[]): Readonly<Record<string, string>> {
  const { attachments } = useBoards()
  const [urls, setUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    for (const item of items) {
      if (!canPreviewInline(item.fileName, item.mimeType) || urls[item.id]) continue
      void attachments.link(item, 'open').then((result) => {
        if (active && result.ok) setUrls((current) => ({ ...current, [item.id]: result.value }))
      })
    }
    return () => {
      active = false
    }
    // `urls` fica de fora de propósito: o efeito só precisa rodar quando a lista de anexos muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attachments, items])

  return urls
}
