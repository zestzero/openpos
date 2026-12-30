// @elyx design/screens/erp-dashboard.elyx#dashboard
import { AlertTriangle, RefreshCcw } from 'lucide-react'

import { Button } from '@/components/ui/button'

import { useI18n } from '@/lib/i18n'

import { DashboardPageHeading } from './DashboardPageHeading'
import { RecentTransactionsPanel } from './RecentTransactionsPanel'
import { SalesTodayPanel } from './SalesTodayPanel'
import { SalesTrendPanel } from './SalesTrendPanel'
import { StockAttentionPanel } from './StockAttentionPanel'
import { useDashboardSummary } from './useDashboardSummary'

export function ErpDashboardPage() {
  const { t } = useI18n()
  const summaryQuery = useDashboardSummary()
  const data = summaryQuery.data?.data
  const isLoading = summaryQuery.isPending
  const error = summaryQuery.error

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      <DashboardPageHeading />

      {error ? (
        <div className="flex flex-col gap-3 rounded-[24px] border border-destructive/30 bg-destructive/5 p-5 text-sm">
          <p className="flex items-center gap-2 font-semibold text-destructive">
            <AlertTriangle className="size-5" />
            {t('erp.dashboardLoadError')}
          </p>
          <p className="text-erp-muted">{t('erp.dashboardLoadErrorHint')}</p>
          <Button variant="outline" className="w-fit gap-2" onClick={() => void summaryQuery.refetch()}>
            <RefreshCcw className="size-4" />
            {t('erp.dashboardRetry')}
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-6 xl:flex-row">
        <SalesTrendPanel trend={data?.trend} isLoading={isLoading} />
        <SalesTodayPanel today={data?.today} isLoading={isLoading} />
      </div>

      <div className="flex flex-col gap-6 xl:flex-row">
        <RecentTransactionsPanel transactions={data?.recent_transactions} isLoading={isLoading} />
        <StockAttentionPanel stock={data?.stock_attention} isLoading={isLoading} />
      </div>
    </div>
  )
}