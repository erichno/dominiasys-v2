/** Onde cada provedor gera a chave de API (ajuda na tela; provedor sem entrada não mostra link). */
export const PROVIDER_KEY_PAGES: Readonly<Record<string, string>> = {
  anthropic: 'https://console.anthropic.com/settings/keys',
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey',
  groq: 'https://console.groq.com/keys',
  nvidia: 'https://build.nvidia.com/',
}
