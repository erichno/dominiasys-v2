/**
 * FRONTEIRA DO DESIGN SYSTEM.
 *
 * Toda tela da aplicação importa componentes visuais SOMENTE daqui (`@/shared/ui`). A componentização
 * da marca vive no repositório do design system da Domínia; esta aplicação só consome.
 *
 * Hoje este módulo reexporta primitivas PROVISÓRIAS (./provisional), com os tokens da marca, para a
 * base rodar. Quando o pacote do design system existir, a troca é de uma linha — e só aqui:
 *
 *   export * from '@dominia/design-system'
 *
 * e então apagar a pasta ./provisional. `npm run check:architecture` impede importar ./provisional
 * de qualquer outro lugar, então nada mais precisa mudar.
 */
export * from './provisional'
