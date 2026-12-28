import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  useCart: vi.fn(),
  useNetworkStatus: vi.fn(),
  queueOrder: vi.fn(),
  createOrder: vi.fn(),
  completePayment: vi.fn(),
  printReceipt: vi.fn(),
  readTransferSlip: vi.fn(),
}))

vi.mock('@/pos/hooks/useCart', () => ({ useCart: mocks.useCart }))
vi.mock('@/pos/hooks/useNetworkStatus', () => ({ useNetworkStatus: mocks.useNetworkStatus }))
vi.mock('@/pos/hooks/useOfflineOrders', () => ({ useOfflineOrders: () => ({ queueOrder: mocks.queueOrder }) }))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1', name: 'Cashier' } }) }))
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, api: { ...actual.api, createOrder: mocks.createOrder, completePayment: mocks.completePayment } }
})
vi.mock('@/lib/receipt', () => ({ printReceipt: mocks.printReceipt }))
vi.mock('@/lib/promptpay', () => ({ buildPromptPayQrDataUrl: vi.fn().mockResolvedValue('data:image/png;base64,qr') }))
vi.mock('@/lib/db', () => ({
  db: { transferSlipDrafts: {
    get: vi.fn().mockResolvedValue(undefined),
    put: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
  } },
}))
vi.mock('@/pos/lib/transferSlip', () => ({
  readTransferSlip: mocks.readTransferSlip,
  transferSlipImage: () => 'data:image/png;base64,c2xpcA==',
}))
vi.mock('@/pos/layout/PosLayout', () => ({
  PosLayout: ({ children, bottomAction }: { children: React.ReactNode; bottomAction?: React.ReactNode }) => <div>{children}{bottomAction}</div>,
}))

import { __resetCheckoutSessionForTests } from '@/pos/hooks/usePosCheckoutSession'
import { CartPanel } from '../CartPanel'

const receipt = {
  store_name: 'OpenPOS', paid_at: '2026-07-10T10:00:00Z', order_id: 'server-order-1',
  items: [{ name: 'Americano', quantity: 1, unit_price: 12000, subtotal: 12000 }],
  discount_amount: 3000, total_amount: 9000, payment_method: 'cash' as const, tendered_amount: 10000, change_due: 1000,
}

function setReviewSession() {
  localStorage.setItem('openpos_pos_checkout', JSON.stringify({
    version: 2, orderId: 'client-order-1', stage: 'reviewing', discountAmount: 0,
    paymentMethod: 'cash', tenderedAmount: 12000, receipt: null, savedOffline: false, updatedAt: 0,
  }))
  __resetCheckoutSessionForTests()
}

