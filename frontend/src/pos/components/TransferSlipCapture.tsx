import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/formatCurrency'
import { db, type TransferSlipDraft } from '@/lib/db'
import { usePosCopy } from '@/pos/lib/copy'
import { readTransferSlip, transferSlipImage } from '@/pos/lib/transferSlip'

interface TransferSlipCaptureProps {
  orderId: string
  userId: string
  amount: number
  merchant: string
  draft: TransferSlipDraft | null
  onChange: (draft: TransferSlipDraft | null) => void
  disabled: boolean
}

export function TransferSlipCapture({ orderId, userId, amount, merchant, draft, onChange, disabled }: TransferSlipCaptureProps) {
  const copy = usePosCopy()
  const cameraInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const mounted = useRef(false)
  const busy = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<'photo' | 'storage' | null>(null)

  useEffect(() => {
    mounted.current = true
    let cancelled = false
    void db.transferSlipDrafts.get(orderId).then((saved) => {
      if (!cancelled && !busy.current && saved?.userId === userId && saved.amount === amount && saved.merchant === merchant) {
        onChange(saved)
      }
    }).catch(() => {
      if (!cancelled) setError('storage')
    })
    return () => {
      cancelled = true
      mounted.current = false
    }
  }, [amount, merchant, onChange, orderId, userId])

  const attach = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    input.value = ''
    if (!file || !userId || disabled || busy.current) return
    busy.current = true
    setSaving(true)
    setError(null)
    onChange(null)
    try {
      const photo = await readTransferSlip(file).catch(() => null)
      if (!mounted.current) return
      if (!photo) {
        onChange(draft)
        setError('photo')
        return
      }
      const nextDraft = { ...photo, id: orderId, userId, amount, merchant, name: file.name }
      await db.transferSlipDrafts.put(nextDraft)
      if (mounted.current) onChange(nextDraft)
    } catch {
      if (mounted.current) {
        onChange(draft)
        setError('storage')
      }
    } finally {
      busy.current = false
      if (mounted.current) setSaving(false)
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary p-3">
        <span>{copy.totalDue}</span><strong className="text-lg tabular-nums">{formatCurrency(amount)}</strong>
      </div>
      <div className="grid justify-items-center gap-3 rounded-2xl border border-border bg-card p-4">
        {draft ? <img alt={copy.slipAttached} src={transferSlipImage(draft)} className="max-h-80 w-full rounded-xl object-contain" /> : <ImagePlus aria-hidden="true" className="size-12 rounded-xl bg-muted p-3" />}
        <strong>{draft ? copy.slipAttached : copy.slipMissing}</strong>
        {draft ? <p className="max-w-full break-all text-sm text-muted-foreground">{draft.name}</p> : null}
        <input ref={cameraInput} hidden type="file" accept="image/jpeg,image/png" capture="environment" aria-label={copy.takeSlipPhoto} onChange={(event) => void attach(event.currentTarget)} />
        <input ref={fileInput} hidden type="file" accept="image/jpeg,image/png" aria-label={copy.chooseSlipPhoto} onChange={(event) => void attach(event.currentTarget)} />
        <div className="flex w-full flex-wrap gap-2">
          <Button variant="outline" className="h-11 flex-1" disabled={disabled || saving} onClick={() => cameraInput.current?.click()}><Camera data-icon="inline-start" />{copy.takeSlipPhoto}</Button>
          <Button className="h-11 flex-1" disabled={disabled || saving} onClick={() => fileInput.current?.click()}>{draft ? copy.replaceSlipPhoto : copy.chooseSlipPhoto}</Button>
        </div>
        {error ? <p role="alert" className="text-destructive-foreground">{error === 'photo' ? copy.slipPhotoError : copy.slipStorageError}</p> : null}
      </div>
      <p className="rounded-xl bg-secondary p-4">{copy.slipReviewHelp}</p>
    </div>
  )
}
