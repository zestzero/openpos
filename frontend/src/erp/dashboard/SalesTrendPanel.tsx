import { formatTHB } from '@/lib/formatCurrency'
import type { DashboardTrend } from '@/lib/dashboard-api'
import { useI18n, type Locale } from '@/lib/i18n'

import { DashboardPanel } from './DashboardPanel'

type SalesTrendPanelProps = {
  trend: DashboardTrend | undefined
  isLoading: boolean
}

function formatShortDate(isoDate: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(`${isoDate}T12:00:00Z`))
}

function formatRangeLabel(start: string, end: string, locale: Locale) {
  return `${formatShortDate(start, locale)} – ${formatShortDate(end, locale)}`
}

function formatAxisValue(satang: number) {
  const thb = satang / 100
  if (thb >= 1000) {
    return `${Math.round(thb / 1000)}k`
  }
  return String(Math.round(thb))
}

export function SalesTrendPanel({ trend, isLoading }: SalesTrendPanelProps) {
  const { t, locale } = useI18n()
  const days = trend?.days ?? []
  const maxTotal = Math.max(...days.map((day) => day.total_satang), 1)
  const axisMax = maxTotal
  const axisMid = Math.round(axisMax / 2)
  const axisLow = Math.round(axisMax / 4)

  return (
    <DashboardPanel
      className="min-h-[354px] xl:flex-[1.86]"
      title={t('erp.dashboardSalesOverTime')}
      description={t('erp.dashboardDailySalesThb')}
      isLoading={isLoading}
      action={trend ? (
        <span className="inline-flex h-[34px] items-center rounded-full bg-erp-subtle px-3 text-sm text-erp-muted">
          {formatRangeLabel(trend.start_date, trend.end_date, locale)}
        </span>
      ) : null}
    >
      <div className="relative mt-6 grid grid-cols-[48px_1fr] gap-4">
        <div className="flex h-[172px] flex-col justify-between pt-2 text-right text-sm text-erp-muted">
          <span>{formatAxisValue(axisMax)}</span>
          <span>{formatAxisValue(axisMid)}</span>
          <span>{formatAxisValue(axisLow)}</span>
          <span>0</span>
        </div>
        <div className="relative h-[181px]">
          <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-erp-divider" />
          <div className="pointer-events-none absolute inset-x-0 top-[50px] border-t border-erp-divider" />
          <div className="pointer-events-none absolute inset-x-0 top-[100px] border-t border-erp-divider" />
          <div className="pointer-events-none absolute inset-x-0 top-[150px] border-t border-erp-line" />
          <TrendBars days={days} maxTotal={maxTotal} locale={locale} emptyLabel={t('erp.dashboardNoSalesTrend')} />
        </div>
      </div>
    </DashboardPanel>
  )
}

function TrendBars({
  days,
  maxTotal,
  locale,
  emptyLabel,
}: {
  days: DashboardTrend['days']
  maxTotal: number
  locale: Locale
  emptyLabel: string
}) {
  const hasSales = days.some((day) => day.total_satang > 0)
  if (!hasSales) {
    return <p className="absolute inset-0 flex items-center justify-center text-sm text-erp-muted">{emptyLabel}</p>
  }

  return (
    <div className="absolute inset-x-0 bottom-[31px] top-0 flex items-end justify-between gap-1">
      {days.map((day) => {
        const heightPct = maxTotal > 0 ? (day.total_satang / maxTotal) * 100 : 0
        const isToday = day.date === days.at(-1)?.date
        return (
          <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
            <div
              className={isToday ? 'w-full max-w-[52px] rounded-t-md bg-erp-ink' : 'w-full max-w-[52px] rounded-t-md bg-erp-lime'}
              style={{ height: `${Math.max(heightPct, day.total_satang > 0 ? 8 : 2)}%` }}
              title={`${formatShortDate(day.date, locale)}: ${formatTHB(day.total_satang)}`}
            />
            <span className="text-xs text-erp-muted">{formatShortDate(day.date, locale)}</span>
          </div>
        )
      })}
    </div>
  )
}