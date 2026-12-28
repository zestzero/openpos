/* eslint-disable react-refresh/only-export-components */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, createRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft, CheckCircle2, Minus, Package, Pencil, Plus, ScanBarcode, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, type SearchVariantRow } from '@/lib/api'
import { useI18n, type TranslationKey } from '@/lib/i18n'
import type { QueuedAdjustment } from '@/lib/db'
import { BarcodeScanner } from '@/pos/components/BarcodeScanner'
import { useKeyboardWedge } from '@/pos/hooks/useKeyboardWedge'
import { useNetworkStatus } from '@/pos/hooks/useNetworkStatus'
import { useOfflineAdjustments } from '@/pos/hooks/useOfflineAdjustments'
import { useSync } from '@/pos/hooks/useSync'
import { PosLayout } from '@/pos/layout/PosLayout'
import { usePosInventoryCopy } from '@/pos/lib/copy'
import { requirePosAccess } from '@/pos/lib/requirePosAccess'
import { Route as rootRoute } from './__root'

export const Route = createRoute({ getParentRoute: () => rootRoute, path: 'pos/inventory', beforeLoad: requirePosAccess, component: PosInventoryRoute })

type AdjustmentReason = QueuedAdjustment['reason']
type Direction = 'add' | 'remove'
type Screen = 'find' | 'edit' | 'saved'

const reasons: Array<{ value: AdjustmentReason; direction: Direction; key: TranslationKey }> = [
  { value: 'RESTOCK', direction: 'add', key: 'pos.reason.restock' },
  { value: 'RETURN', direction: 'add', key: 'pos.reason.return' },
  { value: 'DAMAGE', direction: 'remove', key: 'pos.reason.damage' },
  { value: 'LOST', direction: 'remove', key: 'pos.reason.lost' },
]

const reasonKeys: Record<AdjustmentReason, TranslationKey> = {
  RESTOCK: 'pos.reason.restock',
  ADJUSTMENT: 'pos.reason.adjustment',
  RETURN: 'pos.reason.return',
  DAMAGE: 'pos.reason.damage',
  LOST: 'pos.reason.lost',
}