describe('guided checkout', () => {
  const clearCart = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    setReviewSession()
    mocks.useNetworkStatus.mockReturnValue({ isOnline: true })
    mocks.useCart.mockReturnValue({
      items: [{ variantId: 'variant-1', productName: 'Americano', variantName: 'Default', sku: 'AM-001', price: 12000, quantity: 1, subtotal: 12000 }],
      itemCount: 1, total: 12000, updateQuantity: vi.fn(), removeItem: vi.fn(), clearCart, isEmpty: false,
    })
    mocks.createOrder.mockResolvedValue({ data: { id: 'server-order-1' } })
    mocks.completePayment.mockResolvedValue({ data: receipt })
    mocks.printReceipt.mockResolvedValue(undefined)
  })

  afterEach(() => vi.unstubAllEnvs())

  it('applies a THB discount and moves through payment to the completion screen', async () => {
    render(<CartPanel />)

    fireEvent.click(screen.getByText('Add discount'))
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Discount' }), { target: { value: '30' } })
    expect(screen.getByText('฿90.00')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Take cash' }))
    expect(screen.getByRole('heading', { name: 'Take cash' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '฿100.00' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm payment' }))

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Sale complete' })).toBeInTheDocument())
    expect(mocks.createOrder).toHaveBeenCalledTimes(1)
    expect(mocks.completePayment).toHaveBeenCalledWith('server-order-1', { method: 'cash', tendered_amount: 10000 })
    expect(clearCart).toHaveBeenCalledTimes(1)
    expect(screen.getByText('฿10.00')).toBeInTheDocument()
    expect(mocks.printReceipt).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Print receipt' }))
    expect(mocks.printReceipt).toHaveBeenCalledWith(receipt)
  })

  it('keeps the pending order and tender after a reload when payment fails', async () => {
    mocks.completePayment.mockRejectedValueOnce(new Error('connection lost'))
    const first = render(<CartPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Take cash' }))
    const tender = screen.getByRole('textbox', { name: 'Amount received' })
    fireEvent.change(tender, { target: { value: '119.50' } })
    expect(screen.getByRole('button', { name: 'Confirm payment' })).toBeDisabled()
    fireEvent.change(tender, { target: { value: '120.25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm payment' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The sale was not saved')
    expect(clearCart).not.toHaveBeenCalled()
    first.unmount()
    __resetCheckoutSessionForTests()

    render(<CartPanel />)
    expect(screen.getByRole('textbox', { name: 'Amount received' })).toHaveValue('120.25')
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm payment' }))
    await screen.findByRole('heading', { name: 'Sale complete' })
    expect(mocks.createOrder).toHaveBeenCalledTimes(1)
    expect(mocks.completePayment).toHaveBeenLastCalledWith('server-order-1', { method: 'cash', tendered_amount: 12025 })
  })

  async function enterSlipReview(container: HTMLElement) {
    fireEvent.click(screen.getByRole('button', { name: 'QR payment' }))
    await screen.findByRole('img')
    fireEvent.click(screen.getByRole('button', { name: 'Attach transfer slip' }))
    expect(screen.getByRole('button', { name: 'Confirm transfer received' })).toBeDisabled()
    return container.querySelector<HTMLInputElement>('input[type=file]:not([capture])')!
  }

  it('requires a slip and manual confirmation for PromptPay', async () => {
    vi.stubEnv('VITE_PROMPTPAY_MERCHANT_ID', '0812345678')
    mocks.completePayment.mockResolvedValue({ data: { ...receipt, payment_method: 'promptpay', total_amount: 12000, has_transfer_slip: true } })
    mocks.readTransferSlip
      .mockRejectedValueOnce(new Error('invalid photo'))
      .mockResolvedValueOnce({ photo: 'c2xpcA==', content_type: 'image/png' })
    const { container } = render(<CartPanel />)
    const input = await enterSlipReview(container)

    fireEvent.change(input, { target: { files: [new File(['bad'], 'bad.png', { type: 'image/png' })] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose a readable')
    expect(mocks.createOrder).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { files: [new File(['slip'], 'slip.png', { type: 'image/png' })] } })
    await screen.findByText('slip.png')
    expect(mocks.createOrder).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm transfer received' }))
    await screen.findByRole('heading', { name: 'Transfer confirmed' })
    expect(screen.getByRole('button', { name: 'View transfer slip' })).toBeInTheDocument()
    expect(mocks.completePayment).toHaveBeenCalledWith('server-order-1', { method: 'promptpay', tendered_amount: 12000, transfer_slip: 'c2xpcA==' })
  })

  it('queues the transfer and slip together offline', async () => {
    vi.stubEnv('VITE_PROMPTPAY_MERCHANT_ID', '0812345678')
    mocks.useNetworkStatus.mockReturnValue({ isOnline: false })
    mocks.queueOrder.mockResolvedValue(undefined)
    mocks.readTransferSlip.mockResolvedValue({ photo: 'c2xpcA==', content_type: 'image/png' })
    const { container } = render(<CartPanel />)

    fireEvent.change(await enterSlipReview(container), { target: { files: [new File(['slip'], 'slip.png', { type: 'image/png' })] } })
    await screen.findByText('slip.png')
    fireEvent.click(screen.getByRole('button', { name: 'Confirm transfer received' }))
    await screen.findByRole('heading', { name: 'Transfer confirmed' })
    expect(mocks.queueOrder).toHaveBeenCalledWith(expect.objectContaining({
      paymentMethod: 'promptpay',
      transferSlip: { photo: 'c2xpcA==', content_type: 'image/png' },
    }))
    expect(mocks.createOrder).not.toHaveBeenCalled()
  })

  it('allows switching to cash when PromptPay is unconfigured', () => {
    vi.stubEnv('VITE_PROMPTPAY_MERCHANT_ID', '')
    render(<CartPanel />)

    fireEvent.click(screen.getByRole('button', { name: 'QR payment' }))
    expect(screen.getByRole('status')).toHaveTextContent('PromptPay is unavailable')
    expect(screen.getByRole('button', { name: 'Attach transfer slip' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(screen.getByRole('button', { name: 'Take cash' }))
    expect(screen.getByRole('heading', { name: 'Take cash' })).toBeInTheDocument()
  })

  it('keeps the cart when an offline sale cannot be written to IndexedDB', async () => {
    mocks.useNetworkStatus.mockReturnValue({ isOnline: false })
    mocks.queueOrder.mockRejectedValue(new Error('storage full'))
    render(<CartPanel />)

    fireEvent.click(screen.getByRole('button', { name: 'Take cash' }))
    fireEvent.click(screen.getByRole('button', { name: 'Exact' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save sale on this phone' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The sale was not saved')
    expect(clearCart).not.toHaveBeenCalled()
  })
})
