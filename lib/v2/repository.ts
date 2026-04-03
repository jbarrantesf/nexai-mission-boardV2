import { hasSupabaseConfig } from '@/lib/env'
import { createServiceClient, isSupabaseReady } from '@/lib/supabase/server'
import {
  appendSessionEvent,
  createSession,
  getSession,
  listFailureMemories,
  listSessionEvents,
  listSessions,
  upsertFailureMemory,
  updateSession,
} from '@/lib/v2/store'
import type {
  ArtifactBundle,
  FailurePatternMemory,
  ValidationReport,
  WorkflowSession,
  WorkflowSessionEvent,
} from '@/lib/v2/types'

interface SessionRow {
  id: string
  stage: WorkflowSession['stage']
  artifacts: ArtifactBundle
  validation: ValidationReport | null
  llm_mode: WorkflowSession['llmMode'] | null
  model_selection: WorkflowSession['modelSelection'] | null
  agent_model_selections: WorkflowSession['agentModelSelections'] | null
  agent_execution_modes: WorkflowSession['agentExecutionModes'] | null
  created_at: string
  updated_at: string
}

interface ArtifactRow {
  session_id: string
  artifact_key: keyof ArtifactBundle
  artifact_type: string
  owner: string
  payload: unknown
  updated_at: string
}

interface EventRow {
  id: string
  session_id: string
  timestamp: string
  stage: WorkflowSession['stage']
  agent: WorkflowSessionEvent['agent']
  level: WorkflowSessionEvent['level']
  title: string
  message: string
  model_label: string | null
  execution_mode: WorkflowSessionEvent['executionMode'] | null
}

interface FailureMemoryRow {
  key: string
  title: string
  summary: string
  guidance: string
  first_seen_at: string
  last_seen_at: string
  occurrence_count: number
  source_stage: WorkflowSession['stage']
  affected_agent: FailurePatternMemory['affectedAgent']
  last_session_id: string
}

export interface WorkflowRepository {
  mode: 'memory' | 'supabase'
  createSession(session: WorkflowSession): Promise<WorkflowSession>
  getSession(id: string): Promise<WorkflowSession | undefined>
  updateSession(
    id: string,
    updater: (current: WorkflowSession) => WorkflowSession
  ): Promise<WorkflowSession | undefined>
  listSessions(): Promise<WorkflowSession[]>
  appendEvent(event: WorkflowSessionEvent): Promise<WorkflowSessionEvent>
  listEvents(sessionId: string): Promise<WorkflowSessionEvent[]>
  upsertFailureMemory(memory: FailurePatternMemory): Promise<FailurePatternMemory>
  listFailureMemories(limit?: number): Promise<FailurePatternMemory[]>
}

const ARTIFACT_META: Record<keyof ArtifactBundle, { type: string; owner: string }> = {
  brief: { type: 'brief', owner: 'orbit' },
  strategy: { type: 'strategy', owner: 'orbit' },
  architecture: { type: 'architecture', owner: 'arch' },
  contracts: { type: 'api-contract', owner: 'arch' },
  scaffold: { type: 'scaffold', owner: 'arch' },
  security: { type: 'security', owner: 'sec' },
  buildReport: { type: 'build-report', owner: 'orbit' },
  functionalQa: { type: 'review', owner: 'orbit' },
  repairHistory: { type: 'implementation', owner: 'orbit' },
  reviewNotes: { type: 'review', owner: 'orbit' },
  preview: { type: 'review', owner: 'orbit' },
}

