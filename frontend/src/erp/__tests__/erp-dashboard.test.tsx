import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ErpDashboardPage } from '../dashboard/ErpDashboardPage'

const getSummary = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/react-router')>('@tanstack/react-router')
  return {
    ...actual,
    Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
      <a href={to} className={className}>{children}</a>
    ),
  }
})

vi.mock('@/lib/dashboard-api', () => ({
  dashboardApi: {
    getSummary: getSummary,
  },
}))

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ErpDashboardPage />
    </QueryClientProvider>,
  )
}

describe('ErpDashboardPage', () => {
  beforeEach(() => {
    getSummary.mockReset()
  })

  it('renders dashboard panels from summary data', async () => {
    getSummary.mockResolvedValue({
      data: {
        trend: {
          start_date: '2026-12-22',
          end_date: '2026-12-28',
          days: [{ date: '2026-12-28', total_satang: 1248000 }],
        },
        today: {
          total_satang: 1248000,
          transaction_count: 48,
          methods: [
            { method: 'promptpay', total_satang: 720000, transaction_count: 28, share_pct: 58 },
            { method: 'cash', total_satang: 528000, transaction_count: 20, share_pct: 42 },
          ],
        },
        recent_transactions: [
          {
            receipt_id: '#1048',
            order_id: 'order-1',
            paid_at: '2026-12-28T14:42:00Z',
            method: 'promptpay',
            total_satang: 32000,
          },
        ],
        stock_attention: {
          out_of_stock_count: 1,
          low_stock_count: 2,
          items: [
            { variant_id: 'v1', label: 'Tea tin', sku: 'TEA-1', stock_level: 0, status: 'out_of_stock' },
          ],
        },
      },
    })

    renderDashboard()

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(await screen.findByText('48 paid transactions')).toBeInTheDocument()
    expect(screen.getByText('#1048')).toBeInTheDocument()
    expect(screen.getByText('Tea tin')).toBeInTheDocument()
  })

  it('shows empty-state copy when there are no sales', async () => {
    getSummary.mockResolvedValue({
      data: {
        trend: {
          start_date: '2026-12-22',
          end_date: '2026-12-28',
          days: [
            { date: '2026-12-22', total_satang: 0 },
            { date: '2026-12-23', total_satang: 0 },
            { date: '2026-12-24', total_satang: 0 },
            { date: '2026-12-25', total_satang: 0 },
            { date: '2026-12-26', total_satang: 0 },
            { date: '2026-12-27', total_satang: 0 },
            { date: '2026-12-28', total_satang: 0 },
          ],
        },
        today: { total_satang: 0, transaction_count: 0, methods: [] },
        recent_transactions: [],
        stock_attention: { out_of_stock_count: 0, low_stock_count: 0, items: [] },
      },
    })

    renderDashboard()

    expect(await screen.findByText('No paid sales in the last seven days.')).toBeInTheDocument()
    expect(screen.getByText('No paid transactions yet today.')).toBeInTheDocument()
    expect(screen.getByText('No variants need stock attention right now.')).toBeInTheDocument()
  })

  it('retries after a load failure', async () => {
    getSummary.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({
      data: {
        trend: {
          start_date: '2026-12-22',
          end_date: '2026-12-28',
          days: [
            { date: '2026-12-22', total_satang: 0 },
            { date: '2026-12-23', total_satang: 0 },
            { date: '2026-12-24', total_satang: 0 },
            { date: '2026-12-25', total_satang: 0 },
            { date: '2026-12-26', total_satang: 0 },
            { date: '2026-12-27', total_satang: 0 },
            { date: '2026-12-28', total_satang: 0 },
          ],
        },
        today: { total_satang: 0, transaction_count: 0, methods: [] },
        recent_transactions: [],
        stock_attention: { out_of_stock_count: 0, low_stock_count: 0, items: [] },
      },
    })

    renderDashboard()

    expect(await screen.findByText('Could not load dashboard metrics')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('No paid transactions yet today.')).toBeInTheDocument()
    expect(getSummary).toHaveBeenCalledTimes(2)
  })
})