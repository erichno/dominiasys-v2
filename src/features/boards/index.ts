// API pública da feature de quadros. Outras features e o App só importam por aqui.
import './presentation/boards.css'

export { BoardsProvider } from './presentation/BoardsProvider'
export { GuestBoardPage, GuestBoardsPage } from './presentation/GuestBoardPages'
export { boardsManifest } from './manifest'
export type { BoardsServices } from './application/services'
