import { useState, useEffect, useRef } from 'react'
import { X, Plus, Loader2 } from 'lucide-react'
import { cn } from '../lib/utils'
import { DescriptionEditorV2 } from './DescriptionEditorV2'
import { PrioritySelector } from './PrioritySelector'
import { CategorySelector } from './CategorySelector'
import { WorkflowSelector } from './WorkflowSelector'
import type { TaskPriority, TaskCategory, Workflow } from '../lib/api'

interface TaskCreateModalProps {
  isOpen: boolean
  onClose: () => void
  workflows: Workflow[]
  onSubmit: (task: {
    title: string
    description: string
    priority: TaskPriority
    category: TaskCategory
    workflowId: string | null
  }) => Promise<void>
}

/**
 * Full-featured task creation modal.
 * Features:
 * - Title input (autofocused)
 * - Description with Edit/Preview toggle (markdown support)
 * - Priority and Category selectors
 * - Submit/Cancel with loading state
 * - Escape to close, backdrop click to close
 */
export function TaskCreateModal({ isOpen, onClose, workflows, onSubmit }: TaskCreateModalProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<TaskPriority>('normal')
  const [category, setCategory] = useState<TaskCategory>('functional')
  const [workflowId, setWorkflowId] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const titleInputRef = useRef<HTMLInputElement>(null)
  const modalRef = useRef<HTMLDivElement>(null)

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen) {
      setTitle('')
      setDescription('')
      setPriority('normal')
      setCategory('functional')
      setWorkflowId(null)
      setError(null)
      // Focus title input after a short delay for animation
      setTimeout(() => titleInputRef.current?.focus(), 100)
    }
  }, [isOpen])

  // Escape key to close and focus trap
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
        return
      }

      // Focus trap - keep Tab within modal
      if (e.key === 'Tab' && modalRef.current) {
        const focusableElements = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]

        if (e.shiftKey) {
          // Shift+Tab: if on first element, go to last
          if (document.activeElement === firstElement) {
            e.preventDefault()
            lastElement?.focus()
          }
        } else {
          // Tab: if on last element, go to first
          if (document.activeElement === lastElement) {
            e.preventDefault()
            firstElement?.focus()
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError('Title is required')
      titleInputRef.current?.focus()
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        priority,
        category,
        workflowId,
      })
      onClose()
    } catch (e) {
      console.error('Failed to create task:', e)
      setError(e instanceof Error ? e.message : 'Failed to create task')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Cmd/Ctrl + Enter to submit
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      handleSubmit()
    }
  }

  if (!isOpen) return null

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        className="modal-content animate-fade-in-up max-w-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[hsl(var(--border))]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[hsl(var(--primary-subtle))] flex items-center justify-center">
              <Plus className="w-4 h-4 text-[hsl(var(--primary))]" />
            </div>
            <h2 className="text-lg font-display">Create Task</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-[hsl(var(--muted))] rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-5">
          {/* Title */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Title <span className="text-[hsl(var(--destructive))]">*</span>
            </label>
            <input
              ref={titleInputRef}
              type="text"
              placeholder="What needs to be done?"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (error) setError(null)
              }}
              className={cn(
                "input-field w-full px-4 py-3 text-base",
                error && "border-[hsl(var(--destructive))] focus:ring-[hsl(var(--destructive))]"
              )}
            />
            {error && (
              <p className="text-sm text-[hsl(var(--destructive))] mt-1.5">{error}</p>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium mb-2">
              Description
            </label>
            <DescriptionEditorV2
              value={description}
              onChange={setDescription}
              placeholder="Add details, acceptance criteria, or notes... (supports markdown)"
            />
          </div>

          {/* Properties */}
          <div className="flex items-center gap-4 flex-wrap">
            <div>
              <label className="block text-xs text-[hsl(var(--muted-foreground))] mb-1.5">
                Priority
              </label>
              <PrioritySelector
                value={priority}
                onChange={setPriority}
              />
            </div>
            <div>
              <label className="block text-xs text-[hsl(var(--muted-foreground))] mb-1.5">
                Category
              </label>
              <CategorySelector
                value={category}
                onChange={setCategory}
              />
            </div>
            <div>
              <label className="block text-xs text-[hsl(var(--muted-foreground))] mb-1.5">
                Workflow
              </label>
              <WorkflowSelector
                value={workflowId}
                workflows={workflows}
                onChange={setWorkflowId}
                placeholder="Select workflow"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--background-subtle))]">
          <span className="text-xs text-[hsl(var(--muted-foreground))]">
            <kbd className="px-1.5 py-0.5 rounded bg-[hsl(var(--muted))] font-mono text-[10px]">⌘</kbd>
            <span className="mx-1">+</span>
            <kbd className="px-1.5 py-0.5 rounded bg-[hsl(var(--muted))] font-mono text-[10px]">Enter</kbd>
            <span className="ml-1">to submit</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              disabled={isSubmitting}
              className="btn-secondary px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              onClick={handleSubmit}
              disabled={isSubmitting || !title.trim()}
              className={cn(
                "btn-primary px-5 py-2 text-sm flex items-center gap-2",
                (isSubmitting || !title.trim()) && "opacity-50 cursor-not-allowed"
              )}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Create Task
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
