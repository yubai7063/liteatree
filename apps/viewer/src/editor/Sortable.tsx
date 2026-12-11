import type { ReactNode } from 'react'
import {
  closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

// Drag to reorder (console.html: 「拖动调整顺序」). Mouse drags after a few pixels; touch needs a short press,
// so scrolling the panel on a phone still works.

export function SortableList<T>({ items, idOf, onReorder, layout, children }: {
  items: T[]; idOf: (item: T) => string; onReorder: (next: T[]) => void; layout: 'grid' | 'list'; children: ReactNode
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    // Space picks up and drops; Enter is left to the item itself (opening a photo).
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )
  const ids = items.map(idOf)
  const end = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    onReorder(arrayMove(items, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}
      accessibility={{ screenReaderInstructions: { draggable: '按空格键拿起，用方向键移动，再按空格键放下。' } }}>
      <SortableContext items={ids} strategy={layout === 'grid' ? rectSortingStrategy : verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  )
}

/** Props for the element that moves; `handle` goes on whatever starts the drag. */
export function useSortableItem(id: string) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  return {
    ref: setNodeRef,
    style: { transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 2 : undefined },
    dragging: isDragging,
    handle: { ...attributes, ...listeners },
  }
}
