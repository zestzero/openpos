import type { DashboardStockAttention } from '@/lib/dashboard-api'
import { formatNumber, useI18n } from '@/lib/i18n'

import { DashboardPanel } from './DashboardPanel'

type StockAttentionPanelProps = {
  stock: DashboardStockAttention | undefined
  isLoading: boolean
}

export function StockAttentionPanel({ stock, isLoading }: StockAttentionPanelProps) {
  const { t, locale } = useI18n()
  const outCount = stock?.out_of_stock_count ?? 0
  const lowCount = stock?.low_stock_count ?? 0
  const items = stock?.items ?? []

  return (
    <DashboardPanel
      className="xl:flex-1"
      title={t('erp.dashboardStockToReview')}
      description={t('erp.dashboardStockSummary', {
        out: formatNumber(outCount, locale),
        low: formatNumber(lowCount, locale),
      })}
      isLoading={isLoading}
    >
      <ul className="mt-2 divide-y divide-erp-divider">
        {items.length === 0 ? (
          <li className="py-6 text-sm text-erp-muted">{t('erp.dashboardStockHealthy')}</li>
        ) : (
          items.map((item) => (
            <li key={item.variant_id} className="flex items-start justify-between gap-3 py-4">
              <div>
                <p className="font-medium text-erp-ink">{item.label}</p>
                <p className="text-sm text-erp-muted">{item.sku}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold text-erp-ink">{formatNumber(item.stock_level, locale)}</p>
                <p className="text-xs text-erp-muted">
                  {item.status === 'out_of_stock' ? t('erp.zeroStock') : t('erp.lowStock')}
                </p>
              </div>
            </li>
          ))
        )}
      </ul>
    </DashboardPanel>
  )
}