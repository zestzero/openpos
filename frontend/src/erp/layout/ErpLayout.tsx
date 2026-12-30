// @elyx design/screens/erp-dashboard.elyx#dashboard
import type { ReactNode } from 'react'

import { ErpNav } from '../navigation/ErpNav'

export function ErpLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-erp-background text-erp-ink md:flex-row">
      <ErpNav />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-10">{children}</main>
    </div>
  )
}