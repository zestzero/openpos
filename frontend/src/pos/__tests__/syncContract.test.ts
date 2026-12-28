import {
  buildSyncOrdersRequest,
  collectFailedClientUUIDs,
  deriveSyncSnapshot,
  getNextRetryDelayMs,
} from '../hooks/syncContract'

describe('syncContract', () => {
  it('serializes queued orders with the backend sync payload contract', () => {
    expect(
      buildSyncOrdersRequest([
        {
          id: 'client-a',
          userId: 'user-1',
          status: 'pending',
          items: [
            { variantId: 'variant-1', quantity: 2, priceSnapshot: 1500 },
            { variantId: 'variant-2', quantity: 1, priceSnapshot: 900 },
          ],
          total: 3900,
          discountAmount: 300,
          paymentMethod: 'cash',
          tenderedAmount: 4000,
          localReceipt: {
            store_name: 'OpenPOS', paid_at: '2026-07-10T10:00:00Z', order_id: 'client-a', items: [],
            discount_amount: 300, total_amount: 3900, payment_method: 'cash', tendered_amount: 4000, change_due: 100,
          },
          createdAt: 123,
          retryCount: 0,
        },
      ]),
    ).toEqual({
      orders: [
        {
          client_uuid: 'client-a',
          discount_amount: 300,
          items: [
            { variant_id: 'variant-1', quantity: 2, unit_price: 1500 },
            { variant_id: 'variant-2', quantity: 1, unit_price: 900 },
          ],
          payment: { method: 'cash', tendered_amount: 4000 },
        },
      ],
    })
  })

  it('includes a queued transfer slip and accepts the legacy null error list', () => {
    const request = buildSyncOrdersRequest([{
      id: 'client-qr', userId: 'user-1', status: 'pending', createdAt: 123, retryCount: 0,
      items: [{ variantId: 'variant-1', quantity: 1, priceSnapshot: 1500 }],
      total: 1500, discountAmount: 0, paymentMethod: 'promptpay', tenderedAmount: 1500,
      transferSlip: { photo: 'c2xpcA==', content_type: 'image/png' },
      localReceipt: {
        store_name: 'OpenPOS', paid_at: '2026-07-10T10:00:00Z', order_id: 'client-qr',
        items: [], discount_amount: 0, total_amount: 1500, payment_method: 'promptpay',
        tendered_amount: 1500, change_due: 0, has_transfer_slip: true,
      },
    }])
    expect(request.orders[0].payment).toEqual({ method: 'promptpay', tendered_amount: 1500, transfer_slip: 'c2xpcA==' })
    expect(collectFailedClientUUIDs(null).size).toBe(0)
  })

  it('indexes sync errors by client_uuid for fast lookup', () => {
    const failedByClientUUID = collectFailedClientUUIDs([
      { client_uuid: 'client-a', error: 'stock changed' },
      { client_uuid: 'client-b', error: 'validation failed' },
    ])

    expect(failedByClientUUID.get('client-a')).toBe('stock changed')
    expect(failedByClientUUID.get('client-b')).toBe('validation failed')
    expect(failedByClientUUID.has('missing')).toBe(false)
  })

  it('derives sync state from queued-order statuses', () => {
    expect(
      deriveSyncSnapshot(
        [
          { status: 'pending' },
          { status: 'syncing' },
          { status: 'failed' },
          { status: 'pending' },
        ],
        { id: 'default', lastSyncAt: 456, isSyncing: false, pendingCount: 0 },
      ),
    ).toEqual({
      id: 'default',
      lastSyncAt: 456,
      isSyncing: true,
      pendingCount: 2,
    })
  })

  it('caps retry delays at one minute', () => {
    expect(getNextRetryDelayMs(0)).toBe(2000)
    expect(getNextRetryDelayMs(1)).toBe(4000)
    expect(getNextRetryDelayMs(10)).toBe(60000)
  })
})
