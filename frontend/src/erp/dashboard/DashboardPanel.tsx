import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

type DashboardPanelProps = {
  title: string
  description?: string
  action?: ReactNode
  isLoading?: boolean
  className?: string
  children: ReactNode
}

export function DashboardPanel({
  title,
  description,
  action,
  isLoading,
  className,
  children,
}: DashboardPanelProps) {
  return (
    <section
      className={cn(
        'flex flex-col rounded-[24px] border border-erp-line bg-erp-surface p-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-[-0.02em] text-erp-ink">{title}</h2>
          {description ? <p className="text-sm text-erp-muted">{description}</p> : null}
        </div>
        {action}
      </div>
      {isLoading ? (
        <div className="mt-6 space-y-3" aria-busy="true">
          <div className="h-24 animate-pulse rounded-lg bg-erp-subtle" />
          <div className="h-8 w-2/3 animate-pulse rounded-lg bg-erp-subtle" />
        </div>
      ) : (
        children
      )}
    </section>
  )
}