export interface ChecklistItem {
  readonly id: string
  readonly cardId: string
  readonly title: string
  readonly done: boolean
  readonly position: number
}

export interface ChecklistProgress {
  readonly done: number
  readonly total: number
  /** 0–100. */
  readonly percent: number
}

export function checklistProgress(items: readonly ChecklistItem[]): ChecklistProgress {
  const done = items.filter((item) => item.done).length
  return {
    done,
    total: items.length,
    percent: items.length === 0 ? 0 : Math.round((done / items.length) * 100),
  }
}
