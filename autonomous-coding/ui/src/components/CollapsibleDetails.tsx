import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../lib/utils'

interface CollapsibleDetailsProps {
  createdAt?: string | null
  completedAt?: string | null
  source?: string
  defaultExpanded?: boolean
}

/**
 * Collapsible details section for read-only task metadata.
 * Shows Created, Completed, and Source in a 3-column grid.
 */
export function CollapsibleDetails({
  createdAt,
  completedAt,
  source,
  defaultExpanded = false,
}: CollapsibleDetailsProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  }

  return (
    <div className={cn('details-section', isExpanded && 'expanded')}>
      <div
        className="details-header"
        onClick={() => setIsExpanded(!isExpanded)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setIsExpanded(!isExpanded)
          }
        }}
      >
        <span>Details</span>
        <ChevronDown className="details-chevron w-4 h-4" />
      </div>
      {isExpanded && (
        <div className="details-content">
          <div className="details-grid">
            <div className="detail-item">
              <span className="detail-key">Created</span>
              <span className="detail-val mono">{formatDate(createdAt)}</span>
            </div>
            <div className="detail-item">
              <span className="detail-key">Completed</span>
              <span className="detail-val mono">{formatDate(completedAt)}</span>
            </div>
            <div className="detail-item">
              <span className="detail-key">Source</span>
              <span className="detail-val capitalize">{source || '—'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
