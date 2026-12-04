import type {
  AiConsumptionRepository,
  AiPricesRepository,
  AiPromptsRepository,
  AiTranscriptionGateway,
  Transcript,
} from './ports'
import { DEFAULT_PURPOSE } from '../domain/ai-center'
import {
  parseBudget,
  type BudgetDraft,
  type UsageCall,
  type UsageCallFilter,
  type UsageReport,
} from '../domain/consumption'
import { parsePrice, type PriceDraft, type PriceKey } from '../domain/pricing'
import { parsePromptText, type PromptHistoryEntry } from '../domain/prompts'
import { appError, err, type Result } from '@/shared/kernel/result'

export interface AiPromptUseCases {
  save(purpose: string, rawText: string): Promise<Result<void>>
  reset(purpose: string): Promise<Result<void>>
  history(purpose: string): Promise<Result<PromptHistoryEntry[]>>
}

export function createAiPromptUseCases(deps: { prompts: AiPromptsRepository }): AiPromptUseCases {
  const { prompts } = deps
  return {
    async save(purpose, rawText) {
      const text = parsePromptText(rawText)
      return text.ok ? prompts.save(purpose, text.value) : text
    },
    reset: (purpose) => prompts.reset(purpose),
    history: (purpose) => prompts.history(purpose),
  }
}

export interface AiPriceUseCases {
  save(draft: PriceDraft): Promise<Result<void>>
  remove(key: PriceKey): Promise<Result<void>>
}

export function createAiPriceUseCases(deps: { prices: AiPricesRepository }): AiPriceUseCases {
  const { prices } = deps
  return {
    async save(draft) {
      const price = parsePrice(draft)
      return price.ok ? prices.save(price.value) : price
    },
    remove: (key) => prices.remove(key),
  }
}

/** Quantas chamadas o extrato mostra por vez. */
export const CALLS_PAGE = 100

export interface AiConsumptionUseCases {
  report(): Promise<Result<UsageReport>>
  calls(filter?: UsageCallFilter): Promise<Result<UsageCall[]>>
  saveBudget(draft: BudgetDraft): Promise<Result<void>>
}

export function createAiConsumptionUseCases(deps: {
  consumption: AiConsumptionRepository
}): AiConsumptionUseCases {
  const { consumption } = deps
  return {
    report: () => consumption.report(),
    calls: (filter = {}) => consumption.calls(filter, CALLS_PAGE),
    async saveBudget(draft) {
      const budget = parseBudget(draft)
      return budget.ok ? consumption.saveBudget(budget.value) : budget
    },
  }
}

/** Mesmo limite do servidor (Whisper e afins aceitam até 25 MB). */
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024

export interface AiTranscriptionUseCases {
  /** Fala → texto. `purpose` é o uso registrado da funcionalidade (padrão: o do sistema). */
  transcribe(audio: Blob, purpose?: string, language?: string): Promise<Result<Transcript>>
}

export function createAiTranscriptionUseCases(deps: {
  transcription: AiTranscriptionGateway
}): AiTranscriptionUseCases {
  return {
    async transcribe(audio, purpose = DEFAULT_PURPOSE, language = 'pt') {
      if (audio.size === 0) return err(appError('audio-empty', 'Nada foi gravado. Tente de novo.'))
      if (audio.size > MAX_AUDIO_BYTES) {
        return err(appError('audio-too-large', 'O áudio passa de 25 MB. Grave um trecho menor.'))
      }
      return deps.transcription.transcribe(purpose, audio, language)
    },
  }
}
