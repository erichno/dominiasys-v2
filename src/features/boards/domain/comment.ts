export interface CardComment {
  readonly id: string
  readonly cardId: string
  readonly authorId: string | null
  readonly content: string
  readonly createdAt: string
}
