export interface DragPoint {
  point: { x: number; y: number }
  offset: { x: number; y: number }
  box?: LiftBox
  cancelled?: boolean
}

export interface LiftBox {
  left: number
  top: number
  width: number
  height: number
}

/** Above the rail (7), the top bar (8), notices (50) and the context menu (90). */
export const LIFT_Z = 1000

export function liftStyle(box: LiftBox | null): Record<string, string | number> | undefined {
  if (!box) return undefined
  return {
    position: 'fixed',
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    margin: '0',
    zIndex: LIFT_Z,
  }
}

/**
 * Column under the pointer, skipping the card being dragged.
 * `cardKey` / `columnKey` are the dataset names (`taskId` for `data-task-id`).
 */
export function dropTarget(
  x: number,
  y: number,
  selfId: string,
  cardKey: 'dealId' | 'taskId',
  columnKey: 'stage' | 'column',
): { column: string; beforeId: string | null } | null {
  const stack = document.elementsFromPoint(x, y)
  let column: string | null = null
  let beforeId: string | null = null
  const columnSelector = columnKey === 'stage' ? '[data-stage]' : '[data-column]'
  for (const node of stack) {
    if (!(node instanceof HTMLElement)) continue
    if (node.dataset.placeholder === '1') continue
    const cardId = node.dataset[cardKey]
    if (cardId === selfId) continue
    if (!beforeId && cardId) beforeId = cardId
    const host = node.closest(columnSelector)
    if (host instanceof HTMLElement) {
      column = host.dataset[columnKey] ?? null
      if (column) break
    }
  }
  if (!column) return null
  return { column, beforeId }
}
