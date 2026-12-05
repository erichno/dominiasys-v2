// API pública do assistente de modelos (importar PDF → modelo com variáveis). Outras features e o App só
// importam por aqui.
//
// Para usar numa tela de modelos:
//   <ImportFromDocument kind="contrato" catalog={VARIABLES} params={PARAMS} hasContent={body !== ''}
//                       onApply={(s) => setBody(s.body)} />
// O uso de IA (`contratos.modelo` / `propostas.modelo`) precisa de um modelo escolhido na Central de IA.
import './presentation/template-assistant.css'

export { ImportFromDocument } from './presentation/ImportFromDocument'
export { TemplateAssistantProvider } from './presentation/TemplateAssistantProvider'
export type { TemplateAssistantServices } from './application/services'
export type { DocumentKind, TemplateSuggestion } from './domain/template-assistant'
