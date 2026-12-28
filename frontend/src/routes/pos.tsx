/* eslint-disable react-refresh/only-export-components */

import { Link, createRoute } from '@tanstack/react-router'
import { ChevronRight, PackageSearch, ShoppingCart } from 'lucide-react'

import { useCart } from '@/pos/hooks/useCart'
import { usePosCheckoutSession } from '@/pos/hooks/usePosCheckoutSession'
import { PosLayout } from '@/pos/layout/PosLayout'
import { usePosCopy } from '@/pos/lib/copy'
import { requirePosAccess } from '@/pos/lib/requirePosAccess'
import { Route as rootRoute } from './__root'

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: 'pos',
  beforeLoad: requirePosAccess,
  component: PosRoute,
})

export function PosRoute() {
  const copy = usePosCopy()
  const { itemCount } = useCart()
  const { session } = usePosCheckoutSession()
  const hasSale = itemCount > 0 || session.stage !== 'selling'

  return (
    <PosLayout>
      <div className="pt-10 sm:pt-16">
        <h1 className="text-4xl font-bold">{copy.home}</h1>
        <p className="mt-2 text-lg text-muted-foreground">{copy.homeHelp}</p>
        <nav aria-label={copy.tasks} className="mt-10 grid gap-4">
          <Link to="/pos/sale" className="flex min-h-24 items-center gap-3 rounded-2xl bg-primary p-4 text-primary-foreground focus-visible:ring-3 focus-visible:ring-ring">
            <ShoppingCart aria-hidden="true" className="size-11 shrink-0 rounded-xl bg-accent p-2.5 text-accent-foreground" />
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-bold">{hasSale ? copy.resumeSale : copy.startSale}</span>
              <span className="block text-base">{copy.startSaleHelp}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
          </Link>
          <Link to="/pos/inventory" className="flex min-h-24 items-center gap-3 rounded-2xl border border-border bg-card p-4 focus-visible:ring-3 focus-visible:ring-ring">
            <PackageSearch aria-hidden="true" className="size-11 shrink-0 rounded-xl bg-muted p-2.5" />
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-bold">{copy.inventory}</span>
              <span className="block text-base text-muted-foreground">{copy.stockHelp}</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0" />
          </Link>
        </nav>
      </div>
    </PosLayout>
  )
}