export function PosInventoryRoute() {
  const copy = usePosInventoryCopy()
  const { t } = useI18n()
  const { isOnline } = useNetworkStatus()
  const { queueAdjustment, getAllQueuedAdjustments } = useOfflineAdjustments()
  const { syncPendingAdjustments } = useSync('adjustments')
  const [screen, setScreen] = useState<Screen>('find')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<SearchVariantRow | null>(null)
  const [direction, setDirection] = useState<Direction>('add')
  const [quantity, setQuantity] = useState(1)
  const [customAmount, setCustomAmount] = useState('')
  const [reason, setReason] = useState<AdjustmentReason>('RESTOCK')
  const [scannerOpen, setScannerOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [retryError, setRetryError] = useState<string | null>(null)
  const [discardOpen, setDiscardOpen] = useState(false)

  const productsQuery = useQuery({ queryKey: ['products-all'], queryFn: async () => (await api.getProducts()).data, staleTime: 60_000 })
  const queuedQuery = useQuery({ queryKey: ['queued-adjustments'], queryFn: getAllQueuedAdjustments, staleTime: 0 })
  const queued = queuedQuery.data ?? []
  const variants = useMemo(() => (productsQuery.data ?? []).flatMap((product) =>
    product.variants.filter((variant) => variant.is_active).map((variant) => ({
      ...variant,
      product_name: product.product.name,
      image: product.product.image_url,
    })),
  ), [productsQuery.data])
  const matches = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    if (!normalized) return variants
    return variants.filter((variant) => variant.product_name.toLocaleLowerCase().includes(normalized) || variant.name.toLocaleLowerCase().includes(normalized) || variant.sku.toLocaleLowerCase().includes(normalized) || variant.barcode?.toLocaleLowerCase().includes(normalized))
  }, [query, variants])
  const currentStock = selected?.stockLevel
  const stockDelta = direction === 'add' ? quantity : -quantity
  const resultingStock = currentStock === undefined ? undefined : currentStock + stockDelta
  const canRemove = resultingStock !== undefined && resultingStock >= 0
  const canSave = Number.isSafeInteger(quantity) && quantity > 0 && (direction === 'add' || canRemove)
  const visibleReasons = reasons.filter((item) => item.direction === direction)

  const activeScan = useRef<AbortController | null>(null)
  useEffect(() => () => activeScan.current?.abort(), [])

  const chooseVariant = useCallback((variant: SearchVariantRow) => {
    activeScan.current?.abort()
    setSelected(variant); setQuantity(1); setCustomAmount(''); setDirection('add'); setReason('RESTOCK'); setQuery(''); setError(null); setScreen('edit'); setScannerOpen(false)
  }, [])
  const findBarcode = useCallback(async (code: string) => {
    activeScan.current?.abort()
    const scan = new AbortController()
    activeScan.current = scan
    try {
      const variant = (await api.searchVariant(code)).data
      if (!scan.signal.aborted) chooseVariant(variant)
    } catch {
      if (!scan.signal.aborted) setError(copy.itemNotFound)
    }
  }, [chooseVariant, copy.itemNotFound])
  useKeyboardWedge({ onScan: screen === 'find' && !scannerOpen ? findBarcode : undefined })

  const selectDirection = (next: Direction) => {
    setDirection(next)
    setReason(next === 'add' ? 'RESTOCK' : 'DAMAGE')
    setError(null)
  }
  const setAmount = (amount: number) => { setQuantity(Math.max(1, Math.floor(amount))); setCustomAmount('') }
  const saveAdjustment = async () => {
    if (!selected || !canSave || saving) return
    setSaving(true); setError(null)
    try {
      await queueAdjustment({ id: crypto.randomUUID(), variantId: selected.id, variantName: selected.product_name, sku: selected.sku, quantity: stockDelta, reason })
      await queuedQuery.refetch(); setScreen('saved')
      if (isOnline) void syncPendingAdjustments().then(() => queuedQuery.refetch())
    } catch { setError(copy.savedOffline + '. ' + copy.retry) } finally { setSaving(false) }
  }
  const reset = () => { setSelected(null); setQuantity(1); setCustomAmount(''); setDirection('add'); setReason('RESTOCK'); setError(null); setScreen('find') }
  const goBack = () => { if (quantity !== 1 || direction !== 'add' || reason !== 'RESTOCK') setDiscardOpen(true); else reset() }
  const failedCount = queued.filter((item) => item.status === 'failed').length
  const retryFailedAdjustments = async () => {
    if (retrying) return
    setRetrying(true); setRetryError(null)
    const synced = await syncPendingAdjustments()
    await queuedQuery.refetch()
    if (!synced) setRetryError(copy.retryFailed)
    setRetrying(false)
  }

  if (screen === 'saved') return <PosLayout><section className="flex min-h-[calc(100dvh-8rem)] flex-col items-center justify-center gap-6 text-center"><CheckCircle2 aria-hidden="true" className="size-16 text-success" /><div className="flex flex-col gap-2"><h2 className="text-3xl font-bold">{copy.saved}</h2><p className="max-w-sm text-lg text-muted-foreground">{isOnline ? copy.savedOnline : copy.savedOffline}</p></div><div className="flex w-full flex-col gap-3"><Button className="h-16 w-full rounded-xl text-lg font-bold" onClick={reset}>{copy.another}</Button><Button variant="outline" className="h-14 w-full rounded-xl text-lg" onClick={reset}>{copy.done}</Button></div></section></PosLayout>

  if (screen === 'edit' && selected) return <PosLayout bottomAction={<Button className="h-16 w-full rounded-xl text-lg font-bold" disabled={!canSave || saving} onClick={() => void saveAdjustment()}>{copy.save}</Button>}>
    <div className="flex flex-col gap-6">
      <Button variant="ghost" className="min-h-12 w-fit px-2 text-base" onClick={goBack}><ArrowLeft data-icon="inline-start" />{copy.back}</Button>
      <div><h2 className="text-2xl font-bold">{selected.product_name}</h2>{selected.name !== 'Default' ? <p className="mt-1 text-lg text-muted-foreground">{selected.name}</p> : null}<p className="mt-2 text-lg"><span className="text-muted-foreground">{copy.current}: </span><strong>{currentStock ?? copy.stockUnknown}</strong></p></div>
      <div className="grid grid-cols-2 gap-3"><Button type="button" variant={direction === 'add' ? 'default' : 'outline'} className="h-16 rounded-xl text-lg font-bold" onClick={() => selectDirection('add')}><Plus data-icon="inline-start" />{copy.add}</Button><Button type="button" variant={direction === 'remove' ? 'default' : 'outline'} className="h-16 rounded-xl text-lg font-bold" onClick={() => selectDirection('remove')}><Minus data-icon="inline-start" />{copy.remove}</Button></div>
      <div className="flex flex-col gap-3 border-y border-border py-5"><p className="text-lg font-semibold">{copy.quantity}</p><div className="flex items-center justify-center gap-3"><Button variant="outline" className="size-14 rounded-xl" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label={copy.decrease}><Minus aria-hidden="true" /></Button><span aria-label={copy.quantity} className="min-w-16 text-center text-3xl font-black tabular-nums">{quantity}</span><Button variant="outline" className="size-14 rounded-xl" onClick={() => setQuantity((value) => value + 1)} aria-label={copy.increase}><Plus aria-hidden="true" /></Button></div><div className="grid grid-cols-3 gap-2">{[1, 5, 10].map((amount) => <Button key={amount} type="button" variant={quantity === amount && customAmount === '' ? 'secondary' : 'outline'} className="min-h-12 text-lg" onClick={() => setAmount(amount)}>{amount}</Button>)}</div><label className="flex flex-col gap-2 text-base font-semibold">{copy.other}<Input value={customAmount} inputMode="numeric" pattern="[0-9]*" onChange={(event) => { const value = event.target.value.replace(/[^0-9]/g, ''); setCustomAmount(value); if (value) setQuantity(Math.max(1, Number(value))) }} className="h-14 rounded-xl text-lg" /></label></div>
      <div className="flex flex-col gap-3"><p className="text-lg font-semibold">{copy.reason}</p><div className="grid gap-2">{visibleReasons.map((item) => <Button key={item.value} type="button" variant={reason === item.value ? 'default' : 'outline'} className="min-h-14 justify-start rounded-xl px-4 text-left text-lg" onClick={() => setReason(item.value)}>{t(item.key)}</Button>)}</div></div>
      <div className="border-y border-border py-4 text-lg"><div className="flex justify-between"><span>{copy.after}</span><strong className={direction === 'remove' && !canRemove ? 'text-destructive' : ''}>{resultingStock ?? copy.stockUnknown}</strong></div><p className="mt-2 font-semibold">{direction === 'add' ? copy.add : copy.remove} {quantity} · {t(reasonKeys[reason])}</p></div>
      {direction === 'remove' && !canRemove ? <p role="alert" className="rounded-xl bg-destructive-soft p-4 text-base font-semibold text-destructive-foreground">{resultingStock === undefined ? copy.stockUnknown : copy.notEnough}</p> : null}{error ? <p role="alert" className="rounded-xl bg-destructive-soft p-4 text-base font-semibold text-destructive-foreground">{error}</p> : null}
    </div>
    <Dialog open={discardOpen} onOpenChange={setDiscardOpen}><DialogContent><DialogHeader><DialogTitle>{copy.discardTitle}</DialogTitle><DialogDescription>{copy.discardTitle}</DialogDescription></DialogHeader><div className="flex gap-3"><Button variant="outline" className="min-h-12 flex-1" onClick={() => setDiscardOpen(false)}>{copy.keepEditing}</Button><Button variant="destructive" className="min-h-12 flex-1" onClick={() => { setDiscardOpen(false); reset() }}>{copy.discard}</Button></div></DialogContent></Dialog>
  </PosLayout>

  return (
    <PosLayout>
      <div className="grid gap-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-3xl font-bold">{copy.title}</h1>
            <p className="mt-1 text-base text-muted-foreground">{copy.find}</p>
          </div>
          <Link to="/pos" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-border bg-card px-3 text-base font-semibold">
            <ArrowLeft aria-hidden="true" className="size-4" />{copy.back}
          </Link>
        </div>

        {failedCount > 0 ? (
          <div className="grid gap-3 rounded-xl bg-warning-soft p-4 text-warning-foreground">
            <p className="flex items-center gap-2 text-base font-semibold"><AlertCircle aria-hidden="true" className="size-5" />{copy.needsAttention}</p>
            {retryError ? <p role="alert" className="text-base font-semibold">{retryError}</p> : null}
            <Button variant="outline" className="min-h-12" disabled={retrying} onClick={() => void retryFailedAdjustments()}>{retrying ? copy.retrying : copy.retry}</Button>
          </div>
        ) : null}

        <div className="grid gap-2">
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label={copy.placeholder} value={query} onChange={(event) => { setQuery(event.target.value); setError(null) }} placeholder={copy.placeholder} className="h-12 rounded-full bg-card pl-12 text-base" />
          </div>
          <Button variant="outline" className="h-12 w-full text-base" onClick={() => { setError(null); setScannerOpen(true) }}>
            <ScanBarcode data-icon="inline-start" />{copy.scan}
          </Button>
        </div>

        {error ? (
          <div role="alert" className="grid gap-3 rounded-xl bg-destructive-soft p-4 text-base font-semibold text-destructive-foreground">
            <p>{error}</p>
            {error === copy.itemNotFound ? <Button variant="outline" className="min-h-12" onClick={() => setScannerOpen(true)}>{copy.scanAgain}</Button> : null}
          </div>
        ) : null}

        <section aria-label={copy.current}>
          <h2 className="text-base font-semibold">{copy.current}</h2>
          {productsQuery.isLoading ? <p role="status" className="py-4 text-muted-foreground">{copy.loading}</p> : null}
          {productsQuery.isError ? (
            <div className="grid gap-2 py-4">
              <p role="alert">{copy.loadError}</p>
              <Button variant="outline" onClick={() => void productsQuery.refetch()}>{copy.retry}</Button>
            </div>
          ) : null}
          {productsQuery.isSuccess && matches.length === 0 ? <p className="py-6 text-center text-muted-foreground">{copy.noMatch}</p> : null}
          <div className="divide-y divide-border">
            {matches.map((variant) => (
              <button key={variant.id} type="button" onClick={() => chooseVariant(variant)}
                aria-label={copy.editStock(variant.name === 'Default' ? variant.product_name : `${variant.product_name} · ${variant.name}`)}
                className="flex min-h-20 w-full items-center gap-3 py-2 text-left focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring">
                {variant.image ? <img alt="" src={variant.image} loading="lazy" className="size-12 shrink-0 rounded-xl object-cover" /> : <Package aria-hidden="true" className="size-12 shrink-0 rounded-xl bg-muted p-3" />}
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-bold">{variant.product_name}</span>
                  <span className="block break-words text-sm text-muted-foreground">
                    {variant.name !== 'Default' ? `${variant.name} · ` : ''}{variant.stockLevel === undefined ? copy.stockUnknown : `${copy.current} ${variant.stockLevel}`}
                  </span>
                </span>
                <Pencil aria-hidden="true" className="size-11 shrink-0 rounded-full bg-muted p-3" />
              </button>
            ))}
          </div>
        </section>
      </div>
      <Dialog open={scannerOpen} onOpenChange={setScannerOpen}>
        <DialogContent className="inset-0 flex h-dvh max-h-none w-screen max-w-none translate-x-0 translate-y-0 flex-col rounded-none border-0 p-5 sm:left-1/2 sm:top-1/2 sm:h-auto sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border">
          <DialogHeader className="pr-10 text-left">
            <DialogTitle className="text-2xl">{copy.scan}</DialogTitle>
            <DialogDescription className="text-base">{copy.find}</DialogDescription>
          </DialogHeader>
          <BarcodeScanner onScanSuccess={chooseVariant} onScanError={(_code, message) => setError(message || copy.cameraUnavailable)} />
        </DialogContent>
      </Dialog>
    </PosLayout>
  )
}
