// API pública da Central de IA. Outras features e o App só importam por aqui.
//
// Para usar IA numa funcionalidade:
//   1. registre o uso numa migration: select public.register_ai_purpose('<feature>.<uso>', 'Rótulo', 'Dica');
//   2. no servidor (Edge Function), peça a resposta pelo uso: createAi(admin).complete({ purpose, actorId }, …)
//      — supabase/functions/_shared/ai/index.ts;
//   3. na tela, mostre o recurso só quando houver modelo: useAiAvailable('<feature>.<uso>').
import './presentation/ai-center.css'

export { AiCenterProvider } from './presentation/AiCenterProvider'
export { useAiAvailable, type AiAvailability } from './presentation/use-ai-available'
export { aiCenterManifest } from './manifest'
export type { AiCenterServices } from './application/services'
