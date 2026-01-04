import { useState, useEffect, useRef, useCallback } from 'react'
import { cn } from '../lib/utils'
import { MarkdownPreview } from './MarkdownPreview'

interface DescriptionEditorV2Props {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  /** Start in edit mode immediately (useful for create flows) */
  startInEditMode?: boolean
}

/**
 * Description editor with double-click to edit behavior.
 *
 * Features:
 * - Double-click preview to enter edit mode
 * - Cmd/Ctrl+S to save, Escape to cancel
 * - Save/Cancel buttons
 * - Markdown preview rendering
 * - State revert on cancel
 */
export function DescriptionEditorV2({
  value,
  onChange,
  placeholder = 'Add a description... (supports markdown)',
  className,
  startInEditMode = false,
}: DescriptionEditorV2Props) {
  const [isEditing, setIsEditing] = useState(startInEditMode)
  const [draftValue, setDraftValue] = useState(value)
  const [originalValue, setOriginalValue] = useState(value)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Sync draft with external value when not editing
  useEffect(() => {
    if (!isEditing) {
      setDraftValue(value)
    }
  }, [value, isEditing])

  // Focus textarea when entering edit mode
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus()
      // Move cursor to end
      const len = textareaRef.current.value.length
      textareaRef.current.setSelectionRange(len, len)
    }
  }, [isEditing])

  const handleEnterEditMode = useCallback(() => {
    setOriginalValue(value)
    setDraftValue(value)
    setIsEditing(true)
  }, [value])

  const handleSave = useCallback(() => {
    onChange(draftValue)
    setIsEditing(false)
  }, [draftValue, onChange])

  const handleCancel = useCallback(() => {
    setDraftValue(originalValue)
    setIsEditing(false)
  }, [originalValue])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    // Cmd/Ctrl + S to save
    if ((e.metaKey || e.ctrlKey) && e.key === 's') {
      e.preventDefault()
      handleSave()
    }
    // Escape to cancel
    if (e.key === 'Escape') {
      e.preventDefault()
      handleCancel()
    }
  }, [handleSave, handleCancel])

  if (isEditing) {
    return (
      <div className={cn('description-edit', className)}>
        <textarea
          ref={textareaRef}
          value={draftValue}
          onChange={(e) => setDraftValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="description-textarea"
        />
        <div className="edit-actions">
          <div className="edit-hint">
            <kbd>⌘S</kbd> save · <kbd>Esc</kbd> cancel · Supports markdown
          </div>
          <div className="edit-buttons">
            <button
              type="button"
              onClick={handleCancel}
              className="btn-sm btn-cancel"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="btn-sm btn-save"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn('description-preview', className)}
      onDoubleClick={handleEnterEditMode}
    >
      {value ? (
        <MarkdownPreview content={value} />
      ) : (
        <span className="text-[hsl(var(--muted-foreground))] opacity-60">
          {placeholder}
        </span>
      )}
      <div className="edit-hint-hover">Double-click to edit</div>
    </div>
  )
}
