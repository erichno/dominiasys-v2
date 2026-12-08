// Fontes que a Domínia ainda não tem: recebimentos de clientes vindos de outro módulo (no projeto de referência,
// a central de Pagamentos) e catálogo de produtos com preço. Com `available = false` as telas escondem a
// importação de recebimentos e o "trazer do catálogo" das Metas; o resto de Finanças funciona igual. Quando o
// módulo existir, basta um adaptador real ligado em src/app.
import type { ProductCatalog, ReceiptsSource } from '../application/ports'

export const noReceipts: ReceiptsSource = {
  available: false,
  pending: async () => [],
  waitingBarter: async () => [],
  monthReceived: async () => ({ total_cents: 0, count: 0, in_review: 0 }),
}

export const noProductCatalog: ProductCatalog = {
  available: false,
  activeProducts: async () => [],
}
