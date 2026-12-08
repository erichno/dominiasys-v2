import type { AttachmentUseCases } from './attachment-use-cases'
import type { BoardSharingUseCases } from './board-sharing-use-cases'
import type { BoardUseCases } from './board-use-cases'
import type { CardImportUseCases } from './card-import-use-cases'
import type { CardUseCases } from './card-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface BoardsServices {
  readonly boards: BoardUseCases
  readonly cards: CardUseCases
  readonly attachments: AttachmentUseCases
  readonly cardImport: CardImportUseCases
  readonly sharing: BoardSharingUseCases
}
