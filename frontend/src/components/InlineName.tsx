import { useEffect, useRef, useState } from 'react'

/**
 * A project name that turns into a text field for renaming.
 * Double-click starts editing (unless `editOnDoubleClick` is false); bump `editTick` to start it
 * from elsewhere (e.g. a "Rename" menu item). Enter or blur saves, Escape cancels.
 */
export function InlineName({
  value,
  onRename,
  className = '',
  editOnDoubleClick = true,
  editTick = 0,
}: {
  value: string
  onRename: (name: string) => void
  className?: string
  editOnDoubleClick?: boolean
  editTick?: number
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const cancelled = useRef(false)

  const start = () => {
    cancelled.current = false
    setDraft(value)
    setEditing(true)
  }

  useEffect(() => {
    if (editTick > 0) start()
    // Only a new tick should start editing.
  }, [editTick])

  if (!editing) {
    return (
      <span
        className={`truncate ${className}`}
        title={editOnDoubleClick ? `${value} · double-click to rename` : value}
        onDoubleClick={editOnDoubleClick ? start : undefined}
      >
        {value}
      </span>
    )
  }

  const commit = () => {
    setEditing(false)
    if (!cancelled.current && draft.trim() && draft.trim() !== value) onRename(draft)
  }

  return (
    <input
      autoFocus
      aria-label="Project name"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      // Keep clicks and keys inside the field (the tab / card around it is clickable).
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          cancelled.current = true
          e.currentTarget.blur()
        }
      }}
      className={`min-w-0 w-full rounded-[5px] bg-ui-surface-raised px-1 -mx-1 outline outline-1 outline-ui-border ${className}`}
    />
  )
}
