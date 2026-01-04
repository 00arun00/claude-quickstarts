import { useState, useRef, useEffect } from 'react'
import { AlertCircle, ArrowUp, Minus, ArrowDown, Check, ChevronDown } from 'lucide-react'
import { cn } from '../lib/utils'
import type { TaskPriority } from '../lib/api'

interface PrioritySelectorProps {
  value: TaskPriority
  onChange: (priority: TaskPriority) => void
  variant?: 'chip' | 'dropdown' | 'inline' | 'badge'
  showLabel?: boolean
}

interface PriorityOption {
  value: TaskPriority
  label: string
  shortcut: string
  color: string
  bgColor: string
  borderColor: string
  icon: React.ComponentType<{ className?: string }>
}

const PRIORITY_OPTIONS: PriorityOption[] = [
  {
    value: 'urgent',
    label: 'Urgent',
    shortcut: '1',
    color: 'text-red-400',
    bgColor: 'bg-red-500/20',
    borderColor: 'border-red-500/30',
    icon: AlertCircle,
  },
  {
    value: 'high',
    label: 'High',
    shortcut: '2',
    color: 'text-orange-400',
    bgColor: 'bg-orange-500/20',
    borderColor: 'border-orange-500/30',
    icon: ArrowUp,
  },
  {
    value: 'normal',
    label: 'Normal',
    shortcut: '3',
    color: 'text-gray-400',
    bgColor: 'bg-gray-500/20',
    borderColor: 'border-gray-500/30',
    icon: Minus,
  },
  {
    value: 'low',
    label: 'Low',
    shortcut: '4',
    color: 'text-gray-500',
    bgColor: 'bg-gray-600/20',
    borderColor: 'border-gray-600/30',
    icon: ArrowDown,
  },
]

/**
 * Priority selector with dropdown, keyboard shortcuts, and color indicators.
 */
export function PrioritySelector({
  value,
  onChange,
  variant = 'dropdown',
  showLabel = true,
}: PrioritySelectorProps) {
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const selectedOption = PRIORITY_OPTIONS.find((opt) => opt.value === value) || PRIORITY_OPTIONS[2]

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

  // Keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!isOpen) return

      // Number keys for quick selection
      const key = event.key
      if (['1', '2', '3', '4'].includes(key)) {
        const option = PRIORITY_OPTIONS.find((opt) => opt.shortcut === key)
        if (option) {
          onChange(option.value)
          setIsOpen(false)
          event.preventDefault()
        }
      }

      // Escape to close
      if (key === 'Escape') {
        setIsOpen(false)
        event.preventDefault()
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      return () => document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onChange])

  const handleSelect = (priority: TaskPriority) => {
    onChange(priority)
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
          <DropdownMenu
            options={PRIORITY_OPTIONS}
            selectedValue={value}
            onSelect={handleSelect}
          />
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
            'editable-badge editable-badge-priority',
            isOpen && 'active'
          )}
        >
          <Icon className="w-3 h-3" />
          {showLabel && selectedOption.label}
        </button>

        {isOpen && (
          <DropdownMenu
            options={PRIORITY_OPTIONS}
            selectedValue={value}
            onSelect={handleSelect}
          />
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
        <DropdownMenu
          options={PRIORITY_OPTIONS}
          selectedValue={value}
          onSelect={handleSelect}
        />
      )}
    </div>
  )
}

interface DropdownMenuProps {
  options: PriorityOption[]
  selectedValue: TaskPriority
  onSelect: (value: TaskPriority) => void
}

function DropdownMenu({ options, selectedValue, onSelect }: DropdownMenuProps) {
  return (
    <div
      className={cn(
        'absolute z-50 mt-1 min-w-[160px] py-1',
        'bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-md shadow-lg',
        'animate-in fade-in-0 zoom-in-95 duration-100'
      )}
    >
      {options.map((option) => {
        const Icon = option.icon
        const isSelected = option.value === selectedValue

        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onSelect(option.value)}
            className={cn(
              'w-full flex items-center gap-2 px-3 py-1.5 text-sm',
              'hover:bg-[hsl(var(--muted))] transition-colors',
              isSelected && 'bg-[hsl(var(--muted)/0.5)]'
            )}
          >
            <Icon className={cn('w-4 h-4', option.color)} />
            <span className="text-[hsl(var(--foreground))] flex-1 text-left">{option.label}</span>
            <span className="text-[hsl(var(--muted-foreground))] text-xs">{option.shortcut}</span>
            {isSelected && <Check className="w-4 h-4 text-[hsl(var(--primary))]" />}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Get the display configuration for a priority value.
 */
export function getPriorityConfig(priority: TaskPriority): PriorityOption {
  return PRIORITY_OPTIONS.find((opt) => opt.value === priority) || PRIORITY_OPTIONS[2]
}
