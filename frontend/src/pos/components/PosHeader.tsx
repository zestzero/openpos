import { useState } from 'react'
import { ChevronDown, LogOut, PackageSearch, ReceiptText, ShoppingCart } from 'lucide-react'
import { useNavigate, useRouterState } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { useAuth } from '@/hooks/useAuth'
import type { AuthUser } from '@/lib/auth'
import { useLatestReceipt } from '@/pos/hooks/useLatestReceipt'
import { usePosCopy } from '@/pos/lib/copy'
import { TransferSlipDialog } from './TransferSlipDialog'

interface PosHeaderProps {
  user: AuthUser | null
  online: boolean
  step?: 1 | 2 | 3 | 4
}

export function PosHeader({ user, online, step }: PosHeaderProps) {
  const posCopy = usePosCopy()
  const [findSlip, setFindSlip] = useState(false)
  const { logout } = useAuth()
  const navigate = useNavigate()
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const { latestReceiptId, isOnline, isReprinting, reprintLatestReceipt } = useLatestReceipt()

  return (
    <header className="z-30 shrink-0 bg-background">
      <div className="mx-auto flex min-h-16 w-full max-w-xl items-center justify-between gap-2 px-4 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <ShoppingCart aria-hidden="true" className="size-8 shrink-0 rounded-lg bg-primary p-1.5 text-accent" />
          <div className="min-w-0">
            <span className="block font-bold">OpenPOS</span>
            <span className="block text-sm text-muted-foreground">{step ? posCopy.step(step) : online ? posCopy.online : posCopy.offline}</span>
          </div>
        </div>

        <details className="group relative">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-full bg-foreground px-4 text-base font-semibold text-background focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
            {posCopy.tasks}
            <ChevronDown aria-hidden="true" className="size-5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="absolute right-0 top-14 flex w-64 flex-col gap-1 rounded-card border border-border bg-popover p-2 shadow-dialog">
            <LanguageSwitcher />
            {pathname !== '/pos' ? (
              <Button variant="ghost" className="min-h-12 justify-start text-base" onClick={() => navigate({ to: '/pos' })}>
                <ShoppingCart data-icon="inline-start" />{posCopy.home}
              </Button>
            ) : null}
            {pathname !== '/pos/inventory' ? (
              <Button variant="ghost" className="min-h-12 justify-start text-base" onClick={() => navigate({ to: '/pos/inventory' })}>
                <PackageSearch data-icon="inline-start" />{posCopy.inventory}
              </Button>
            ) : null}
            {latestReceiptId ? (
              <Button
                variant="ghost"
                className="min-h-12 justify-start text-base"
                disabled={!isOnline || isReprinting}
                onClick={() => void reprintLatestReceipt()}
              >
                <ReceiptText data-icon="inline-start" />
                {posCopy.reprintReceipt}
              </Button>
            ) : null}
            <Button variant="ghost" className="min-h-12 justify-start text-base" onClick={() => setFindSlip(true)}>
              <ReceiptText data-icon="inline-start" />{posCopy.findTransferSlip}
            </Button>
            <div className="border-t border-border pt-1">
              <Button variant="ghost" className="min-h-12 w-full justify-start text-base" onClick={logout}>
                <LogOut data-icon="inline-start" />
                {posCopy.signOut}{user?.name ? ` · ${user.name}` : ''}
              </Button>
            </div>
          </div>
        </details>
      </div>
      <div className="mx-auto w-full max-w-xl px-4 sm:px-5">
        {step ? (
          <div aria-hidden="true" className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((number) => <span key={number} className={`h-1 rounded-full ${number <= step ? 'bg-primary' : 'bg-border'}`} />)}
          </div>
        ) : <div className="border-b border-border" />}
      </div>
      {findSlip ? <TransferSlipDialog close={() => setFindSlip(false)} /> : null}
    </header>
  )
}
