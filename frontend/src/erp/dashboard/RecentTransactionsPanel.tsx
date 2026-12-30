import { Link } from '@tanstack/react-router'

import { formatTHB } from '@/lib/formatCurrency'
import type { DashboardRecentTransaction } from '@/lib/dashboard-api'
import { useI18n, type Locale } from '@/lib/i18n'

import { DashboardPanel } from './DashboardPanel'

type RecentTransactionsPanelProps = {
  transactions: DashboardRecentTransaction[] | undefined
  isLoading: boolean
}

function formatPaidTime(iso: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

function paymentLabel(method: string, t: ReturnType<typeof useI18n>['t']) {
  const normalized = method.toLowerCase()
  if (normalized === 'cash') return t('erp.dashboardPaymentCash')
  if (normalized === 'promptpay' || normalized === 'prompt_pay') return t('erp.dashboardPaymentPromptpay')
  return t('erp.dashboardPaymentOther')
}

export function RecentTransactionsPanel({ transactions, isLoading }: RecentTransactionsPanelProps) {
  const { t, locale } = useI18n()
  const rows = transactions ?? []

  return (
    <DashboardPanel
      className="xl:flex-[1.86]"
      title={t('erp.dashboardRecentTransactions')}
      description={t('erp.dashboardRecentTransactionsHint')}
      isLoading={isLoading}
      action={(
        <Link
          to="/erp/reports"
          className="inline-flex h-10 items-center rounded-full border border-erp-line bg-erp-surface px-4 text-sm font-medium text-erp-ink transition-colors hover:bg-erp-subtle"
        >
          {t('erp.dashboardViewSales')}
        </Link>
      )}
    >
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[480px] border-collapse text-left text-sm">
          <thead>
            <tr className="text-erp-muted">
              <th className="pb-2 font-medium">{t('erp.dashboardColReceipt')}</th>
              <th className="pb-2 font-medium">{t('erp.dashboardColTime')}</th>
              <th className="pb-2 font-medium">{t('erp.dashboardColPayment')}</th>
              <th className="pb-2 text-right font-medium">{t('erp.dashboardColTotal')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-erp-muted">
                  {t('erp.dashboardNoTransactionsToday')}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.order_id} className="border-t border-erp-divider text-erp-ink">
                  <td className="py-3 font-medium">{row.receipt_id}</td>
                  <td className="py-3">{formatPaidTime(row.paid_at, locale)}</td>
                  <td className="py-3">{paymentLabel(row.method, t)}</td>
                  <td className="py-3 text-right font-medium">{formatTHB(row.total_satang)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </DashboardPanel>
  )
}