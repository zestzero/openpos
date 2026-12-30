import { useCallback, useEffect, useRef } from 'react'
import { useNetworkStatus } from './useNetworkStatus'
import { useOfflineOrders } from './useOfflineOrders'
import { useOfflineAdjustments } from './useOfflineAdjustments'
import { api, requestJSON } from '@/lib/api'
import { getStoredSession } from '@/lib/auth'
import { db } from '@/lib/db'
import { buildSyncOrdersRequest, collectFailedClientUUIDs, getNextRetryDelayMs, type SyncOrdersResponse } from './syncContract'
const MAX_RETRIES = 10

export function useSync(scope: 'orders' | 'adjustments') {
  const { isOnline } = useNetworkStatus()
  const {
    getAllQueuedOrders,
    markAsSynced,
    markAsFailed,
  } = useOfflineOrders()

  const {
    getAllQueuedAdjustments,
    markAsSyncing: markAdjAsSyncing,
    markAsSynced: markAdjAsSynced,
    markAsFailed: markAdjAsFailed,
  } = useOfflineAdjustments()

  const syncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isSyncingRef = useRef(false)
  const isSyncingAdjRef = useRef(false)

  const syncPendingOrders = useCallback(async () => {
    const userId = getStoredSession()?.user.id
    if (isSyncingRef.current || !userId) return
    isSyncingRef.current = true

    try {
      // The client UUID lets interrupted requests safely replay the same queued sale.
      const orders = (await getAllQueuedOrders()).filter((order) => order.userId === userId)
      if (orders.length === 0 || getStoredSession()?.user.id !== userId) return

      const cashAndLegacy = orders.filter((order) => !order.transferSlip)
      const withSlip = orders.filter((order) => order.transferSlip)
      // Send each photo separately so a long offline shift cannot exceed the request limit.
      const batches = [cashAndLegacy, ...withSlip.map((order) => [order])].filter((batch) => batch.length)
      for (const batch of batches) {
        if (getStoredSession()?.user.id !== userId) break
        try {
          const result = await requestJSON<{ data: SyncOrdersResponse }>(
            '/api/orders/sync',
            { method: 'POST', body: JSON.stringify(buildSyncOrdersRequest(batch)) },
          )
          const failedByClientUUID = collectFailedClientUUIDs(result.data.errors)
          for (const order of batch) {
            const error = failedByClientUUID.get(order.id)
            if (error !== undefined) await markAsFailed(order.id, error)
            else await markAsSynced(order.id)
          }
          await db.syncState.update('default', { lastSyncAt: Date.now() })
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Network error'
          await Promise.all(batch.map((order) => markAsFailed(order.id, message)))
        }
      }

    } finally {
      isSyncingRef.current = false
    }
  }, [getAllQueuedOrders, markAsSynced, markAsFailed])

  const syncPendingAdjustments = useCallback(async () => {
    if (isSyncingAdjRef.current) return false
    isSyncingAdjRef.current = true

    try {
      const queuedAdjustments = await getAllQueuedAdjustments()
      const retryableAdjustments = queuedAdjustments.filter(adj => adj.status !== 'syncing')
      if (retryableAdjustments.length === 0) {
        isSyncingAdjRef.current = false
        return true
      }

      // Mark all as syncing
      await Promise.all(retryableAdjustments.map(adj => markAdjAsSyncing(adj.id)))

      // Send to server
      const payload = {
        adjustments: retryableAdjustments.map(adj => ({
          id: adj.id,
          variant_id: adj.variantId,
          quantity: adj.quantity,
          reason: adj.reason,
        }))
      }

      const result = await api.syncAdjustments(payload)

      // Process results
      const failedMap = new Map(result.data.errors.map(err => [err.id, err.error]))

      for (const adj of retryableAdjustments) {
        if (failedMap.has(adj.id)) {
          const errorMsg = failedMap.get(adj.id) ?? 'Sync failed'
          await markAdjAsFailed(adj.id, errorMsg)
        } else {
          await markAdjAsSynced(adj.id)
        }
      }
      return result.data.failed === 0
    } catch (error) {
      // Network or server error - mark all syncing adjustments as failed for retry
      const syncing = (await getAllQueuedAdjustments()).filter(adj => adj.status === 'syncing')
      for (const adj of syncing) {
        await markAdjAsFailed(adj.id, error instanceof Error ? error.message : 'Network error')
      }
      return false
    } finally {
      isSyncingAdjRef.current = false
    }
  }, [getAllQueuedAdjustments, markAdjAsSyncing, markAdjAsSynced, markAdjAsFailed])

  const sync = scope === 'orders' ? syncPendingOrders : syncPendingAdjustments

  useEffect(() => {
    if (!isOnline) return
    let cancelled = false
    const run = async () => {
      await sync()
      if (cancelled) return

      const userId = getStoredSession()?.user.id
      const pending = scope === 'orders'
        ? userId ? (await getAllQueuedOrders()).filter((order) => order.userId === userId) : []
        : await getAllQueuedAdjustments()
      const retryable = pending.filter((item) => (scope === 'orders' || item.status !== 'syncing') && item.retryCount < MAX_RETRIES)
      if (!cancelled && retryable.length) {
        const maxRetries = Math.max(...retryable.map((item) => item.retryCount))
        syncTimeoutRef.current = setTimeout(() => void run(), getNextRetryDelayMs(maxRetries))
      }
    }

    void run()
    return () => {
      cancelled = true
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current)
    }
  }, [isOnline, scope, sync, getAllQueuedOrders, getAllQueuedAdjustments])

  return { syncPendingOrders, syncPendingAdjustments }
}
