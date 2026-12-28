import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getStoredSession: vi.fn(),
  useAuth: vi.fn(),
  useCart: vi.fn(),
  useFavorites: vi.fn(),
  useNetworkStatus: vi.fn(),
  useKeyboardWedge: vi.fn(),
  usePosCheckoutSession: vi.fn(),
  startReview: vi.fn(),
  useNavigate: vi.fn(),
  useRouterState: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({
  getStoredSession: mocks.getStoredSession,
}))

vi.mock('@/hooks/useAuth', () => ({
  useAuth: mocks.useAuth,
}))

vi.mock('@/pos/hooks/useCart', () => ({
  useCart: mocks.useCart,
}))

vi.mock('@/pos/hooks/useFavorites', () => ({
  useFavorites: mocks.useFavorites,
}))

vi.mock('@/pos/hooks/useNetworkStatus', () => ({
  useNetworkStatus: mocks.useNetworkStatus,
}))

vi.mock('@/pos/hooks/useKeyboardWedge', () => ({
  useKeyboardWedge: mocks.useKeyboardWedge,
}))

vi.mock('@/pos/hooks/usePosCheckoutSession', () => ({
  usePosCheckoutSession: mocks.usePosCheckoutSession,
}))

vi.mock('@/pos/components/SearchBar', () => ({
  SearchBar: () => (
    <div>
      <label htmlFor="search-products">Search products</label>
      <input id="search-products" aria-label="Search products" />
    </div>
  ),
}))

vi.mock('@/pos/components/CatalogCategoryNav', () => ({
  CatalogCategoryNav: () => (
    <nav aria-label="Product categories">
      <button type="button">All items</button>
      <button type="button">Drinks</button>
    </nav>
  ),
}))

vi.mock('@/pos/components/CatalogGrid', () => ({
  CatalogGrid: () => <section aria-label="Catalog grid">Catalog grid</section>,
}))

vi.mock('@/pos/components/QuickKeysBar', () => ({
  QuickKeysBar: () => <section>Quick keys bar</section>,
}))

vi.mock('@/pos/components/CartPanel', () => ({
  CartPanel: () => <aside>Cart panel</aside>,
}))

vi.mock('@/pos/components/BarcodeScanner', () => ({
  BarcodeScanner: () => <section>Barcode scanner</section>,
}))

vi.mock('@/pos/layout/PosLayout', () => ({
  PosLayout: ({ children, bottomAction }: { children: React.ReactNode; bottomAction?: React.ReactNode }) => <div>{children}{bottomAction}</div>,
}))

vi.mock('@tanstack/react-router', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/react-router')>('@tanstack/react-router')

  return {
    ...actual,
    Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
    useNavigate: mocks.useNavigate,
    useRouterState: mocks.useRouterState,
  }
})

import { Route as posRoute } from '../pos'
import { PosRoute } from '../pos'
import { PosSaleRoute, Route as posSaleRoute } from '../pos.sale'
import { Route as posInventoryRoute } from '../pos.inventory'

describe('POS shell routes', () => {
  beforeEach(() => {
    mocks.getStoredSession.mockReturnValue({
      token: 'cashier-token',
      user: { name: 'Alex Cashier', email: 'alex@example.com', role: 'cashier' },
    })
    mocks.useAuth.mockReturnValue({
      user: { name: 'Alex Cashier', email: 'alex@example.com', role: 'cashier' },
    })
    mocks.useCart.mockReturnValue({
      items: [
        {
          variantId: 'variant-1',
          productName: 'Iced Latte',
          variantName: 'Iced Latte',
          sku: 'LATTE-001',
          price: 12000,
          quantity: 2,
          subtotal: 24000,
        },
      ],
      itemCount: 2,
      total: 24000,
      addItem: vi.fn(),
      removeItem: vi.fn(),
      updateQuantity: vi.fn(),
      clearCart: vi.fn(),
      isEmpty: false,
    })
    mocks.useFavorites.mockReturnValue({
      favorites: [
        {
          variantId: 'fav-1',
          productName: 'Iced Latte',
          variantName: 'Iced Latte',
          price: 12000,
          addCount: 4,
        },
      ],
      recordAdd: vi.fn(),
    })
    mocks.useNetworkStatus.mockReturnValue({ isOnline: true })
    mocks.useKeyboardWedge.mockReturnValue({
      isEnabled: true,
      lastScan: null,
      isScanning: false,
      toggle: vi.fn(),
    })
    mocks.usePosCheckoutSession.mockReturnValue({
      session: { stage: 'selling' },
      startReview: mocks.startReview,
      updateSession: vi.fn(),
      clearSession: vi.fn(),
    })
    mocks.useNavigate.mockReturnValue(vi.fn())
    mocks.useRouterState.mockReturnValue('/pos')
  })

  it('shows the cashier selling floor shell', () => {
    render(<PosSaleRoute />)

    expect(screen.getByRole('textbox', { name: 'Search products' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Product categories' })).toBeInTheDocument()
    expect(screen.getByText('Quick keys bar')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /view order/i })).toHaveClass('h-16')

    fireEvent.click(screen.getByRole('button', { name: /view order/i }))
    expect(mocks.startReview).toHaveBeenCalledTimes(1)
  })

  it('shows the task picker with a link to resume the current sale', () => {
    render(<PosRoute />)
    expect(screen.getByRole('link', { name: /resume sale/i })).toHaveAttribute('href', '/pos/sale')
    expect(screen.getByRole('link', { name: /adjust stock/i })).toHaveAttribute('href', '/pos/inventory')
  })

  it.each([posRoute, posSaleRoute, posInventoryRoute])('allows owners and cashiers on each POS route', (route) => {
    const beforeLoad = route.options.beforeLoad as (() => void) | undefined

    expect(beforeLoad).toBeTypeOf('function')

    mocks.getStoredSession.mockReturnValue(null)
    expect(() => beforeLoad?.()).toThrow()

    mocks.getStoredSession.mockReturnValue({
      token: 'owner-token',
      user: { id: 'owner-1', email: 'owner@example.com', role: 'owner', name: 'Owner' },
    })
    expect(() => beforeLoad?.()).not.toThrow()

    mocks.getStoredSession.mockReturnValue({
      token: 'cashier-token',
      user: { id: 'cashier-1', email: 'cashier@example.com', role: 'cashier', name: 'Cashier' },
    })
    expect(() => beforeLoad?.()).not.toThrow()
  })
})
