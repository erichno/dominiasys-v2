import type { AccessReportReader, VisitRecorder } from './ports'
import type { AccessReport } from '../domain/report'
import type { VisitEvent } from '../domain/visit'
import { appError, err, type Result } from '@/shared/kernel/result'

export interface SiteAnalyticsUseCases {
  /** Registra a visita. Nunca falha para quem chama: medir não pode atrapalhar a página. */
  track(event: VisitEvent): Promise<void>
  report(from: string, to: string): Promise<Result<AccessReport>>
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

export function createSiteAnalyticsUseCases(deps: {
  recorder: VisitRecorder
  reader: AccessReportReader
}): SiteAnalyticsUseCases {
  return {
    async track(event) {
      try {
        await deps.recorder.record(event)
      } catch {
        // sem rede ou sem a tabela: a visita simplesmente não é contada
      }
    },
    async report(from, to) {
      if (!DAY.test(from) || !DAY.test(to) || to < from)
        return err(appError('invalid-range', 'Escolha um período válido.'))
      return deps.reader.load(from, to)
    },
  }
}