function toSession(row: SessionRow): WorkflowSession {
  return {
    id: row.id,
    stage: row.stage,
    artifacts: row.artifacts,
    validation: row.validation ?? undefined,
    llmMode: row.llm_mode ?? undefined,
    modelSelection: row.model_selection ?? undefined,
    agentModelSelections: row.agent_model_selections ?? undefined,
    agentExecutionModes: row.agent_execution_modes ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function buildArtifactRows(session: WorkflowSession): ArtifactRow[] {
  const rows: ArtifactRow[] = []
  const entries = Object.entries(session.artifacts) as Array<[keyof ArtifactBundle, ArtifactBundle[keyof ArtifactBundle]]>

  for (const [key, value] of entries) {
    if (typeof value === 'undefined') continue

    rows.push({
      session_id: session.id,
      artifact_key: key,
      artifact_type: ARTIFACT_META[key].type,
      owner: ARTIFACT_META[key].owner,
      payload: value,
      updated_at: session.updatedAt,
    })
  }

  return rows
}

function createMemoryRepository(): WorkflowRepository {
  return {
    mode: 'memory',
    async createSession(session) {
      return createSession(session)
    },
    async getSession(id) {
      return getSession(id)
    },
    async updateSession(id, updater) {
      return updateSession(id, updater)
    },
    async listSessions() {
      return listSessions()
    },
    async appendEvent(event) {
      return appendSessionEvent(event)
    },
    async listEvents(sessionId) {
      return listSessionEvents(sessionId)
    },
    async upsertFailureMemory(memory) {
      return upsertFailureMemory(memory)
    },
    async listFailureMemories(limit) {
      return listFailureMemories(limit)
    },
  }
}

function toEvent(row: EventRow): WorkflowSessionEvent {
  return {
    id: row.id,
    sessionId: row.session_id,
    timestamp: row.timestamp,
    stage: row.stage,
    agent: row.agent,
    level: row.level,
    title: row.title,
    message: row.message,
    modelLabel: row.model_label ?? undefined,
    executionMode: row.execution_mode ?? undefined,
  }
}

function createSupabaseRepository(): WorkflowRepository {
  const supabase = createServiceClient()

  async function persistArtifacts(session: WorkflowSession): Promise<void> {
    await supabase.from('workflow_v2_artifacts').delete().eq('session_id', session.id)

    const rows = buildArtifactRows(session)
    if (rows.length === 0) return

    const { error } = await supabase.from('workflow_v2_artifacts').insert(rows)
    if (error) throw error
  }

  return {
    mode: 'supabase',
    async createSession(session) {
      const row: SessionRow = {
        id: session.id,
        stage: session.stage,
        artifacts: session.artifacts,
        validation: session.validation ?? null,
        llm_mode: session.llmMode ?? null,
        model_selection: session.modelSelection ?? null,
        agent_model_selections: session.agentModelSelections ?? null,
        agent_execution_modes: session.agentExecutionModes ?? null,
        created_at: session.createdAt,
        updated_at: session.updatedAt,
      }

      const { error } = await supabase.from('workflow_v2_sessions').insert(row)
      if (error) throw error

      await persistArtifacts(session)
      return session
    },
    async getSession(id) {
      const { data, error } = await supabase
        .from('workflow_v2_sessions')
        .select('id, stage, artifacts, validation, llm_mode, model_selection, agent_model_selections, agent_execution_modes, created_at, updated_at')
        .eq('id', id)
        .single()

      if (error) {
        if (error.code === 'PGRST116') return undefined
        throw error
      }

      return data ? toSession(data as SessionRow) : undefined
    },
    async updateSession(id, updater) {
      const current = await this.getSession(id)
      if (!current) return undefined

      const next = updater(current)
      const row: SessionRow = {
        id: next.id,
        stage: next.stage,
        artifacts: next.artifacts,
        validation: next.validation ?? null,
        llm_mode: next.llmMode ?? null,
        model_selection: next.modelSelection ?? null,
        agent_model_selections: next.agentModelSelections ?? null,
        agent_execution_modes: next.agentExecutionModes ?? null,
        created_at: next.createdAt,
        updated_at: next.updatedAt,
      }

      const { error } = await supabase
        .from('workflow_v2_sessions')
        .update(row)
        .eq('id', id)

      if (error) throw error

      await persistArtifacts(next)
      return next
    },
    async listSessions() {
      const { data, error } = await supabase
        .from('workflow_v2_sessions')
        .select('id, stage, artifacts, validation, llm_mode, model_selection, agent_model_selections, agent_execution_modes, created_at, updated_at')
        .order('updated_at', { ascending: false })

      if (error) throw error

      return (data ?? []).map((row) => toSession(row as SessionRow))
    },
    async appendEvent(event) {
      const row: EventRow = {
        id: event.id,
        session_id: event.sessionId,
        timestamp: event.timestamp,
        stage: event.stage,
        agent: event.agent,
        level: event.level,
        title: event.title,
        message: event.message,
        model_label: event.modelLabel ?? null,
        execution_mode: event.executionMode ?? null,
      }

      const { error } = await supabase.from('workflow_v2_events').insert(row)
      if (error) throw error

      return event
    },
    async listEvents(sessionId) {
      const { data, error } = await supabase
        .from('workflow_v2_events')
        .select('id, session_id, timestamp, stage, agent, level, title, message, model_label, execution_mode')
        .eq('session_id', sessionId)
        .order('timestamp', { ascending: false })

      if (error) throw error

      return (data ?? []).map((row) => toEvent(row as EventRow))
    },
    async upsertFailureMemory(memory) {
      const row: FailureMemoryRow = {
        key: memory.key,
        title: memory.title,
        summary: memory.summary,
        guidance: memory.guidance,
        first_seen_at: memory.firstSeenAt,
        last_seen_at: memory.lastSeenAt,
        occurrence_count: memory.occurrenceCount,
        source_stage: memory.sourceStage,
        affected_agent: memory.affectedAgent,
        last_session_id: memory.lastSessionId,
      }

      const { error } = await supabase.from('workflow_v2_failure_memory').upsert(row)
      if (error) throw error

      return memory
    },
    async listFailureMemories(limit = 10) {
      const { data, error } = await supabase
        .from('workflow_v2_failure_memory')
        .select('key, title, summary, guidance, first_seen_at, last_seen_at, occurrence_count, source_stage, affected_agent, last_session_id')
        .order('occurrence_count', { ascending: false })
        .order('last_seen_at', { ascending: false })
        .limit(limit)

      if (error) throw error

      return (data ?? []).map((row) => ({
        key: (row as FailureMemoryRow).key,
        title: (row as FailureMemoryRow).title,
        summary: (row as FailureMemoryRow).summary,
        guidance: (row as FailureMemoryRow).guidance,
        firstSeenAt: (row as FailureMemoryRow).first_seen_at,
        lastSeenAt: (row as FailureMemoryRow).last_seen_at,
        occurrenceCount: (row as FailureMemoryRow).occurrence_count,
        sourceStage: (row as FailureMemoryRow).source_stage,
        affectedAgent: (row as FailureMemoryRow).affected_agent,
        lastSessionId: (row as FailureMemoryRow).last_session_id,
      }))
    },
  }
}

export async function createWorkflowRepository(): Promise<WorkflowRepository> {
  if (hasSupabaseConfig() && await isSupabaseReady()) {
    return createSupabaseRepository()
  }

  return createMemoryRepository()
}
