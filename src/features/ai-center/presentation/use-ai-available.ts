import { useEffect, useState } from 'react'
import { useAiCenter } from './ai-center-context'
import { DEFAULT_PURPOSE } from '../domain/ai-center'

export type AiAvailability = 'checking' | 'available' | 'unavailable'

/**
 * PARA TODA A APLICAÇÃO: a IA atende este uso agora? Use para mostrar ou esconder um recurso de IA
 * (ex.: botão "Resumir com IA"). A resposta não revela provedor nem modelo — e a chamada de verdade é
 * sempre feita no servidor (Edge Function → supabase/functions/_shared/ai).
 *
 *   const ai = useAiAvailable('propostas.resumo')
 *   {ai === 'available' && <Button onClick={resumir}>Resumir com IA</Button>}
 */
export function useAiAvailable(purpose: string = DEFAULT_PURPOSE): AiAvailability {
  const { availability } = useAiCenter()
  const [state, setState] = useState<{ purpose: string; value: AiAvailability }>({
    purpose,
    value: 'checking',
  })

  useEffect(() => {
    let active = true
    void availability.isAvailable(purpose).then((result) => {
      if (active) setState({ purpose, value: result.ok && result.value ? 'available' : 'unavailable' })
    })
    return () => {
      active = false
    }
  }, [availability, purpose])

  return state.purpose === purpose ? state.value : 'checking'
}
