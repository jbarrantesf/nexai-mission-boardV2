import { describe, expect, it } from 'vitest'
import { validateScaffold } from '@/lib/v2/validators'

describe('validateScaffold', () => {
  it('reports missing package.json as an error', () => {
    const report = validateScaffold([
      {
        path: 'app/page.tsx',
        content: 'export default function Page() { return <main>Hola</main> }',
      },
      {
        path: 'app/layout.tsx',
        content: 'export default function RootLayout({ children }: { children: React.ReactNode }) { return <html><body>{children}</body></html> }',
      },
    ])

    expect(report.valid).toBe(false)
    expect(report.issues.some((issue) => issue.code === 'missing-package-json')).toBe(true)
  })

  it('flags placeholder entrypoints', () => {
    const report = validateScaffold([
      {
        path: 'package.json',
        content: JSON.stringify({ dependencies: { react: '^19.0.0', next: '16.1.6' } }),
      },
      {
        path: 'app/layout.tsx',
        content: 'export default function RootLayout({ children }: { children: React.ReactNode }) { return <html><body>{children}</body></html> }',
      },
      {
        path: 'app/page.tsx',
        content: 'export default function Page() { return null }',
      },
    ])

    expect(report.valid).toBe(false)
    expect(report.issues.some((issue) => issue.code === 'placeholder-entrypoint')).toBe(true)
  })
})
