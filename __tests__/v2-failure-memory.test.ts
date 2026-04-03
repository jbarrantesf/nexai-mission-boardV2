import { describe, expect, it } from 'vitest'
import { createFailureMemory, formatFailureMemoriesForPrompt, summarizeFailurePattern } from '@/lib/v2/failure-memory'
import type { LocalBuildReport, WorkflowSession } from '@/lib/v2/types'

const failedReport: LocalBuildReport = {
  status: 'failed',
  workspaceDir: '/tmp/example',
  startedAt: new Date().toISOString(),
  finishedAt: new Date().toISOString(),
  summary: 'El typecheck local fallo.',
  checks: [
    {
      name: 'typecheck',
      status: 'failed',
      command: 'npx tsc --noEmit',
      durationMs: 1000,
      output: "app/page.tsx(10,1): error TS2304: Cannot find name 'brief'.",
    },
  ],
}

describe('v2 failure memory', () => {
  it('summarizes a frontend typecheck failure into a reusable pattern', () => {
    const summary = summarizeFailurePattern(failedReport)

    expect(summary.affectedAgent).toBe('front')
    expect(summary.key).toBe('front-undefined-runtime-identifiers')
    expect(summary.guidance).toContain('TSX')
  })

  it('formats learned memories for prompts', () => {
    const session: WorkflowSession = {
      id: 'session-memory',
      stage: 'review',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      artifacts: {},
    }

    const memory = createFailureMemory(session, failedReport)
    expect(memory).toBeTruthy()

    const promptBlock = formatFailureMemoriesForPrompt(memory ? [memory] : [])
    expect(promptBlock).toContain('Memoria operativa de fallos recurrentes')
    expect(promptBlock).toContain('Identificadores no definidos en TSX')
  })
})
