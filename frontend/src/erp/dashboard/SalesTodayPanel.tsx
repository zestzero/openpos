import { formatTHB } from '@/lib/formatCurrency'
import type { DashboardToday } from '@/lib/dashboard-api'
import { formatNumber, useI18n } from '@/lib/i18n'

import { DashboardPanel } from './DashboardPanel'

type SalesTodayPanelProps = {
  today: DashboardToday | undefined
  isLoading: boolean
}

function methodLabel(method: string, t: ReturnType<typeof useI18n>['t']) {
  const normalized = method.toLowerCase()
  if (normalized === 'cash') return t('erp.dashboardPaymentCash')
  if (normalized === 'promptpay' || normalized === 'prompt_pay') return t('erp.dashboardPaymentPromptpay')
  return t('erp.dashboardPaymentOther')
}

function methodSwatch(method: string) {
  const normalized = method.toLowerCase()
  if (normalized === 'cash') return 'bg-erp-ink'
  return 'bg-erp-lime'
}

export function SalesTodayPanel({ today, isLoading }: SalesTodayPanelProps) {
  const { t, locale } = useI18n()
  const methods = today?.methods ?? []

  return (
    <DashboardPanel className="min-h-[354px] xl:flex-1" title={t('erp.dashboardSalesToday')} isLoading={isLoading}>
      <p className="mt-4 text-[44px] font-bold leading-none tracking-[-0.04em] text-erp-ink">
        {formatTHB(today?.total_satang ?? 0)}
      </p>
      <p className="mt-2 text-base text-erp-muted">
        {today && today.transaction_count > 0
          ? t('erp.dashboardPaidTransactions', { count: formatNumber(today.transaction_count, locale) })
          : t('erp.dashboardNoSalesToday')}
      </p>

      <p className="mt-8 text-lg font-semibold text-erp-ink">{t('erp.dashboardPaymentMix')}</p>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-erp-subtle">
        {today && today.total_satang > 0
          ? methods.map((entry) => (
            <div
              key={entry.method}
              className={`h-full ${methodSwatch(entry.method)}`}
              style={{ width: `${entry.share_pct}%` }}
            />
          ))
          : null}
      </div>

      <ul className="mt-4 divide-y divide-erp-divider">
        {methods.length === 0 ? (
          <li className="py-3 text-sm text-erp-muted">{t('erp.dashboardNoPaymentMix')}</li>
        ) : (
          methods.map((entry) => (
            <li key={entry.method} className="flex items-center justify-between gap-3 py-3 first:pt-0">
              <div className="flex items-center gap-2 text-base text-erp-ink">
                <span className={`size-3 rounded-full ${methodSwatch(entry.method)}`} />
                {methodLabel(entry.method, t)}
              </div>
              <div className="text-right text-sm">
                <p className="font-medium text-erp-ink">{entry.share_pct}%</p>
                <p className="text-erp-muted">{formatTHB(entry.total_satang)}</p>
              </div>
            </li>
          ))
        )}
      </ul>

    </DashboardPanel>
  )
}