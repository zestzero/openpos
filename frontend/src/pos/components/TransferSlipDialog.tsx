import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/hooks/useAuth'
import { api, ApiError } from '@/lib/api'
import { db } from '@/lib/db'
import { usePosCopy } from '@/pos/lib/copy'
import { transferSlipImage } from '@/pos/lib/transferSlip'

interface TransferSlipDialogProps {
  close: () => void
  orderReference?: string
}

export function TransferSlipDialog({ close, orderReference }: TransferSlipDialogProps) {
  const copy = usePosCopy()
  const { user } = useAuth()
  const [input, setInput] = useState('')
  const [reference, setReference] = useState(orderReference ?? '')
  const slip = useQuery({
    queryKey: ['pos-transfer-slip', user?.id, reference],
    enabled: Boolean(user?.id && reference),
    gcTime: 0,
    networkMode: 'always',
    retry: false,
    queryFn: async ({ signal }) => {
      const local = await db.queuedOrders.get(reference).catch(() => undefined)
      if (local && local.userId === user?.id && local.transferSlip) return local.transferSlip
      return (await api.getTransferSlip(reference, signal)).data
    },
  })
  const status = slip.error instanceof ApiError ? slip.error.status : undefined

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{copy.viewTransferSlip}</DialogTitle>
          <DialogDescription>{orderReference || copy.transferReference}</DialogDescription>
        </DialogHeader>
        {!orderReference ? (
          <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); setReference(input.trim()) }}>
            <Input aria-label={copy.transferReference} value={input} onChange={(event) => setInput(event.target.value)} maxLength={36} required />
            <Button type="submit" disabled={slip.isFetching || !input.trim()}>{copy.findTransferSlip}</Button>
          </form>
        ) : null}
        {slip.isFetching ? <p role="status">{copy.loadingSlip}</p> : null}
        {slip.data ? <img src={transferSlipImage(slip.data)} alt={copy.slipAttached} className="max-h-[66dvh] w-full rounded-xl object-contain" /> : null}
        {slip.isError ? (
          <div className="grid gap-2">
            <p role="alert">{status === 404 ? copy.slipNotFound : status === 403 ? copy.slipDenied : copy.slipLoadError}</p>
            {status !== 404 && status !== 403 ? <Button variant="outline" onClick={() => void slip.refetch()}>{copy.retry}</Button> : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
