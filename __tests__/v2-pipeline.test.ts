import { describe, expect, it } from 'vitest'
import {
  buildArchitectureArtifacts,
  buildImplementedArtifacts,
  buildKickoffStrategy,
  buildReviewSummary,
  buildValidationForSession,
} from '@/lib/v2/pipeline'
import type { WorkflowSession, WorkflowV2ProjectBrief } from '@/lib/v2/types'

const brief: WorkflowV2ProjectBrief = {
  projectName: 'AI Docs Hub',
  description: 'Gestiona y analiza documentos empresariales.',
  objectives: ['Subir documentos', 'Ver estado', 'Consultar hallazgos'],
}

describe('v2 pipeline helpers', () => {
  it('builds a kickoff strategy', () => {
    expect(buildKickoffStrategy(brief)).toContain('Stack base recomendado')
  })

  it('builds architecture and scaffold artifacts', () => {
    const artifacts = buildArchitectureArtifacts(brief)

    expect(artifacts.contracts?.length).toBeGreaterThan(0)
    expect(artifacts.scaffold?.some((file) => file.path === 'app/page.tsx')).toBe(true)
  })

  it('implements and validates the scaffold', () => {
    const architecture = buildArchitectureArtifacts(brief)
    const implemented = buildImplementedArtifacts(brief, architecture)
    const session: WorkflowSession = {
      id: 'session-1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      stage: 'implementation',
      artifacts: {
        brief,
        ...implemented,
      },
    }

    const report = buildValidationForSession(session)

    expect(report.valid).toBe(true)
    expect(buildReviewSummary(report, session)).toContain('READY_FOR_BUILD')
  })
})
