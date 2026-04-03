import { describe, expect, it } from 'vitest'
import {
  buildPromptReadyScaffold,
  buildScaffoldManifest,
  mergeScaffold,
  parseScaffold,
} from '@/lib/v2/artifacts'

describe('v2 artifact helpers', () => {
  it('parses scaffold arrays from fenced json', () => {
    const files = parseScaffold('```json\n[{\"path\":\"app/page.tsx\",\"content\":\"export default function Page(){return null}\"}]\n```')

    expect(files).toHaveLength(1)
    expect(files[0]?.path).toBe('app/page.tsx')
  })

  it('merges scaffold files with later content winning', () => {
    const merged = mergeScaffold(
      [{ path: 'app/page.tsx', content: 'old' }],
      [{ path: 'app/page.tsx', content: 'new' }, { path: 'lib/api.ts', content: 'x' }]
    )

    expect(merged).toEqual([
      { path: 'app/page.tsx', content: 'new' },
      { path: 'lib/api.ts', content: 'x' },
    ])
  })

  it('builds prompt helpers', () => {
    const files = [
      { path: 'app/page.tsx', content: 'page' },
      { path: 'app/layout.tsx', content: 'layout' },
    ]

    expect(buildScaffoldManifest(files)).toEqual(['app/page.tsx', 'app/layout.tsx'])
    expect(buildPromptReadyScaffold(files, 20).length).toBeLessThanOrEqual(20)
  })
})
