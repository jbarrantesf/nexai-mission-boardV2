import type { FailurePatternMemory, WorkflowSession, WorkflowSessionEvent } from '@/lib/v2/types'

declare global {
  var __nexaiWorkflowSessions: Map<string, WorkflowSession> | undefined
  var __nexaiWorkflowEvents: Map<string, WorkflowSessionEvent[]> | undefined
  var __nexaiFailureMemory: Map<string, FailurePatternMemory> | undefined
}

function getSessionMap(): Map<string, WorkflowSession> {
  if (!globalThis.__nexaiWorkflowSessions) {
    globalThis.__nexaiWorkflowSessions = new Map<string, WorkflowSession>()
  }

  return globalThis.__nexaiWorkflowSessions
}

function getEventMap(): Map<string, WorkflowSessionEvent[]> {
  if (!globalThis.__nexaiWorkflowEvents) {
    globalThis.__nexaiWorkflowEvents = new Map<string, WorkflowSessionEvent[]>()
  }

  return globalThis.__nexaiWorkflowEvents
}

function getFailureMemoryMap(): Map<string, FailurePatternMemory> {
  if (!globalThis.__nexaiFailureMemory) {
    globalThis.__nexaiFailureMemory = new Map<string, FailurePatternMemory>()
  }

  return globalThis.__nexaiFailureMemory
}

export function createSession(session: WorkflowSession): WorkflowSession {
  const sessions = getSessionMap()
  sessions.set(session.id, session)
  return session
}

export function getSession(id: string): WorkflowSession | undefined {
  return getSessionMap().get(id)
}

export function updateSession(
  id: string,
  updater: (current: WorkflowSession) => WorkflowSession
): WorkflowSession | undefined {
  const sessions = getSessionMap()
  const current = sessions.get(id)

  if (!current) return undefined

  const next = updater(current)
  sessions.set(id, next)
  return next
}

export function listSessions(): WorkflowSession[] {
  return Array.from(getSessionMap().values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function appendSessionEvent(event: WorkflowSessionEvent): WorkflowSessionEvent {
  const events = getEventMap()
  const existing = events.get(event.sessionId) ?? []
  events.set(event.sessionId, [...existing, event].sort((a, b) => b.timestamp.localeCompare(a.timestamp)))
  return event
}

export function listSessionEvents(sessionId: string): WorkflowSessionEvent[] {
  return [...(getEventMap().get(sessionId) ?? [])].sort((a, b) => b.timestamp.localeCompare(a.timestamp))
}

export function upsertFailureMemory(memory: FailurePatternMemory): FailurePatternMemory {
  const map = getFailureMemoryMap()
  const current = map.get(memory.key)

  if (!current) {
    map.set(memory.key, memory)
    return memory
  }

  const next: FailurePatternMemory = {
    ...current,
    title: memory.title,
    summary: memory.summary,
    guidance: memory.guidance,
    lastSeenAt: memory.lastSeenAt,
    lastSessionId: memory.lastSessionId,
    sourceStage: memory.sourceStage,
    affectedAgent: memory.affectedAgent,
    occurrenceCount: current.occurrenceCount + 1,
  }

  map.set(memory.key, next)
  return next
}

export function listFailureMemories(limit = 10): FailurePatternMemory[] {
  return Array.from(getFailureMemoryMap().values())
    .sort((a, b) => {
      if (b.occurrenceCount !== a.occurrenceCount) {
        return b.occurrenceCount - a.occurrenceCount
      }

      return b.lastSeenAt.localeCompare(a.lastSeenAt)
    })
    .slice(0, limit)
}
