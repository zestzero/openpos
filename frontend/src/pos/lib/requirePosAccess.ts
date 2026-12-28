import { redirect } from '@tanstack/react-router'

import { canAccessRoute, getLandingPath } from '@/hooks/useRbac'
import { getStoredSession } from '@/lib/auth'

export function requirePosAccess() {
  const session = getStoredSession()
  if (!session?.user?.role) throw redirect({ to: '/login' } as never)
  if (!canAccessRoute(session.user.role, 'pos')) {
    throw redirect({ to: getLandingPath(session.user.role) as never } as never)
  }
}
