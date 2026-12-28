import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Banknote, CheckCircle2, QrCode, ReceiptText, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/hooks/useAuth'
import { api, type PaymentMethod, type ReceiptSnapshot } from '@/lib/api'
import { db, type TransferSlipDraft } from '@/lib/db'
import { formatCurrency } from '@/lib/formatCurrency'
import { buildPromptPayQrDataUrl } from '@/lib/promptpay'
import { printReceipt } from '@/lib/receipt'
import { useCart } from '@/pos/hooks/useCart'
import { useNetworkStatus } from '@/pos/hooks/useNetworkStatus'
import { useOfflineOrders } from '@/pos/hooks/useOfflineOrders'
import { usePosCheckoutSession } from '@/pos/hooks/usePosCheckoutSession'
import { useLatestReceipt } from '@/pos/hooks/useLatestReceipt'
import { PosLayout } from '@/pos/layout/PosLayout'
import { usePosCopy } from '@/pos/lib/copy'
import { CartItemRow } from './CartItemRow'
import { TransferSlipCapture } from './TransferSlipCapture'
import { TransferSlipDialog } from './TransferSlipDialog'

function parseTHB(value: string) {
  if (!/^\d*(?:\.\d{0,2})?$/.test(value) || !/\d/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  const satang = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(satang) ? satang : null
}

function toTHBInput(value: number) {
  return String(value / 100)
}

function cashShortcuts(total: number) {
  const denominations = [2000, 5000, 10000, 50000, 100000]
  const values = [total]
  for (const denomination of denominations) {
    const rounded = Math.ceil(total / denomination) * denomination
    if (rounded >= total && !values.includes(rounded)) values.push(rounded)
    if (values.length === 4) break
  }
  return values
}

function localReceipt(
  orderId: string,
  items: ReturnType<typeof useCart>['items'],
  discountAmount: number,
  totalAmount: number,
  paymentMethod: PaymentMethod,
  tenderedAmount: number,
): ReceiptSnapshot {
  return {
    store_name: import.meta.env.VITE_STORE_NAME ?? 'OpenPOS',
    paid_at: new Date().toISOString(),
    order_id: orderId,
    items: items.map((item) => ({
      name: item.variantName === 'Default' ? item.productName : `${item.productName} · ${item.variantName}`,
      quantity: item.quantity,
      unit_price: item.price,
      subtotal: item.subtotal,
    })),
    discount_amount: discountAmount,
    total_amount: totalAmount,
    payment_method: paymentMethod,
    tendered_amount: tenderedAmount,
    change_due: paymentMethod === 'cash' ? Math.max(tenderedAmount - totalAmount, 0) : 0,
  }
}

export function CartPanel() {
  const posCopy = usePosCopy()
  const { user } = useAuth()
  const { isOnline } = useNetworkStatus()
  const { queueOrder } = useOfflineOrders()
  const { rememberLatestReceipt } = useLatestReceipt()
  const { items, itemCount, total, updateQuantity, removeItem, clearCart, isEmpty } = useCart()
  const { session, updateSession, resetSale } = usePosCheckoutSession()
  const [discountInput, setDiscountInput] = useState(toTHBInput(session.discountAmount))
  const [tenderedInput, setTenderedInput] = useState(toTHBInput(session.tenderedAmount))
  const [qrState, setQrState] = useState<{ key: string; url: string | null; error: boolean }>({ key: '', url: null, error: false })
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [clearDialogOpen, setClearDialogOpen] = useState(false)
  const [printError, setPrintError] = useState(false)
  const [slipDraft, setSlipDraft] = useState<TransferSlipDraft | null>(null)
  const [viewSlip, setViewSlip] = useState(false)
  const isSubmitting = Boolean(session.submitting)

  const discountAmount = Math.min(parseTHB(discountInput) ?? 0, total)
  const grandTotal = Math.max(total - discountAmount, 0)
  const tenderedAmount = parseTHB(tenderedInput)
  const isPaymentLocked = isSubmitting || Boolean(session.pendingOrderId)
  const configuredMerchant = import.meta.env.VITE_PROMPTPAY_MERCHANT_ID?.trim()
  const currentMerchant = configuredMerchant && !/^0+$/.test(configuredMerchant) ? configuredMerchant : undefined
  const merchantId = session.pendingSlipMerchant ?? currentMerchant
  const qrKey = `${merchantId}:${grandTotal}`
  const qrDataUrl = qrState.key === qrKey ? qrState.url : null
  const qrError = qrState.key === qrKey && qrState.error
  const shortcuts = useMemo(() => cashShortcuts(grandTotal), [grandTotal])
  const showSlipCapture = session.paymentMethod === 'promptpay' && (session.promptPayStep === 'slip' || session.pendingOrderId !== undefined)
  const activeSlip = slipDraft?.id === session.orderId && slipDraft.userId === user?.id &&
    slipDraft.amount === grandTotal && slipDraft.merchant === (merchantId ?? '') ? slipDraft : null
  const canComplete = (
    session.paymentMethod === 'cash'
      ? tenderedAmount !== null && tenderedAmount >= grandTotal
      : showSlipCapture && Boolean(activeSlip)
  ) && (!session.pendingOrderId || isOnline) && !isEmpty

  useEffect(() => {
    if (session.stage !== 'payment' || session.paymentMethod !== 'promptpay' || !merchantId) return
    let cancelled = false
    void buildPromptPayQrDataUrl(merchantId, grandTotal)
      .then((url) => { if (!cancelled) setQrState({ key: qrKey, url, error: false }) })
      .catch(() => { if (!cancelled) setQrState({ key: qrKey, url: null, error: true }) })
    return () => { cancelled = true }
  }, [grandTotal, merchantId, qrKey, session.paymentMethod, session.stage])

  const changeTender = (value: string) => {
    if (!/^\d*(?:\.\d{0,2})?$/.test(value)) return
    setTenderedInput(value)
    updateSession({ tenderedAmount: parseTHB(value) ?? 0 })
  }

  const changeDiscount = (value: string) => {
    setDiscountInput(value)
    const nextDiscount = Math.min(parseTHB(value) ?? 0, total)
    setTenderedInput('0')
    updateSession({ discountAmount: nextDiscount, tenderedAmount: 0 })
  }

  const goToPayment = (paymentMethod: PaymentMethod) => {
    const amount = session.paymentMethod === paymentMethod ? session.tenderedAmount : 0
    setSubmitError(null)
    setTenderedInput(toTHBInput(amount))
    updateSession({ stage: 'payment', paymentMethod, tenderedAmount: amount, promptPayStep: 'qr' })
  }

  const completeSale = async () => {
    if (isSubmitting || !canComplete) return
    updateSession({ submitting: true })
    setSubmitError(null)

    const paidAmount = session.paymentMethod === 'promptpay' ? grandTotal : tenderedAmount ?? 0
    const evidence = session.paymentMethod === 'promptpay' && activeSlip ? { photo: activeSlip.photo, content_type: activeSlip.content_type } : undefined
    const receiptFallback = localReceipt(session.orderId, items, discountAmount, grandTotal, session.paymentMethod, paidAmount)
    if (evidence) receiptFallback.has_transfer_slip = true

    try {
      let receipt: ReceiptSnapshot
      let savedOffline = false
      if (isOnline) {
        let orderId = session.pendingOrderId
        if (!orderId) {
          const order = await api.createOrder({
            client_uuid: session.orderId,
            discount_amount: discountAmount,
            items: items.map((item) => ({ variant_id: item.variantId, quantity: item.quantity, unit_price: item.price })),
          })
          orderId = order.data.id
          updateSession({ pendingOrderId: orderId, pendingSlipMerchant: activeSlip?.merchant, tenderedAmount: paidAmount, discountAmount })
        }
        const payment = await api.completePayment(orderId, {
          method: session.paymentMethod,
          tendered_amount: paidAmount,
          ...(evidence ? { transfer_slip: evidence.photo } : {}),
        })
        receipt = payment.data
        rememberLatestReceipt(orderId)
        if (evidence) void db.transferSlipDrafts.delete(session.orderId).catch(() => undefined)
      } else {
        if (!user?.id) throw new Error('Signed-in user is missing')
        await queueOrder({
          id: session.orderId,
          userId: user.id,
          items: items.map((item) => ({ variantId: item.variantId, quantity: item.quantity, priceSnapshot: item.price })),
          total: grandTotal,
          discountAmount,
          paymentMethod: session.paymentMethod,
          tenderedAmount: paidAmount,
          localReceipt: receiptFallback,
          ...(evidence ? { transferSlip: evidence } : {}),
        })
        receipt = receiptFallback
        savedOffline = true
      }

      updateSession({ stage: 'complete', receipt, savedOffline, tenderedAmount: paidAmount, discountAmount, pendingOrderId: undefined, pendingSlipMerchant: undefined })
      clearCart()
      setSlipDraft(null)
    } catch {
      setSubmitError(posCopy.paymentError)
    } finally {
      updateSession({ submitting: false })
    }
  }

  const startNextSale = () => {
    clearCart()
    resetSale()
  }

  if (session.stage === 'complete' && session.receipt) {
    const receipt = session.receipt
    const isCash = receipt.payment_method === 'cash'
    const print = async () => {
      setPrintError(false)
      try {
        await printReceipt(receipt)
      } catch {
        setPrintError(true)
      }
    }

    return (
      <PosLayout step={4} bottomAction={
        <div className="grid gap-2">
          <Button variant="outline" className="h-12 w-full text-base" onClick={() => void print()}>
            <ReceiptText data-icon="inline-start" />{posCopy.printReceipt}
          </Button>
          <Button className="h-14 w-full text-lg font-bold" disabled={isSubmitting} onClick={startNextSale}>{posCopy.nextSale}</Button>
        </div>
      }>
        <section className="grid gap-5">
          <CheckCircle2 aria-hidden="true" className="size-12 rounded-full bg-secondary p-3 text-success-foreground" />
          <div>
            <h1 className="text-3xl font-bold">{isCash ? posCopy.done : posCopy.transferComplete}</h1>
            <p className="break-words text-base text-muted-foreground">{posCopy.receiptReference(receipt.order_id)} · {isCash ? posCopy.cash : posCopy.qr}</p>
          </div>
          {session.savedOffline ? <p role="status">{posCopy.savedOnPhone}. {posCopy.savedOnPhoneHelp}</p> : null}
          <div className={`rounded-2xl p-5 ${isCash ? 'bg-accent text-accent-foreground' : 'bg-secondary'}`}>
            <p className="text-lg font-semibold">{isCash ? posCopy.changeDue : posCopy.amountReceived}</p>
            <p className="mt-2 break-words text-4xl font-bold tabular-nums">{formatCurrency(isCash ? receipt.change_due : receipt.total_amount)}</p>
          </div>
          <dl className="divide-y divide-border">
            <div className="flex justify-between gap-3 py-3">
              <dt>{posCopy.cartCount(receipt.items.reduce((sum, item) => sum + item.quantity, 0))}</dt>
              <dd className="tabular-nums">{formatCurrency(receipt.total_amount)}</dd>
            </div>
            {isCash ? <div className="flex justify-between gap-3 py-3"><dt>{posCopy.amountReceived}</dt><dd className="tabular-nums">{formatCurrency(receipt.tendered_amount)}</dd></div> : null}
          </dl>
          {receipt.has_transfer_slip ? (
            <>
              <Button variant="outline" className="min-h-11" onClick={() => setViewSlip(true)}>{posCopy.viewTransferSlip}</Button>
              {session.savedOffline && !isOnline ? <p>{posCopy.slipQueued}</p> : null}
            </>
          ) : null}
          {viewSlip ? <TransferSlipDialog orderReference={receipt.order_id} close={() => setViewSlip(false)} /> : null}
          {printError ? <p role="alert" className="text-destructive-foreground">{posCopy.printError}</p> : null}
        </section>
      </PosLayout>
    )
  }

  if (session.stage === 'payment') {
    const isCash = session.paymentMethod === 'cash'
    const confirmLabel = isCash ? (isOnline ? posCopy.confirmPayment : posCopy.saveOffline) : posCopy.qrConfirm
    const goBack = () => {
      if (showSlipCapture) {
        updateSession({ promptPayStep: 'qr' })
      } else {
        if (!isCash) {
          setSlipDraft(null)
          void db.transferSlipDrafts.delete(session.orderId).catch(() => undefined)
        }
        updateSession({ stage: 'reviewing' })
      }
    }

    return (
      <PosLayout step={3} bottomAction={
        isCash || showSlipCapture ? (
          <Button className="h-14 w-full text-lg font-bold" disabled={!canComplete || isSubmitting} onClick={() => void completeSale()}>
            {isSubmitting ? posCopy.completing : confirmLabel}
          </Button>
        ) : (
          <Button className="h-14 w-full text-lg font-bold" disabled={!qrDataUrl} onClick={() => updateSession({ promptPayStep: 'slip' })}>
            {posCopy.attachSlip}
          </Button>
        )
      }>
        <div className="grid gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-3xl font-bold">{isCash ? posCopy.takeCash : showSlipCapture ? posCopy.attachSlip : posCopy.qr}</h1>
              <p className="text-base text-muted-foreground">{isCash ? posCopy.cashHelp : showSlipCapture ? posCopy.attachSlipHelp : posCopy.qrHelp}</p>
            </div>
            <Button variant="outline" disabled={isPaymentLocked} onClick={goBack}>
              <ArrowLeft data-icon="inline-start" />{posCopy.back}
            </Button>
          </div>

          {isCash ? (
            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary p-3">
                <span>{posCopy.totalDue}</span>
                <strong className="text-lg tabular-nums">{formatCurrency(grandTotal)}</strong>
              </div>
              <label className="grid gap-1 text-base font-semibold">
                {posCopy.amountReceived}
                <Input inputMode="decimal" disabled={isPaymentLocked} value={tenderedInput} onChange={(event) => changeTender(event.target.value)} className="h-12 rounded-full bg-card text-right text-xl font-bold" />
              </label>
              <div className="flex flex-wrap gap-2">
                {shortcuts.map((amount, index) => (
                  <Button key={amount} variant={tenderedAmount === amount ? 'secondary' : 'outline'} disabled={isPaymentLocked} className="min-h-11 flex-1 px-2 text-base" onClick={() => changeTender(toTHBInput(amount))}>
                    {index === 0 ? posCopy.exact : formatCurrency(amount)}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'].map((digit) => (
                  <Button key={digit} variant="outline" disabled={isPaymentLocked} className="h-11 rounded-xl text-lg" onClick={() => changeTender(tenderedInput === '0' && digit !== '.' ? digit : tenderedInput + digit)}>{digit}</Button>
                ))}
                <Button variant="outline" disabled={isPaymentLocked} className="h-11 rounded-xl" onClick={() => changeTender(tenderedInput.slice(0, -1))}>{posCopy.cashDelete}</Button>
              </div>
              {tenderedAmount !== null && tenderedAmount >= grandTotal ? (
                <div className="flex justify-between gap-2 text-base"><span>{posCopy.changeDue}</span><strong>{formatCurrency(tenderedAmount - grandTotal)}</strong></div>
              ) : null}
            </div>
          ) : showSlipCapture && user?.id ? (
            <TransferSlipCapture orderId={session.orderId} userId={user.id} amount={grandTotal} merchant={merchantId ?? ''} draft={activeSlip} onChange={setSlipDraft} disabled={isSubmitting} />
          ) : (
            <>
              <div className="grid justify-items-center gap-4 rounded-2xl border border-border bg-card p-4 text-center">
                <div>
                  <p className="text-lg font-semibold">{import.meta.env.VITE_STORE_NAME ?? 'OpenPOS'}</p>
                  <p className="text-3xl font-bold tabular-nums">{formatCurrency(grandTotal)}</p>
                </div>
                {qrDataUrl ? <img src={qrDataUrl} alt={posCopy.promptPayQr} className="aspect-square w-full max-w-56 bg-white p-2" /> : null}
                {!merchantId ? <p role="status">{posCopy.qrUnavailable}</p> : qrError ? <p role="alert">{posCopy.qrError}</p> : !qrDataUrl ? <p role="status">{posCopy.loadingQr}</p> : null}
              </div>
              <p className="rounded-xl bg-secondary p-4">{posCopy.qrNextHelp}</p>
            </>
          )}
          {showSlipCapture && !isOnline && !session.pendingOrderId ? <p role="status">{posCopy.slipQueued}</p> : null}
          {session.pendingOrderId && !isOnline ? <p role="status">{posCopy.pendingPaymentOffline}</p> : null}
          {submitError ? <p role="alert" className="rounded-xl bg-destructive-soft p-4 text-base font-semibold text-destructive-foreground">{submitError}</p> : null}
        </div>
      </PosLayout>
    )
  }

  return (
    <PosLayout step={2} bottomAction={!isEmpty ? (
      <div className="grid gap-2">
        <div className="flex justify-between gap-3 rounded-xl bg-secondary px-4 py-2 text-base font-semibold">
          <span>{posCopy.totalDue}</span><span className="tabular-nums">{formatCurrency(grandTotal)}</span>
        </div>
        <Button variant="outline" className="h-12 w-full text-base" onClick={() => goToPayment('promptpay')}>
          <QrCode data-icon="inline-start" />{posCopy.qr}
        </Button>
        <Button className="h-14 w-full text-lg font-bold" onClick={() => goToPayment('cash')}>
          <Banknote data-icon="inline-start" />{posCopy.takeCash}
        </Button>
      </div>
    ) : null}>
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-3xl font-bold">{posCopy.order}</h1>
            <p className="text-base text-muted-foreground">{posCopy.cartCount(itemCount)}</p>
          </div>
          <Button variant="outline" onClick={() => updateSession({ stage: 'selling' })}>
            <ArrowLeft data-icon="inline-start" />{posCopy.back}
          </Button>
        </div>

        {isEmpty ? (
          <div className="py-16 text-center">
            <p className="text-xl font-bold">{posCopy.emptyOrder}</p>
            <p className="mt-2 text-base text-muted-foreground">{posCopy.emptyOrderHelp}</p>
          </div>
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {items.map((item) => (
              <CartItemRow key={item.variantId} item={item} onUpdateQuantity={updateQuantity} onRemove={removeItem} />
            ))}
          </div>
        )}

        {!isEmpty ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between text-xl font-bold">
              <span>{posCopy.subtotal}</span><span className="tabular-nums">{formatCurrency(total)}</span>
            </div>
            <details className="border-y border-border py-3">
              <summary className="flex min-h-12 cursor-pointer items-center text-base font-semibold text-primary">{posCopy.addDiscount}</summary>
              <label className="mt-2 flex items-center justify-between gap-4 text-base">
                {posCopy.discount}
                <Input type="number" inputMode="decimal" min="0" max={total / 100} step="0.01" value={discountInput} onChange={(event) => changeDiscount(event.target.value)} className="h-12 w-36 text-right text-lg" />
              </label>
            </details>
            <Button variant="ghost" className="min-h-12 w-fit px-2 text-base text-destructive" onClick={() => setClearDialogOpen(true)}>
              <Trash2 data-icon="inline-start" />{posCopy.clearOrder}
            </Button>
          </div>
        ) : null}
      </div>

      <Dialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <DialogContent className="w-[calc(100%-2rem)] rounded-xl">
          <DialogHeader>
            <DialogTitle className="text-xl">{posCopy.clearOrderQuestion}</DialogTitle>
            <DialogDescription className="text-base">{posCopy.emptyOrderHelp}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" className="h-12 text-base" onClick={() => setClearDialogOpen(false)}>{posCopy.keepOrder}</Button>
            <Button variant="destructive" className="h-12 text-base" onClick={() => { clearCart(); resetSale(); setClearDialogOpen(false) }}>{posCopy.clearOrder}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PosLayout>
  )
}
