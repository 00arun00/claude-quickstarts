import { cn } from '../lib/utils'

type TaskStatus = 'backlog' | 'planned' | 'in_progress' | 'ready_for_review' | 'done' | 'failed'

interface StatusBadgeProps {
  status: TaskStatus | string
  className?: string
}

const STATUS_CONFIG: Record<string, { label: string; className?: string }> = {
  backlog: { label: 'Backlog' },
  planned: { label: 'Planned' },
  in_progress: { label: 'In Progress' },
  ready_for_review: { label: 'Review' },
  done: { label: 'Done', className: 'status-badge-done' },
  failed: { label: 'Failed', className: 'status-badge-failed' },
}

/**
 * Read-only status badge for displaying task workflow status.
 * Displays in the modal header next to the phase badge.
 */
export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] || { label: status }

  return (
    <span className={cn('status-badge', config.className, className)}>
      {config.label}
    </span>
  )
}
