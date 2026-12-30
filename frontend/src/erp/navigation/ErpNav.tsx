// @elyx design/blocks/sidebar.elyx#sidebar
import { Link, useRouterState } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  BarChart3,
  Barcode,
  Boxes,
  FolderTree,
  LayoutDashboard,
  LogOut,
  ScanLine,
  Settings2,
  ShoppingCart,
  Table2,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAuth } from '@/hooks/useAuth'
import { useI18n, type TranslationKey } from '@/lib/i18n'

type NavItem = {
  key: TranslationKey
  icon: LucideIcon
  to: string | null
}

const navItems: NavItem[] = [
  { key: 'erp.dashboard', icon: LayoutDashboard, to: '/erp' },
  { key: 'erp.products', icon: Boxes, to: '/erp/products' },
  { key: 'erp.categories', icon: FolderTree, to: '/erp/categories' },
  { key: 'erp.inventory', icon: Table2, to: '/erp/inventory' },
  { key: 'erp.salesHandoff', icon: ShoppingCart, to: null },
  { key: 'erp.reports', icon: BarChart3, to: '/erp/reports' },
  { key: 'erp.settings', icon: Settings2, to: '/erp/settings' },
]

export function ErpNav() {
  const { logout } = useAuth()
  const { t } = useI18n()
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  return (
    <aside
      className="flex w-full shrink-0 flex-col border-b border-erp-line bg-erp-surface md:h-dvh md:w-[232px] md:border-r md:border-b-0"
    >
      <div className="flex flex-1 flex-col px-4 pb-6 pt-8 md:px-4">
        <div className="mb-11 flex items-center gap-2.5 pl-3">
          <div className="flex size-[42px] items-center justify-center rounded-[14px] bg-erp-ink text-erp-lime">
            <Barcode className="size-7" aria-hidden="true" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-erp-ink">{t('erp.brandName')}</span>
        </div>

        <nav className="flex flex-1 flex-row gap-1.5 overflow-x-auto md:flex-col md:overflow-visible" aria-label={t('erp.label')}>
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = item.to === '/erp'
              ? pathname === '/erp'
              : Boolean(item.to && (pathname === item.to || pathname.startsWith(`${item.to}/`)))
            const className = cn(
              'flex h-12 min-w-[120px] items-center gap-3 rounded-full px-4 text-base font-medium transition-colors md:w-[200px]',
              isActive
                ? 'bg-erp-lime font-semibold text-erp-ink'
                : 'text-erp-muted hover:bg-erp-subtle hover:text-erp-ink',
            )

            return item.to ? (
              <Link key={item.key} to={item.to} className={className}>
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{t(item.key)}</span>
              </Link>
            ) : (
              <Button key={item.key} type="button" variant="ghost" disabled className={cn(className, 'justify-start opacity-70')}>
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{t(item.key)}</span>
              </Button>
            )
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-6 border-t border-erp-line px-4 pb-6 pt-5 md:px-4">
        <a
          href="/pos"
          className="inline-flex h-12 w-full max-w-[200px] items-center justify-center gap-2 rounded-full border border-erp-line bg-erp-surface px-5 text-base font-medium text-erp-ink transition-colors hover:bg-erp-subtle"
        >
          <ScanLine className="size-5" aria-hidden="true" />
          {t('erp.openPos')}
        </a>

        <div className="flex max-w-[200px] items-center justify-between border-t border-erp-line pt-5">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-full bg-erp-background text-lg font-semibold text-erp-ink">
              O
            </div>
            <span className="text-base font-medium text-erp-ink">{t('erp.ownerRole')}</span>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={logout} className="text-erp-muted hover:text-erp-ink" aria-label={t('erp.logOut')}>
            <LogOut className="size-5" />
          </Button>
        </div>
      </div>
    </aside>
  )
}