import { useLayoutEffect, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { ErpLayout } from '../erp/layout/ErpLayout'
import { I18nProvider } from '../lib/i18n'
import '@fontsource-variable/geist/index.css'
import './catalog.css'
// Elyx reads CSS directly, so use Vite's compiled Tailwind stylesheet.
import '../../dist/assets/index-DAjZ2_21.css'

type RenderRootProps = {
  children: ReactNode
  colorScheme: 'light' | 'dark'
  contexts?: Record<string, string>
}

export function RenderRoot({ children, colorScheme, contexts }: RenderRootProps) {
  const catalog = contexts?.shell === 'products'
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: [catalog ? '/erp/products' : '/pos'] }),
  })
  const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } })
  // Apply theme to portals too. Elyx uses the first available font even for missing glyphs.
  const dark = (contexts?.appearance ?? colorScheme) === 'dark'
  useLayoutEffect(() => {
    if (dark) document.documentElement.classList.add('dark')
    if (!catalog) document.body.style.fontFamily = 'Thonburi, "Noto Sans Thai", sans-serif'
  }, [catalog, dark])

  return (
    <QueryClientProvider client={client}>
      <RouterContextProvider router={router}>
        {catalog ? (
          <ErpLayout><div className="catalog-preview">{children}</div></ErpLayout>
        ) : (
          <I18nProvider>{children}</I18nProvider>
        )}
      </RouterContextProvider>
    </QueryClientProvider>
  )
}
