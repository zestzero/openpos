import { Minus, Plus, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/formatCurrency'
import type { CartItem } from '@/pos/hooks/useCart'
import { usePosCopy } from '@/pos/lib/copy'

interface CartItemRowProps {
  item: CartItem
  onUpdateQuantity: (variantId: string, quantity: number) => void
  onRemove: (variantId: string) => void
}

export function CartItemRow({ item, onUpdateQuantity, onRemove }: CartItemRowProps) {
  const posCopy = usePosCopy()
  return (
    <div className="flex flex-col gap-3 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words text-lg font-bold">{item.productName}</p>
          <p className="break-words text-base text-muted-foreground">{item.variantName !== 'Default' ? `${item.variantName} · ` : ''}{formatCurrency(item.price)}</p>
        </div>
        <p className="shrink-0 text-lg font-bold tabular-nums">{formatCurrency(item.subtotal)}</p>
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center rounded-full bg-muted">
          <Button size="icon" variant="outline" className="size-12 rounded-full" onClick={() => onUpdateQuantity(item.variantId, item.quantity - 1)} aria-label={`${posCopy.decrease}: ${item.productName}`}>
            <Minus aria-hidden="true" />
          </Button>
          <span className="min-w-7 text-center text-xl font-bold tabular-nums">{item.quantity}</span>
          <Button size="icon" variant="outline" className="size-12 rounded-full" onClick={() => onUpdateQuantity(item.variantId, item.quantity + 1)} aria-label={`${posCopy.increase}: ${item.productName}`}>
            <Plus aria-hidden="true" />
          </Button>
        </div>
        <Button variant="ghost" className="min-h-12 text-base text-destructive" onClick={() => onRemove(item.variantId)}>
          <Trash2 data-icon="inline-start" />{posCopy.remove}
        </Button>
      </div>
    </div>
  )
}
