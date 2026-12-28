import { Package, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/formatCurrency'
import type { ProductWithVariants, Variant } from '@/lib/api'
import { useCart } from '@/pos/hooks/useCart'
import { useFavorites } from '@/pos/hooks/useFavorites'
import { usePosCopy } from '@/pos/lib/copy'

interface ProductCardProps {
  product: ProductWithVariants
  onAdded?: (variantId: string, productName: string) => void
}

export function ProductCard({ product, onAdded }: ProductCardProps) {
  const copy = usePosCopy()
  const { addItem } = useCart()
  const { recordAdd } = useFavorites()
  const { name, image_url: image } = product.product

  const addVariant = (variant: Variant) => {
    const item = { ...variant, productName: name }
    addItem(item)
    recordAdd(item)
    onAdded?.(variant.id, name)
  }

  return (
    <div className="divide-y divide-border">
      {product.variants.filter((variant) => variant.is_active).map((variant) => {
        const description = variant.name === 'Default' ? '' : variant.name
        return (
          <div key={variant.id} className="flex min-h-20 items-center gap-2 py-2 sm:gap-3">
            {image ? (
              <img alt="" src={image} loading="lazy" className="size-12 shrink-0 rounded-xl object-cover" />
            ) : (
              <Package aria-hidden="true" className="size-12 shrink-0 rounded-xl bg-muted p-3 text-muted-foreground" />
            )}
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">{name}</p>
              {description ? <p className="break-words text-sm text-muted-foreground">{description}</p> : null}
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums sm:text-base">{formatCurrency(variant.price)}</span>
            <Button variant="secondary" size="icon" className="size-11" aria-label={copy.addProduct(description ? `${name} · ${description}` : name)} onClick={() => addVariant(variant)}>
              <Plus aria-hidden="true" />
            </Button>
          </div>
        )
      })}
    </div>
  )
}
