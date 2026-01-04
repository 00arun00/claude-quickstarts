import { useState, useRef, useEffect } from 'react'
import { Code, Palette, Server, Check, ChevronDown } from 'lucide-react'
import { cn } from '../lib/utils'
import type { TaskCategory } from '../lib/api'

interface CategorySelectorProps {
  value: TaskCategory
  onChange: (category: TaskCategory) => void
  variant?: 'dropdown' | 'badge' | 'chip'
  showLabel?: boolean
}

interface CategoryOption {
  value: TaskCategory
  label: string
  color: string
  bgColor: string
  borderColor: string
  icon: React.ComponentType<{ className?: string }>
}

const CATEGORY_OPTIONS: CategoryOption[] = [
  {
    value: 'functional',
    label: 'Functional',
    color: 'text-blue-400',
    bgColor: 'bg-blue-500/20',
    borderColor: 'border-blue-500/30',
    icon: Code,
  },
  {
    value: 'style',
    label: 'Style',
    color: 'text-pink-400',
    bgColor: 'bg-pink-500/20',
    borderColor: 'border-pink-500/30',
    icon: Palette,
  },
  {
    value: 'infra',
    label: 'Infra',
    color: 'text-emerald-400',
    bgColor: 'bg-emerald-500/20',
    borderColor: 'border-emerald-500/30',
    icon: Server,
  },
]

/**
 * Category selector with dropdown and color-coded indicators.
 */
export function CategorySelector({
  value,
  onChange,
  variant = 'dropdown',
  showLabel = true,
}: CategorySelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selectedOption = CATEGORY_OPTIONS.find((opt) => opt.value === value) || CATEGORY_OPTIONS[0]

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

  const handleSelect = (category: TaskCategory) => {
    onChange(category)
    setIsOpen(false)
  }

  const Icon = selectedOption.icon

  if (variant === 'chip') {
    return (
      <div ref={containerRef} className="relative inline-block">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            'inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium',
            'transition-colors',
            selectedOption.bgColor,
            selectedOption.color,
            'hover:opacity-80',
            isOpen && 'ring-1 ring-violet-500'
          )}
        >
          <Icon className="w-3 h-3" />
          {showLabel && selectedOption.label}
        </button>

        {isOpen && (
          <div
            className={cn(
              'absolute z-50 mt-1 min-w-[140px] py-1',
              'bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-md shadow-lg',
              'animate-in fade-in-0 zoom-in-95 duration-100'
            )}
          >
            {CATEGORY_OPTIONS.map((option) => {
              const OptionIcon = option.icon
              const isSelected = option.value === value

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleSelect(option.value)}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-1.5 text-sm',
                    'hover:bg-[hsl(var(--muted))] transition-colors',
                    isSelected && 'bg-[hsl(var(--muted)/0.5)]'
                  )}
                >
                  <OptionIcon className={cn('w-4 h-4', option.color)} />
                  <span className="text-[hsl(var(--foreground))] flex-1 text-left">{option.label}</span>
                  {isSelected && <Check className="w-4 h-4 text-[hsl(var(--primary))]" />}
                </button>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  if (variant === 'badge') {
    return (
      <div ref={containerRef} className="relative inline-block">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            'editable-badge editable-badge-category',
            isOpen && 'active'
          )}
        >
          <Icon className="w-3 h-3" />
          {showLabel && selectedOption.label}
        </button>

        {isOpen && (
          <div
            className={cn(
              'absolute z-50 mt-1 min-w-[140px] py-1',
              'bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-md shadow-lg',
              'animate-in fade-in-0 zoom-in-95 duration-100'
            )}
          >
            {CATEGORY_OPTIONS.map((option) => {
              const OptionIcon = option.icon
              const isSelected = option.value === value

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => handleSelect(option.value)}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-1.5 text-sm',
                    'hover:bg-[hsl(var(--muted))] transition-colors',
                    isSelected && 'bg-[hsl(var(--muted)/0.5)]'
                  )}
                >
                  <OptionIcon className={cn('w-4 h-4', option.color)} />
                  <span className="text-[hsl(var(--foreground))] flex-1 text-left">{option.label}</span>
                  {isSelected && <Check className="w-4 h-4 text-[hsl(var(--primary))]" />}
                </button>
              )
            })}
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
          'transition-colors min-w-[120px]',
          isOpen && 'border-[hsl(var(--primary)/0.5)] ring-1 ring-[hsl(var(--primary)/0.3)]'
        )}
      >
        <div className="flex items-center gap-2">
          <Icon className={cn('w-4 h-4', selectedOption.color)} />
          {showLabel && <span className="text-[hsl(var(--foreground))]">{selectedOption.label}</span>}
        </div>
        <ChevronDown className={cn('w-4 h-4 text-[hsl(var(--muted-foreground))] transition-transform', isOpen && 'rotate-180')} />
      </button>

      {isOpen && (
        <div
          className={cn(
            'absolute z-50 mt-1 min-w-[140px] py-1',
            'bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-md shadow-lg',
            'animate-in fade-in-0 zoom-in-95 duration-100'
          )}
        >
          {CATEGORY_OPTIONS.map((option) => {
            const OptionIcon = option.icon
            const isSelected = option.value === value

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleSelect(option.value)}
                className={cn(
                  'w-full flex items-center gap-2 px-3 py-1.5 text-sm',
                  'hover:bg-[hsl(var(--muted))] transition-colors',
                  isSelected && 'bg-[hsl(var(--muted)/0.5)]'
                )}
              >
                <OptionIcon className={cn('w-4 h-4', option.color)} />
                <span className="text-[hsl(var(--foreground))] flex-1 text-left">{option.label}</span>
                {isSelected && <Check className="w-4 h-4 text-[hsl(var(--primary))]" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/**
 * Get the display configuration for a category value.
 */
export function getCategoryConfig(category: TaskCategory): CategoryOption {
  return CATEGORY_OPTIONS.find((opt) => opt.value === category) || CATEGORY_OPTIONS[0]
}

/**
 * Simple category badge for display in cards.
 */
export function CategoryBadge({ category }: { category: TaskCategory }) {
  const config = getCategoryConfig(category)
  const Icon = config.icon

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs',
        config.bgColor,
        config.color
      )}
    >
      <Icon className="w-3 h-3" />
      {config.label}
    </span>
  )
}
