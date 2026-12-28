import { useEffect, useRef, type ReactNode } from 'react'

import { useAuth } from '@/hooks/useAuth'
import { OfflineBanner } from '@/pos/components/OfflineBanner'
import { PosHeader } from '@/pos/components/PosHeader'
import { useNetworkStatus } from '@/pos/hooks/useNetworkStatus'
import './pos.css'

interface PosLayoutProps {
  children?: ReactNode
  bottomAction?: ReactNode
  step?: 1 | 2 | 3 | 4
}

export function PosLayout({ children, bottomAction, step }: PosLayoutProps) {
  const { user } = useAuth()
  const { isOnline } = useNetworkStatus()
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!step || !main.current) return
    main.current.scrollTop = 0
    const heading = main.current.querySelector<HTMLElement>('h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }, [step])

  return (
    <div className="pos-theme flex h-dvh flex-col bg-background text-foreground">
      <PosHeader user={user} online={isOnline} step={step} />
      <OfflineBanner />
      <main ref={main} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-xl px-4 py-5 sm:px-5">{children}</div>
      </main>
      {bottomAction ? (
        <div className="safe-area-bottom shrink-0 border-t border-border bg-card px-4 pt-2 sm:px-5">
          <div className="mx-auto w-full max-w-[34rem]">{bottomAction}</div>
        </div>
      ) : null}
    </div>
  )
}
