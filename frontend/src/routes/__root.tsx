import { Outlet, createRootRoute, redirect, useRouterState } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'

import { useSync } from '@/pos/hooks/useSync'
import { getRedirectPath, getStoredSession } from '@/lib/auth'

export const Route = createRootRoute({
  beforeLoad: ({ location }) => {
    const session = getStoredSession()

    if (!session) {
      if (location.pathname !== '/login') {
        throw redirect({ to: '/login' } as any)
      }
      return
    }

    if (location.pathname === '/login') {
      throw redirect({ to: getRedirectPath(session.user.role) } as any)
    }
  },
  component: RootComponent,
})

function PosOrderSync() {
  useSync('orders')
  return null
}

function RootComponent() {
  const isPos = useRouterState({ select: ({ location }) => location.pathname === '/pos' || location.pathname.startsWith('/pos/') })
  return (
    <>
      {isPos ? <PosOrderSync /> : null}
      <Outlet />
      {import.meta.env.DEV ? <TanStackRouterDevtools position="bottom-right" /> : null}
    </>
  )
}
