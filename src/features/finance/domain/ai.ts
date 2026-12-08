// Sugestões da IA na conciliação e o quanto delas é aceito (tipos do domínio; a chamada é da porta).
export type AiSuggestion = {
  action: 'criar' | 'ignorar'
  categoryId: string | null
  title: string
  confidence: number
  reason: string
}

/** Quanto das sugestões foi aceito como veio, nos últimos 30 dias. */
export type FeedbackStats = Record<'regra' | 'ia', { total: number; accepted: number }>
