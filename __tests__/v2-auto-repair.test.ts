import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildArchitectureArtifacts, buildImplementedArtifacts } from '@/lib/v2/pipeline'
import type {
  FailurePatternMemory,
  LocalBuildReport,
  WorkflowSession,
  WorkflowSessionEvent,
  WorkflowV2ProjectBrief,
} from '@/lib/v2/types'
import type { WorkflowRepository } from '@/lib/v2/repository'

const runLocalBuildMock = vi.fn<
  (sessionId: string, files: WorkflowSession['artifacts']['scaffold']) => Promise<LocalBuildReport>
>()

vi.mock('@/lib/v2/local-build', () => ({
  runLocalBuild: runLocalBuildMock,
}))

const brief: WorkflowV2ProjectBrief = {
  projectName: 'Repair Flow',
  description: 'Verificar auto-reparacion durante review.',
  objectives: ['romper scaffold', 'detectar error', 'autoreparar'],
}

function createRepository(session: WorkflowSession): WorkflowRepository & { events: WorkflowSessionEvent[] } {
  let current = session
  const events: WorkflowSessionEvent[] = []

  return {
    mode: 'memory',
    events,
    async createSession(next) {
      current = next
      return current
    },
    async getSession(id) {
      return id === current.id ? current : undefined
    },
    async updateSession(id, updater) {
      if (id !== current.id) return undefined
      current = updater(current)
      return current
    },
    async listSessions() {
      return [current]
    },
    async appendEvent(event) {
      events.push(event)
      return event
    },
    async listEvents(sessionId) {
      return events.filter((event) => event.sessionId === sessionId)
    },
    async upsertFailureMemory(memory: FailurePatternMemory) {
      return memory
    },
    async listFailureMemories() {
      return []
    },
  }
}

describe('v2 auto repair', () => {
  beforeEach(() => {
    runLocalBuildMock.mockReset()
  })

  it('repairs a broken frontend scaffold during review', async () => {
    const architecture = buildArchitectureArtifacts(brief)
    const implemented = buildImplementedArtifacts(brief, architecture)
    const brokenScaffold = (implemented.scaffold ?? []).map((file) =>
      file.path === 'app/page.tsx'
        ? {
            ...file,
            content: file.content
              .replace(brief.projectName, '{brief.projectName}')
              .replace(brief.description, '{brief.description}'),
          }
        : file
    )

    const session: WorkflowSession = {
      id: 'repair-session',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      stage: 'implementation',
      artifacts: {
        brief,
        ...implemented,
        scaffold: brokenScaffold,
      },
    }

    const firstFailure: LocalBuildReport = {
      status: 'failed',
      workspaceDir: '/tmp/repair-session',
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

    const successReport: LocalBuildReport = {
      status: 'passed',
      workspaceDir: '/tmp/repair-session',
      smokeBaseUrl: 'http://127.0.0.1:4010',
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      summary: 'Instalacion, typecheck, next build y smoke tests HTTP pasaron localmente.',
      checks: [
        { name: 'install', status: 'passed', command: 'npm install', durationMs: 1000 },
        { name: 'typecheck', status: 'passed', command: 'npx tsc --noEmit', durationMs: 1000 },
        { name: 'build', status: 'passed', command: 'npm run build', durationMs: 1000 },
        { name: 'start', status: 'passed', command: 'npm run start', durationMs: 1000 },
        { name: 'smoke-root', status: 'passed', command: 'GET /', durationMs: 1000 },
        { name: 'smoke-api-get', status: 'passed', command: 'GET /api/repair_flow', durationMs: 1000 },
        { name: 'smoke-api-post', status: 'passed', command: 'POST /api/repair_flow', durationMs: 1000 },
      ],
    }

    runLocalBuildMock.mockImplementation(async (_sessionId, files) => {
      const pageFile = files?.find((file) => file.path === 'app/page.tsx')
      if (pageFile?.content.includes('{brief.projectName}')) {
        return firstFailure
      }

      return successReport
    })

    const repository = createRepository(session)
    const { advanceReview } = await import('@/lib/v2/workflow')
    const result = await advanceReview(session.id, repository)

    expect(result.session?.validation?.valid).toBe(true)
    expect(result.session?.artifacts.buildReport?.status).toBe('passed')
    expect(result.session?.artifacts.repairHistory).toHaveLength(1)
    expect(result.session?.artifacts.repairHistory?.[0]?.targets).toContain('front')
    expect(result.session?.artifacts.repairHistory?.[0]?.orbitVerdict).toBe('approved')
    expect(result.session?.artifacts.scaffold?.find((file) => file.path === 'app/page.tsx')?.content).not.toContain('{brief.projectName}')
    expect(repository.events.some((event) => event.title.includes('Auto-repair loop'))).toBe(true)
    expect(repository.events.some((event) => event.title.includes('Auto-repair FRONT'))).toBe(true)
    expect(repository.events.some((event) => event.title.includes('ORBIT recheck'))).toBe(true)
  })
})
