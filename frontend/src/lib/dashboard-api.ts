import { getToken } from '@/lib/auth'

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export interface DashboardTrendDay {
  date: string
  total_satang: number
}

export interface DashboardTrend {
  start_date: string
  end_date: string
  days: DashboardTrendDay[]
}

export interface DashboardPaymentMethod {
  method: string
  total_satang: number
  transaction_count: number
  share_pct: number
}

export interface DashboardToday {
  total_satang: number
  transaction_count: number
  methods: DashboardPaymentMethod[]
}

export interface DashboardRecentTransaction {
  receipt_id: string
  order_id: string
  paid_at: string
  method: string
  total_satang: number
}

export interface DashboardStockItem {
  variant_id: string
  label: string
  sku: string
  stock_level: number
  status: 'out_of_stock' | 'low_stock' | 'ok'
}

export interface DashboardStockAttention {
  out_of_stock_count: number
  low_stock_count: number
  items: DashboardStockItem[]
}

export interface DashboardSummary {
  trend: DashboardTrend
  today: DashboardToday
  recent_transactions: DashboardRecentTransaction[]
  stock_attention: DashboardStockAttention
}

export interface ApiSuccess<T> {
  data: T
}

export class DashboardApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'DashboardApiError'
    this.status = status
  }
}

async function requestJSON<T>(path: string): Promise<ApiSuccess<T>> {
  const token = getToken()
  const response = await fetch(`${apiBaseUrl}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

  if (!response.ok) {
    throw new DashboardApiError(response.statusText || 'Request failed', response.status)
  }

  return response.json() as Promise<ApiSuccess<T>>
}

export const dashboardApi = {
  getSummary(): Promise<ApiSuccess<DashboardSummary>> {
    return requestJSON<DashboardSummary>('/api/dashboard/summary')
  },
}