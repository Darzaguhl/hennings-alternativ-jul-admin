import type { DragEvent, ReactNode } from 'react'
import { Card } from './ui'

// What a card shows while people are dragged over the board:
//   ready   - can take them            over    - they are above it now
//   blocked - above it, but no room    off     - not one this planner may use
export type DropState = 'idle' | 'ready' | 'over' | 'blocked' | 'off'

const LOOK: Record<DropState, string> = {
  idle: '',
  ready: 'outline-2 outline-offset-2 outline-dashed outline-green-700/30',
  over: 'ring-2 ring-green-700 !shadow-md motion-safe:-translate-y-0.5',
  blocked: 'ring-2 ring-red-600',
  off: 'opacity-40',
}

export interface DropHandlers {
  onDragEnter?: (e: DragEvent) => void
  onDragOver?: (e: DragEvent) => void
  onDragLeave?: (e: DragEvent) => void
  onDrop?: (e: DragEvent) => void
}

// The handlers sit on a wrapper that never moves, so lifting the card can't move it out from under the pointer.
export default function DropZone({
  state,
  handlers,
  className = '',
  children,
}: {
  state: DropState
  handlers: DropHandlers
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`min-w-0 ${className}`} data-drop={state} {...handlers}>
      <Card className={`!p-3 transition duration-150 ${LOOK[state]}`}>{children}</Card>
    </div>
  )
}

// The place held open in a card for the people on their way there.
export function DropSlot({ tone = 'go', children, note }: { tone?: 'go' | 'stop'; children: ReactNode; note?: string }) {
  return (
    <div
      role="status"
      className={`mt-2 rounded-lg border-2 border-dashed px-3 py-2 text-sm font-medium ${
        tone === 'stop' ? 'border-red-600/50 bg-red-600/5 text-red-600' : 'border-green-700/40 bg-green-700/5 text-green-900'
      }`}
    >
      {children}
      {note && <span className="mt-0.5 block text-xs font-semibold text-gold-600">{note}</span>}
    </div>
  )
}
