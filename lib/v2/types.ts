export type WorkflowV2AgentId = 'orbit' | 'arch' | 'sec' | 'back' | 'front' | 'ux'
export type ModelProvider = 'anthropic' | 'openai'
export type LlmExecutionMode = ModelProvider | 'deterministic'

export interface ModelOption {
  id: string
  label: string
  provider: ModelProvider
  model: string
  description: string
}

export interface ModelSelection {
  provider: ModelProvider
  model: string
  label: string
}

export interface StablePreview {
  projectSlug: string
  sessionId: string
  port: number
  url: string
  directory: string
  status: 'running' | 'starting'
  lastMaterializedAt: string
}

export interface FunctionalQaCheck {
  name: string
  status: 'passed' | 'failed' | 'skipped'
  detail: string
}

export interface FunctionalQaReport {
  status: 'passed' | 'failed' | 'skipped'
  summary: string
  startedAt: string
  finishedAt: string
  previewUrl?: string
  checks: FunctionalQaCheck[]
}

export type AgentModelSelections = Partial<Record<WorkflowV2AgentId, ModelSelection>>

export type ArtifactType =
  | 'brief'
  | 'strategy'
  | 'architecture'
  | 'api-contract'
  | 'scaffold'
  | 'security'
  | 'implementation'
  | 'build-report'
  | 'review'

export interface WorkflowV2ProjectBrief {
  projectName: string
  description: string
  objectives: string[]
  constraints?: string[]
  clientName?: string
  additionalContext?: string
  modelSelection?: ModelSelection
  agentModelSelections?: AgentModelSelections
}

export interface ScaffoldFile {
  path: string
  content: string
}

export interface ApiContract {
  name: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  path: string
  auth: 'public' | 'session' | 'service'
  requestShape?: string
  responseShape?: string
  notes?: string
}

export interface WorkflowArtifact {
  id: string
  type: ArtifactType
  title: string
  owner: WorkflowV2AgentId
  description: string
}

export interface PhaseDefinition {
  id: string
  name: string
  owner: WorkflowV2AgentId
  goal: string
  outputs: ArtifactType[]
}

export interface WorkflowBlueprint {
  name: string
  phases: PhaseDefinition[]
  artifactTypes: WorkflowArtifact[]
}

export interface ArtifactBundle {
  brief?: WorkflowV2ProjectBrief
  strategy?: string
  architecture?: string
  contracts?: ApiContract[]
  scaffold?: ScaffoldFile[]
  security?: string
  buildReport?: LocalBuildReport
  functionalQa?: FunctionalQaReport
  repairHistory?: RepairIteration[]
  reviewNotes?: string
  preview?: StablePreview
}

export interface ValidationIssue {
  code:
    | 'missing-package-json'
    | 'missing-layout'
    | 'missing-page'
    | 'missing-local-import'
    | 'missing-package'
    | 'local-build-failed'
    | 'functional-qa-failed'
    | 'placeholder-entrypoint'
    | 'placeholder-file'
  severity: 'error' | 'warning'
  message: string
  path?: string
}

export interface ValidationReport {
  valid: boolean
  issues: ValidationIssue[]
  fileCount: number
  placeholderFiles: string[]
}

export interface LocalBuildCheck {
  name: 'install' | 'typecheck' | 'build' | 'start' | 'smoke-root' | 'smoke-api-get' | 'smoke-api-post'
  status: 'passed' | 'failed' | 'skipped'
  command: string
  durationMs: number
  output?: string
}

export interface LocalBuildReport {
  status: 'passed' | 'failed' | 'skipped'
  workspaceDir: string
  smokeBaseUrl?: string
  startedAt: string
  finishedAt: string
  summary: string
  checks: LocalBuildCheck[]
}

export interface RepairIteration {
  attempt: number
  triggeredBy: string
  targets: Array<'back' | 'front'>
  changedFiles: string[]
  startedAt: string
  finishedAt: string
  buildReport: LocalBuildReport
  orbitVerdict: 'approved' | 'needs_more_fixes'
}

export interface FailurePatternMemory {
  key: string
  title: string
  summary: string
  guidance: string
  firstSeenAt: string
  lastSeenAt: string
  occurrenceCount: number
  sourceStage: WorkflowSessionStage
  affectedAgent: 'orbit' | 'back' | 'front'
  lastSessionId: string
}

export type WorkflowEventLevel = 'info' | 'success' | 'warning' | 'error'

