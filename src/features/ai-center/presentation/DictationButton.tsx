import { useState } from 'react'
import { useAiTranscription } from './use-ai-transcription'
import { useVoiceRecorder } from './use-voice-recorder'
import { DEFAULT_PURPOSE } from '../domain/ai-center'
import { Button } from '@/shared/ui'

interface DictationButtonProps {
  /** Uso registrado da funcionalidade (entra no consumo com este nome). */
  purpose?: string
  /** Recebe o texto transcrito. */
  onText: (text: string) => void
  label?: string
  disabled?: boolean
}

/**
 * PARA TODA A APLICAÇÃO: botão de ditado. Clica para gravar, clica de novo para parar; o texto chega
 * em `onText`. Mostre-o só quando a IA estiver configurada (useAiAvailable).
 *
 *   <DictationButton purpose="reunioes.ata" onText={(t) => setNotas((n) => `${n} ${t}`)} />
 */
export function DictationButton({
  purpose = DEFAULT_PURPOSE,
  onText,
  label = 'Ditar',
  disabled,
}: DictationButtonProps) {
  const recorder = useVoiceRecorder()
  const transcribe = useAiTranscription(purpose)
  const [working, setWorking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function toggle() {
    setProblem(null)
    if (recorder.state !== 'recording') return recorder.start()
    const audio = await recorder.stop()
    if (!audio) return setProblem('Nada foi gravado. Tente de novo.')
    setWorking(true)
    const result = await transcribe(audio)
    setWorking(false)
    if (result.ok) onText(result.value.text)
    else setProblem(result.error.message)
  }

  if (recorder.state === 'unsupported') {
    return <span className="ds-muted">Este navegador não grava áudio.</span>
  }

  return (
    <span className="ai-dictation">
      <Button
        type="button"
        variant={recorder.state === 'recording' ? 'danger' : 'secondary'}
        size="sm"
        loading={working}
        disabled={disabled || working}
        aria-pressed={recorder.state === 'recording'}
        onClick={() => void toggle()}
      >
        {recorder.state === 'recording' ? 'Parar e transcrever' : working ? 'Transcrevendo…' : label}
      </Button>
      {recorder.state === 'denied' && (
        <span className="ai-test__fail" role="alert">
          Sem acesso ao microfone. Libere a permissão no navegador.
        </span>
      )}
      {problem && (
        <span className="ai-test__fail" role="alert">
          {problem}
        </span>
      )}
    </span>
  )
}
