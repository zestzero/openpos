import { useQuery } from '@tanstack/react-query'

import { dashboardApi } from '@/lib/dashboard-api'

export const dashboardSummaryQueryKey = ['erp', 'dashboard', 'summary'] as const

export function useDashboardSummary() {
  return useQuery({
    queryKey: dashboardSummaryQueryKey,
    queryFn: () => dashboardApi.getSummary(),
  })
}