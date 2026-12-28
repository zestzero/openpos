'use client'

import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { api, type ProductWithVariants } from '@/lib/api'
import { ProductCard } from './ProductCard'
import { usePosCopy } from '@/pos/lib/copy'

interface CatalogGridProps {
  categoryId: string | null
  onProductAdded?: (variantId: string, productName: string) => void
}

export function CatalogGrid({ categoryId, onProductAdded }: CatalogGridProps) {
  const posCopy = usePosCopy()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['products', categoryId],
    queryFn: async () => {
      const result = await api.getProducts(categoryId ?? undefined)
      return result.data
    },
    staleTime: 30 * 1000, // 30 seconds
  })

  const products: ProductWithVariants[] = (data ?? []).filter((item) => item.variants.some((variant) => variant.is_active))

  if (isLoading) {
    return (
      <div className="divide-y divide-border">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-20 animate-pulse bg-muted"
          />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 border-y border-border px-6 py-10 text-center">
        <p className="text-lg font-bold text-foreground">{posCopy.productLoadError}</p>
        <Button variant="outline" onClick={() => refetch()}>
          {posCopy.retry}
        </Button>
      </div>
    )
  }

  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 border-y border-border px-6 py-10 text-center text-muted-foreground">
        <p className="text-lg font-bold text-foreground">{posCopy.noProducts}</p>
      </div>
    )
  }

  return (
    <div className="divide-y divide-border">
      {products.map((item) => (
        <ProductCard key={item.product.id} product={item} onAdded={onProductAdded} />
      ))}
    </div>
  )
}
