import type { AccessReport } from '../domain/report'
import type { VisitEvent } from '../domain/visit'
import type { Result } from '@/shared/kernel/result'

/** Porta de saída: grava uma visita ao site público. */
export interface VisitRecorder {
  record(event: VisitEvent): Promise<void>
}

/** Porta de saída: o relatório de acessos já agregado (só quem tem permissão em "acessos" consegue ler). */
export interface AccessReportReader {
  load(from: string, to: string): Promise<Result<AccessReport>>
}
