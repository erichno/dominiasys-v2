// API pública da Central de IA. Outras features e o App só importam por aqui.
//
// Para usar IA numa funcionalidade:
//   1. registre o uso numa migration: select public.register_ai_purpose('<feature>.<uso>', 'Rótulo', 'Dica');
//   2. no servidor (Edge Function), peça a resposta pelo uso: createAi(admin).complete({ purpose, actorId }, …)
//      — supabase/functions/_shared/ai/index.ts;
//   3. na tela, mostre o recurso só quando houver modelo: useAiAvailable('<feature>.<uso>').
//
// Para transcrever fala: <DictationButton purpose="<feature>.<uso>" onText={…} /> ou
// useAiTranscription('<feature>.<uso>')(audioBlob). O prompt de cada uso é editável na Central.
//
// Para a IA olhar imagens: prepareImageForAi(file) no navegador reduz e codifica; a sua Edge Function
// repassa em `images` de ai.complete (leia o corpo com readJsonBody(req, IMAGE_BODY_BYTES)). O modelo
// do uso precisa ler imagens: confira com "Testar imagem" na Central.
import './presentation/ai-center.css'

export { AiCenterProvider } from './presentation/AiCenterProvider'
export { useAiAvailable, type AiAvailability } from './presentation/use-ai-available'
export { useAiTranscription } from './presentation/use-ai-transcription'
export { DictationButton } from './presentation/DictationButton'
export { prepareImageForAi } from './presentation/prepare-image-for-ai'
export { checkImageCount, checkImageFile, MAX_AI_IMAGES, type AiImage } from './domain/images'
export type { Transcript } from './application/ports'
export { aiCenterManifest } from './manifest'
export type { AiCenterServices } from './application/services'
