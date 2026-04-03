import { describe, expect, it } from 'vitest'
import { buildArtifactRows, createWorkflowRepository } from '@/lib/v2/repository'
import type { WorkflowSession } from '@/lib/v2/types'

const session: WorkflowSession = {
  id: 'session-1',
  stage: 'review',
  createdAt: '2026-03-30T00:00:00.000Z',
  updatedAt: '2026-03-30T00:10:00.000Z',
  artifacts: {
    brief: {
      projectName: 'Docs Hub',
      description: 'Analiza documentos',
      objectives: ['Subir', 'Consultar'],
    },
    strategy: 'Plan inicial',
    reviewNotes: 'READY_FOR_BUILD',
  },
}

describe('v2 repository', () => {
  it('builds artifact rows from a session', () => {
    const rows = buildArtifactRows(session)

    expect(rows).toHaveLength(3)
    expect(rows[0]?.session_id).toBe('session-1')
  })

  it('uses memory repository when supabase env vars are missing', async () => {
    const repository = await createWorkflowRepository()

    expect(repository.mode).toBe('memory')
  })
})
