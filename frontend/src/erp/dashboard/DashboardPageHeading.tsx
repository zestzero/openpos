import { Link } from '@tanstack/react-router'
import { Warehouse } from 'lucide-react'

import { useI18n } from '@/lib/i18n'

export function DashboardPageHeading() {
  const { t, locale } = useI18n()
  const todayLabel = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1.5">
        <h1 className="text-4xl font-bold tracking-[-0.04em] text-erp-ink">{t('erp.dashboardTitle')}</h1>
        <p className="text-base text-erp-muted">{todayLabel}</p>
      </div>
      <Link
        to="/erp/inventory"
        className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-erp-ink px-5 text-base font-semibold text-erp-surface transition-colors hover:bg-erp-ink/90"
      >
        <Warehouse className="size-5" aria-hidden="true" />
        {t('erp.dashboardReviewInventory')}
      </Link>
    </div>
  )
}