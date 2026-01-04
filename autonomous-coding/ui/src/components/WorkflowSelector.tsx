import { useState, useRef, useEffect } from 'react'
import { GitBranch, Check, ChevronDown, X } from 'lucide-react'
import { cn } from '../lib/utils'
import type { Workflow } from '../lib/api'

interface WorkflowSelectorProps {
  value: string | null | undefined
  workflows: Workflow[]
  onChange: (workflowId: string | null) => void
  variant?: 'dropdown' | 'chip'
  showLabel?: boolean
  placeholder?: string
  allowClear?: boolean
}

/**
 * Workflow selector with dropdown.
 * Displays available workflows and allows selection/clearing.
 */
export function WorkflowSelector({
  value,
  workflows,
  onChange,
  variant = 'dropdown',
  showLabel = true,
  placeholder = 'Select workflow',
  allowClear = true,
}: WorkflowSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selectedWorkflow = value ? workflows.find((w) => w.id === value) : null

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  // Escape to close
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isOpen && event.key === 'Escape') {
        setIsOpen(false)
        event.preventDefault()
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      return () => document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  const handleSelect = (workflowId: string | null) => {
    onChange(workflowId)
    setIsOpen(false)
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange(null)
  }

  if (variant === 'chip') {
    return (
      <div ref={containerRef} className="relative inline-block">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            'inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium',
            'transition-colors',
            selectedWorkflow ? 'bg-violet-500/20 text-violet-400' : 'bg-gray-500/20 text-gray-400',
            'hover:opacity-80',
            isOpen && 'ring-1 ring-violet-500'
          )}
        >
          <GitBranch className="w-3 h-3" />
          {showLabel && (selectedWorkflow ? selectedWorkflow.name : placeholder)}
        </button>

        {isOpen && (
          <div
            className={cn(
              'absolute z-50 mt-1 min-w-[180px] py-1',
              'bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-md shadow-lg',
              'animate-in fade-in-0 zoom-in-95 duration-100',
              'max-h-[240px] overflow-y-auto'
            )}
          >
            {allowClear && selectedWorkflow && (
              <button
                type="button"
                onClick={() => handleSelect(null)}
                className={cn(
                  'w-full flex items-center gap-2 px-3 py-1.5 text-sm',
                  'hover:bg-[hsl(var(--muted))] transition-colors text-[hsl(var(--muted-foreground))]'
                )}
              >
                <X className="w-4 h-4" />
                <span>Clear selection</span>
              </button>
            )}
            {workflows.length === 0 ? (
              <div className="px-3 py-2 text-sm text-[hsl(var(--muted-foreground))]">
                No workflows available
              </div>
            ) : (
              workflows.map((workflow) => {
                const isSelected = workflow.id === value

                return (
                  <button
                    key={workflow.id}
                    type="button"
                    onClick={() => handleSelect(workflow.id)}
                    className={cn(
                      'w-full flex items-center gap-2 px-3 py-1.5 text-sm',
                      'hover:bg-[hsl(var(--muted))] transition-colors',
                      isSelected && 'bg-[hsl(var(--muted)/0.5)]'
                    )}
                  >
                    <GitBranch className="w-4 h-4 text-[hsl(var(--primary))]" />
                    <span className="text-[hsl(var(--foreground))] flex-1 text-left">{workflow.name}</span>
                    {isSelected && <Check className="w-4 h-4 text-[hsl(var(--primary))]" />}
                  </button>
                )
              })
            )}
          </div>
        )}
      </div>
    )
  }

  // Default dropdown variant
  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-md text-sm',
          'bg-[hsl(var(--background-subtle))] border border-[hsl(var(--border))] hover:border-[hsl(var(--foreground)/0.2)]',
          'transition-colors min-w-[140px]',
          isOpen && 'border-[hsl(var(--primary)/0.5)] ring-1 ring-[hsl(var(--primary)/0.3)]'
        )}
      >
        <div className="flex items-center gap-2">
          <GitBranch className={cn('w-4 h-4', selectedWorkflow ? 'text-[hsl(var(--primary))]' : 'text-[hsl(var(--muted-foreground))]')} />
          {showLabel && (
            <span className={selectedWorkflow ? 'text-[hsl(var(--foreground))]' : 'text-[hsl(var(--muted-foreground))]'}>
              {selectedWorkflow ? selectedWorkflow.name : placeholder}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {allowClear && selectedWorkflow && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleClear(e as unknown as React.MouseEvent)
                }
              }}
              className="p-0.5 hover:bg-[hsl(var(--muted))] rounded transition-colors cursor-pointer"
            >
              <X className="w-3 h-3 text-[hsl(var(--muted-foreground))]" />
            </span>
          )}
          <ChevronDown className={cn('w-4 h-4 text-[hsl(var(--muted-foreground))] transition-transform', isOpen && 'rotate-180')} />
        </div>
      </button>

      {isOpen && (
        <div
          className={cn(
            'absolute z-50 mt-1 min-w-[200px] py-1',
            'bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-md shadow-lg',
            'animate-in fade-in-0 zoom-in-95 duration-100',
            'max-h-[240px] overflow-y-auto'
          )}
        >
          {workflows.length === 0 ? (
            <div className="px-3 py-2 text-sm text-[hsl(var(--muted-foreground))]">
              No workflows available
            </div>
          ) : (
            workflows.map((workflow) => {
              const isSelected = workflow.id === value

              return (
                <button
                  key={workflow.id}
                  type="button"
                  onClick={() => handleSelect(workflow.id)}
                  className={cn(
                    'w-full flex flex-col gap-0.5 px-3 py-2 text-left',
                    'hover:bg-[hsl(var(--muted))] transition-colors',
                    isSelected && 'bg-[hsl(var(--muted)/0.5)]'
                  )}
                >
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-[hsl(var(--primary))]" />
                    <span className="text-[hsl(var(--foreground))] flex-1 text-sm">{workflow.name}</span>
                    {isSelected && <Check className="w-4 h-4 text-[hsl(var(--primary))]" />}
                  </div>
                  {workflow.description && (
                    <span className="text-xs text-[hsl(var(--muted-foreground))] ml-6 line-clamp-1">
                      {workflow.description}
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Simple workflow badge for display in cards.
 */
export function WorkflowBadge({ workflow }: { workflow: Workflow | null | undefined }) {
  if (!workflow) return null

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs',
        'bg-violet-500/20 text-violet-400'
      )}
    >
      <GitBranch className="w-3 h-3" />
      {workflow.name}
    </span>
  )
}
