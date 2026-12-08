import { MAX_IMPORT_TEXT } from '../domain/import-cards'
import type { AiAvailability } from '@/features/ai-center'
import { Alert, Button, TextAreaField } from '@/shared/ui'

/** 1º passo do "Importar lista": colar o texto e escolher separar com ou sem IA. */
export function ImportTextStep({
  text,
  onTextChange,
  ai,
  busy,
  error,
  onSplitWithAi,
  onSplitLocal,
  onClose,
}: {
  text: string
  onTextChange: (text: string) => void
  ai: AiAvailability
  busy: 'ai' | 'local' | 'create' | null
  error: string | null
  onSplitWithAi: () => void
  onSplitLocal: () => void
  onClose: () => void
}) {
  const tooShort = text.trim().length < 3
  return (
    <>
      <p className="bd-muted">
        Cole a lista de pendências (uma por linha, anotações de reunião, mensagens…). Cada pendência vira um
        card com título breve e a ação na descrição; se o texto citar alguém do quadro (“Mariana: …”,
        “@Erich”), já vai como responsável. <strong>Você revisa tudo antes de criar.</strong>
      </p>
      <TextAreaField
        label="Lista de pendências"
        rows={9}
        value={text}
        onChange={(event) => onTextChange(event.target.value.slice(0, MAX_IMPORT_TEXT))}
        hint={`${text.length.toLocaleString('pt-BR')} / ${MAX_IMPORT_TEXT.toLocaleString('pt-BR')} caracteres`}
      />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="ds-actions ds-actions--end">
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="secondary" onClick={onSplitLocal} disabled={tooShort || busy !== null}>
          Separar sem IA
        </Button>
        <Button
          onClick={onSplitWithAi}
          loading={busy === 'ai'}
          disabled={tooShort || busy !== null || ai !== 'available'}
          title={
            ai === 'unavailable'
              ? 'A IA não está configurada para este uso. Use “Separar sem IA” ou peça ao administrador para escolher um modelo na Central de IA.'
              : undefined
          }
        >
          {busy === 'ai' ? 'Separando com IA…' : 'Separar com IA'}
        </Button>
      </div>
      {ai === 'unavailable' && (
        <p className="bd-muted">
          A IA ainda não está ativada para importar listas. “Separar sem IA” separa por linha e reconhece
          “Nome:”, “@nome”, prazos como 25/11 e “urgente”.
        </p>
      )}
    </>
  )
}