export type AgentWorkspaceStatus =
  | 'idle'
  | 'queued'
  | 'reading'
  | 'planning'
  | 'generating'
  | 'reviewing'
  | 'handoff'
  | 'blocked'
  | 'complete'

export interface WorkflowSessionEvent {
  id: string
  sessionId: string
  timestamp: string
  stage: WorkflowSessionStage
  agent: WorkflowV2AgentId
  level: WorkflowEventLevel
  title: string
  message: string
  modelLabel?: string
  executionMode?: LlmExecutionMode
}

export interface AgentWorkspaceState {
  agent: WorkflowV2AgentId
  label: string
  role: string
  status: AgentWorkspaceStatus
  stage: WorkflowSessionStage
  currentTask: string
  lastUpdateAt: string
  lastEventTitle?: string
  lastEventMessage?: string
  modelLabel?: string
  executionMode?: LlmExecutionMode
  inputs: string[]
  outputs: string[]
  dependsOn: WorkflowV2AgentId[]
  handoffTargets: WorkflowV2AgentId[]
  inputDetails: WorkspaceArtifactSnapshot[]
  outputDetails: WorkspaceArtifactSnapshot[]
  artifactDiffs: WorkspaceArtifactDiff[]
  deskPosition: {
    x: number
    y: number
    zone: 'center' | 'north' | 'east' | 'south' | 'west'
  }
}

export interface WorkspaceArtifactSnapshot {
  key: string
  title: string
  summary: string
  detail?: string
}

export interface WorkspaceArtifactDiff {
  title: string
  before: string
  after: string
  impact: string
}

export interface AgentHandoff {
  id: string
  from: WorkflowV2AgentId
  to: WorkflowV2AgentId
  stage: WorkflowSessionStage
  title: string
  summary: string
  status: 'queued' | 'delivered'
  artifactTypes: ArtifactType[]
  timestamp: string
}

export interface OfficePhaseStatus {
  stage: WorkflowSessionStage
  status: 'pending' | 'active' | 'completed'
}

export interface OfficeSceneState {
  sessionId: string
  projectName: string
  projectSummary: string
  currentStage: WorkflowSessionStage
  phaseStatus: OfficePhaseStatus[]
  activeAgent: WorkflowV2AgentId
  workspaces: AgentWorkspaceState[]
  handoffs: AgentHandoff[]
  replayTimeline: OfficeReplayStep[]
  operationalNotes: string[]
}

export interface OfficeReplayStep {
  id: string
  timestamp: string
  agent: WorkflowV2AgentId
  stage: WorkflowSessionStage
  title: string
  message: string
  level: WorkflowEventLevel
  modelLabel?: string
  executionMode?: LlmExecutionMode
  handoffTarget?: WorkflowV2AgentId
}

export type WorkflowSessionStage =
  | 'kickoff'
  | 'architecture'
  | 'implementation'
  | 'review'

export interface WorkflowSession {
  id: string
  stage: WorkflowSessionStage
  createdAt: string
  updatedAt: string
  artifacts: ArtifactBundle
  validation?: ValidationReport
  llmMode?: LlmExecutionMode
  modelSelection?: ModelSelection
  agentModelSelections?: AgentModelSelections
  agentExecutionModes?: Partial<Record<WorkflowV2AgentId, LlmExecutionMode>>
}

export type OrbitAccessScope = 'local' | 'github' | 'supabase' | 'vercel'
export type OrbitAccessLevel = 'observe' | 'execute-safe' | 'execute-sensitive'
export type OrbitCapabilityStatus = 'ready' | 'partial' | 'unavailable'

export interface OrbitPermissionRule {
  scope: OrbitAccessScope
  label: string
  level: OrbitAccessLevel
  status: OrbitCapabilityStatus
  summary: string
  allowedActions: string[]
  approvalRequiredActions: string[]
  blockers: string[]
}

export interface OrbitCommandCapability {
  scope: OrbitAccessScope
  label: string
  status: OrbitCapabilityStatus
  summary: string
  details: string[]
}

export interface OrbitMonitoredProject {
  sessionId: string
  projectName: string
  stage: WorkflowSessionStage
  status: 'active' | 'pending' | 'completed'
  previewStatus: 'online' | 'offline' | 'none'
  previewUrl?: string
  updatedAt: string
}

export interface OrbitCommandCenterState {
  updatedAt: string
  operatingMode: 'supervised-autonomous'
  permissions: OrbitPermissionRule[]
  capabilities: OrbitCommandCapability[]
  guardrails: string[]
  projects: OrbitMonitoredProject[]
}
