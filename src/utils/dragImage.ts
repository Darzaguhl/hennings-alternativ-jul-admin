import type { DragEvent } from 'react'

// Replaces the browser's faded copy of the row with a small label of who is being carried.
export function setDragLabel(e: DragEvent, text: string) {
  const label = document.createElement('div')
  label.textContent = text
  label.className =
    'absolute -top-[1000px] left-0 whitespace-nowrap rounded-full bg-green-900 px-4 py-2 text-sm font-semibold text-cream-50 shadow-md'
  document.body.appendChild(label)
  e.dataTransfer.setDragImage(label, 14, 18)
  // The browser has taken its picture by the next tick.
  setTimeout(() => label.remove(), 0)
}
