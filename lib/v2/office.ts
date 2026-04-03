import type {
  AgentHandoff,
  AgentWorkspaceState,
  ArtifactBundle,
  ArtifactType,
  OfficePhaseStatus,
  OfficeReplayStep,
  OfficeSceneState,
  WorkspaceArtifactDiff,
  WorkspaceArtifactSnapshot,
  WorkflowSession,
  WorkflowSessionEvent,
  WorkflowSessionStage,
  WorkflowV2AgentId,
} from '@/lib/v2/types'

const AGENT_LABELS: Record<
  WorkflowV2AgentId,
  { label: string; role: string; deskPosition: AgentWorkspaceState['deskPosition'] }
> = {
  orbit: {
    label: 'ORBIT',
    role: 'Director de orquestacion',
    deskPosition: { x: 0, y: 0, zone: 'center' },
  },
  arch: {
    label: 'ARCH',
    role: 'Arquitectura y contratos',
    deskPosition: { x: 0, y: -1, zone: 'north' },
  },
  back: {
    label: 'BACK',
    role: 'Backend y rutas',
    deskPosition: { x: 1, y: 0, zone: 'east' },
  },
  front: {
    label: 'FRONT',
    role: 'Interfaz y experiencia',
    deskPosition: { x: -1, y: 0, zone: 'west' },
  },
  sec: {
    label: 'SEC',
    role: 'Seguridad y riesgos',
    deskPosition: { x: 0, y: 1, zone: 'south' },
  },
  ux: {
    label: 'UX',
    role: 'Refinamiento de producto',
    deskPosition: { x: -1, y: 1, zone: 'south' },
  },
}

const PHASES: WorkflowSessionStage[] = ['kickoff', 'architecture', 'implementation', 'review']

const AGENT_INPUTS: Record<WorkflowV2AgentId, string[]> = {
  orbit: ['brief', 'session-history', 'validation-report'],
  arch: ['brief', 'strategy'],
  sec: ['architecture', 'contracts', 'scaffold'],
  back: ['architecture', 'contracts', 'scaffold', 'security'],
  front: ['architecture', 'contracts', 'scaffold'],
  ux: ['architecture', 'frontend-scaffold'],
}

const AGENT_OUTPUTS: Record<WorkflowV2AgentId, string[]> = {
  orbit: ['strategy', 'review', 'operational-memory'],
  arch: ['architecture', 'api-contract', 'scaffold'],
  sec: ['security'],
  back: ['implementation'],
  front: ['implementation'],
  ux: ['implementation'],
}

const AGENT_DEPENDENCIES: Record<WorkflowV2AgentId, WorkflowV2AgentId[]> = {
  orbit: [],
  arch: ['orbit'],
  sec: ['arch'],
  back: ['arch', 'sec'],
  front: ['arch', 'back'],
  ux: ['front'],
}

const AGENT_HANDOFF_TARGETS: Record<WorkflowV2AgentId, WorkflowV2AgentId[]> = {
  orbit: ['arch', 'back', 'front', 'sec', 'ux'],
  arch: ['sec', 'back', 'front', 'ux', 'orbit'],
  sec: ['back', 'front', 'orbit'],
  back: ['front', 'orbit'],
  front: ['ux', 'orbit'],
  ux: ['orbit'],
}

const AGENT_ARTIFACT_KEYS: Record<
  WorkflowV2AgentId,
  { inputs: Array<keyof ArtifactBundle>; outputs: Array<keyof ArtifactBundle> }
> = {
  orbit: {
    inputs: ['brief', 'buildReport', 'reviewNotes'],
    outputs: ['strategy', 'reviewNotes'],
  },
  arch: {
    inputs: ['brief', 'strategy'],
    outputs: ['architecture', 'contracts', 'scaffold'],
  },
  sec: {
    inputs: ['architecture', 'contracts', 'scaffold'],
    outputs: ['security'],
  },
  back: {
    inputs: ['architecture', 'contracts', 'scaffold', 'security'],
    outputs: ['scaffold', 'repairHistory'],
  },
  front: {
    inputs: ['architecture', 'contracts', 'scaffold'],
    outputs: ['scaffold', 'repairHistory'],
  },
  ux: {
    inputs: ['architecture', 'scaffold'],
    outputs: ['scaffold'],
  },
}

function buildIdleWorkspace(agent: WorkflowV2AgentId): AgentWorkspaceState {
  const meta = AGENT_LABELS[agent]
  const now = new Date().toISOString()

  return {
    agent,
    label: meta.label,
    role: meta.role,
    status: 'idle',
    stage: 'kickoff',
    currentTask:
      agent === 'orbit'
        ? 'Esperando un nuevo proyecto para abrir la mision.'
        : `Esperando que ${AGENT_DEPENDENCIES[agent][0]?.toUpperCase() ?? 'ORBIT'} entregue contexto.`,
    lastUpdateAt: now,
    lastEventTitle: agent === 'orbit' ? 'Mission theater en espera' : undefined,
    lastEventMessage:
      agent === 'orbit'
        ? 'Listo para recibir el brief del usuario y activar al equipo autonomo.'
        : undefined,
    inputs: AGENT_INPUTS[agent],
    outputs: AGENT_OUTPUTS[agent],
    dependsOn: AGENT_DEPENDENCIES[agent],
    handoffTargets: AGENT_HANDOFF_TARGETS[agent],
    inputDetails: [],
    outputDetails: [],
    artifactDiffs: [],
    deskPosition: meta.deskPosition,
  }
}

export function buildIdleOfficeScene(): OfficeSceneState {
  const now = new Date().toISOString()

  return {
    sessionId: 'idle-mission-theater',
    projectName: 'NexAI Mission Theater',
    projectSummary:
      'El equipo autonomo esta en espera. Crea un proyecto nuevo y ORBIT abrira la mision, guiara arquitectura, coordinara implementacion y validara el build local antes de cualquier preview.',
    currentStage: 'kickoff',
    phaseStatus: PHASES.map((stage) => ({
      stage,
      status: 'pending',
    })),
    activeAgent: 'orbit',
    workspaces: (Object.keys(AGENT_LABELS) as WorkflowV2AgentId[]).map((agent) => buildIdleWorkspace(agent)),
    handoffs: [],
    replayTimeline: [
      {
        id: 'idle-replay',
        timestamp: now,
        agent: 'orbit',
        stage: 'kickoff',
        title: 'Equipo en espera',
        message:
          'ORBIT esta listo para recibir el brief del usuario y abrir la siguiente mision autonoma.',
        level: 'info',
      },
    ],
    operationalNotes: [
      'Crea un proyecto nuevo para que ORBIT traduzca el brief a una mision ejecutable.',
      'La oficina mostrara handoffs reales, revisiones y build local antes de cualquier salida a preview o produccion.',
    ],
  }
}

function artifactPresence(artifacts: ArtifactBundle): Set<ArtifactType> {
  const present = new Set<ArtifactType>()

  if (artifacts.brief) present.add('brief')
  if (artifacts.strategy) present.add('strategy')
  if (artifacts.architecture) present.add('architecture')
  if (artifacts.contracts?.length) present.add('api-contract')
  if (artifacts.scaffold?.length) present.add('scaffold')
  if (artifacts.security) present.add('security')
  if (artifacts.repairHistory?.length || artifacts.scaffold?.length) present.add('implementation')
  if (artifacts.buildReport) present.add('build-report')
  if (artifacts.reviewNotes) present.add('review')

  return present
}

function statusFromEvent(
  agent: WorkflowV2AgentId,
  event?: WorkflowSessionEvent
): AgentWorkspaceState['status'] {
  if (!event) {
    return agent === 'orbit' ? 'queued' : 'idle'
  }

  if (event.level === 'error') return 'blocked'
  if (event.level === 'warning') return 'reviewing'

  const content = `${event.title} ${event.message}`.toLowerCase()

  if (content.includes('handoff') || content.includes('memoria aplicada')) return 'handoff'
  if (content.includes('review')) return event.level === 'success' ? 'complete' : 'reviewing'
  if (content.includes('arquitectura') || content.includes('estrategia')) return 'planning'
  if (content.includes('build local aprobado') || content.includes('implementado')) return 'complete'
  if (content.includes('auto-repair')) return 'generating'

  return event.level === 'success' ? 'complete' : 'generating'
}

function taskFromEvent(
  agent: WorkflowV2AgentId,
  event: WorkflowSessionEvent | undefined,
  session: WorkflowSession
): string {
  if (!event) {
    switch (agent) {
      case 'orbit':
        return 'Esperando brief para abrir la mision.'
      case 'arch':
        return 'Esperando estrategia y contratos base.'
      case 'sec':
        return 'Esperando arquitectura para revisar riesgos.'
      case 'back':
        return 'Esperando scaffold y contratos para implementar rutas.'
      case 'front':
        return 'Esperando backend para conectar la interfaz.'
      case 'ux':
        return 'Esperando una interfaz viva para refinar experiencia.'
    }
  }

  if (event.stage !== session.stage && event.level === 'success') {
    return `Entrego su ultima contribucion en ${event.stage}.`
  }

  return event.message
}

function lastEventForAgent(
  agent: WorkflowV2AgentId,
  events: WorkflowSessionEvent[]
): WorkflowSessionEvent | undefined {
  return [...events].reverse().find((event) => event.agent === agent)
}

function phaseStatus(currentStage: WorkflowSessionStage): OfficePhaseStatus[] {
  const currentIndex = PHASES.indexOf(currentStage)

  return PHASES.map((stage, index) => ({
    stage,
    status: index < currentIndex ? 'completed' : index === currentIndex ? 'active' : 'pending',
  }))
}

function inferHandoffs(events: WorkflowSessionEvent[]): AgentHandoff[] {
  const handoffs: AgentHandoff[] = []

  for (const event of events) {
    if (event.agent === 'orbit' && event.stage === 'kickoff' && event.level === 'success') {
      handoffs.push({
        id: `${event.id}-arch`,
        from: 'orbit',
        to: 'arch',
        stage: 'architecture',
        title: 'Mission brief -> ARCH',
        summary: 'ORBIT entrega direccion inicial y habilita arquitectura.',
        status: 'delivered',
        artifactTypes: ['brief', 'strategy'],
        timestamp: event.timestamp,
      })
    }

    if (event.agent === 'arch' && event.stage === 'architecture' && event.level === 'success') {
      handoffs.push(
        {
          id: `${event.id}-sec`,
          from: 'arch',
          to: 'sec',
          stage: 'implementation',
          title: 'Scaffold -> SEC',
          summary: 'SEC recibe arquitectura, contratos y scaffold para revisar riesgos.',
          status: 'delivered',
          artifactTypes: ['architecture', 'api-contract', 'scaffold'],
          timestamp: event.timestamp,
        },
        {
          id: `${event.id}-back`,
          from: 'arch',
          to: 'back',
          stage: 'implementation',
          title: 'Contracts -> BACK',
          summary: 'BACK recibe contratos y estructura materializable.',
          status: 'delivered',
          artifactTypes: ['architecture', 'api-contract', 'scaffold'],
          timestamp: event.timestamp,
        },
        {
          id: `${event.id}-front`,
          from: 'arch',
          to: 'front',
          stage: 'implementation',
          title: 'Scaffold -> FRONT',
          summary: 'FRONT recibe la base de pantalla y la forma del producto.',
          status: 'delivered',
          artifactTypes: ['architecture', 'api-contract', 'scaffold'],
          timestamp: event.timestamp,
        }
      )
    }

    if (event.agent === 'back' && event.stage === 'implementation' && event.level === 'success') {
      handoffs.push({
        id: `${event.id}-front-sync`,
        from: 'back',
        to: 'front',
        stage: 'implementation',
        title: 'Backend sync -> FRONT',
        summary: 'FRONT recibe rutas y payloads para conectarse al backend real.',
        status: 'delivered',
        artifactTypes: ['implementation'],
        timestamp: event.timestamp,
      })
    }

    if (event.agent === 'front' && event.stage === 'implementation' && event.level === 'success') {
      handoffs.push({
        id: `${event.id}-orbit-review`,
        from: 'front',
        to: 'orbit',
        stage: 'review',
        title: 'UI ready -> ORBIT',
        summary: 'ORBIT recibe la interfaz para validacion integral.',
        status: 'delivered',
        artifactTypes: ['implementation'],
        timestamp: event.timestamp,
      })
    }
  }

  return handoffs
}

function formatArtifactTitle(key: keyof ArtifactBundle): string {
  switch (key) {
    case 'brief':
      return 'Brief'
    case 'strategy':
      return 'Strategy'
    case 'architecture':
      return 'Architecture'
    case 'contracts':
      return 'API Contracts'
    case 'scaffold':
      return 'Scaffold'
    case 'security':
      return 'Security Review'
    case 'buildReport':
      return 'Build Report'
    case 'functionalQa':
      return 'Functional QA'
    case 'repairHistory':
      return 'Repair History'
    case 'reviewNotes':
      return 'Review Notes'
    case 'preview':
      return 'Stable Preview'
  }
}

function countLines(value: string): number {
  return value.split('\n').filter((line) => line.trim().length > 0).length
}

function summarizeArtifactValue(
  key: keyof ArtifactBundle,
  value: ArtifactBundle[keyof ArtifactBundle]
): WorkspaceArtifactSnapshot | undefined {
  if (typeof value === 'undefined') return undefined

  if (key === 'brief' && value && typeof value === 'object' && 'projectName' in value) {
    return {
      key,
      title: formatArtifactTitle(key),
      summary: `${value.projectName} · ${value.objectives.length} objetivos`,
      detail: value.description,
    }
  }

  if ((key === 'strategy' || key === 'architecture' || key === 'security' || key === 'reviewNotes') && typeof value === 'string') {
    return {
      key,
      title: formatArtifactTitle(key),
      summary: `${countLines(value)} lineas activas`,
      detail: value.slice(0, 220),
    }
  }

  if (key === 'contracts' && Array.isArray(value)) {
    const contracts = value as NonNullable<ArtifactBundle['contracts']>
    return {
      key,
      title: formatArtifactTitle(key),
      summary: `${contracts.length} contratos definidos`,
      detail: contracts.map((contract) => `${contract.method} ${contract.path}`).slice(0, 3).join(' · '),
    }
  }

  if (key === 'scaffold' && Array.isArray(value)) {
    const scaffold = value as NonNullable<ArtifactBundle['scaffold']>
    return {
      key,
      title: formatArtifactTitle(key),
      summary: `${scaffold.length} archivos materializados`,
      detail: scaffold.slice(0, 4).map((file) => file.path).join(' · '),
    }
  }

  if (key === 'buildReport' && value && typeof value === 'object' && 'status' in value) {
    const buildReport = value as NonNullable<ArtifactBundle['buildReport']>
    return {
      key,
      title: formatArtifactTitle(key),
      summary: `Build ${buildReport.status}`,
      detail: buildReport.summary,
    }
  }

  if (key === 'functionalQa' && value && typeof value === 'object' && 'status' in value) {
    const functionalQa = value as NonNullable<ArtifactBundle['functionalQa']>
    return {
      key,
      title: formatArtifactTitle(key),
      summary: `Functional QA ${functionalQa.status}`,
      detail: functionalQa.summary,
    }
  }

  if (key === 'repairHistory' && Array.isArray(value)) {
    const repairHistory = value as NonNullable<ArtifactBundle['repairHistory']>
    return {
      key,
      title: formatArtifactTitle(key),
      summary: `${repairHistory.length} iteraciones de auto-repair`,
      detail: repairHistory.slice(-1)[0]?.triggeredBy ?? 'Sin ultima iteracion registrada.',
    }
  }

  if (key === 'preview' && value && typeof value === 'object' && 'url' in value) {
    return {
      key,
      title: formatArtifactTitle(key),
      summary: `Preview ${value.status}`,
      detail: value.url,
    }
  }

  return {
    key,
    title: formatArtifactTitle(key),
    summary: 'Artefacto disponible',
  }
}

function buildWorkspaceArtifactDetails(
  agent: WorkflowV2AgentId,
  artifacts: ArtifactBundle
): { inputDetails: WorkspaceArtifactSnapshot[]; outputDetails: WorkspaceArtifactSnapshot[] } {
  const config = AGENT_ARTIFACT_KEYS[agent]
  const inputDetails = config.inputs
    .map((key) => summarizeArtifactValue(key, artifacts[key]))
    .filter((item): item is WorkspaceArtifactSnapshot => Boolean(item))
  const outputDetails = config.outputs
    .map((key) => summarizeArtifactValue(key, artifacts[key]))
    .filter((item): item is WorkspaceArtifactSnapshot => Boolean(item))

  return { inputDetails, outputDetails }
}

function buildArtifactDiffs(
  agent: WorkflowV2AgentId,
  artifacts: ArtifactBundle
): WorkspaceArtifactDiff[] {
  const diffs: WorkspaceArtifactDiff[] = []

  if (agent === 'orbit' && artifacts.brief && artifacts.strategy) {
    diffs.push({
      title: 'Brief -> Strategy',
      before: `${artifacts.brief.objectives.length} objetivos crudos`,
      after: `${countLines(artifacts.strategy)} lineas de direccion`,
      impact: 'ORBIT convirtio el brief en direccion operativa concreta para la mision.',
    })
  }

  if (agent === 'arch' && artifacts.strategy && artifacts.scaffold) {
    diffs.push({
      title: 'Strategy -> Scaffold',
      before: `${countLines(artifacts.strategy)} lineas estrategicas`,
      after: `${artifacts.scaffold.length} archivos materializados`,
      impact: 'ARCH bajo la estrategia a contratos y estructura ejecutable.',
    })
  }

  if (agent === 'back' && artifacts.contracts?.length && artifacts.scaffold?.length) {
    const apiFiles = artifacts.scaffold.filter((file) => file.path.includes('/api/')).length
    diffs.push({
      title: 'Contracts -> API Surface',
      before: `${artifacts.contracts.length} contratos recibidos`,
      after: `${apiFiles} archivos API dentro del scaffold`,
      impact: 'BACK conecto contratos a rutas y persistencia materializable.',
    })
  }

  if (agent === 'front' && artifacts.contracts?.length && artifacts.scaffold?.length) {
    const uiFiles = artifacts.scaffold.filter((file) => file.path.endsWith('page.tsx') || file.path.endsWith('layout.tsx')).length
    diffs.push({
      title: 'Contracts -> UI Surface',
      before: `${artifacts.contracts.length} contratos listos para consumir`,
      after: `${uiFiles} entrypoints visuales activos`,
      impact: 'FRONT convirtio contratos en puntos de contacto visibles para el usuario.',
    })
  }

  if (agent === 'sec' && artifacts.security && artifacts.buildReport) {
    diffs.push({
      title: 'Security Review -> Build Gate',
      before: `${countLines(artifacts.security)} lineas de hallazgos`,
      after: `Build ${artifacts.buildReport.status}`,
      impact: 'SEC dejo señales que sobreviven hasta la validacion final de la mision.',
    })
  }

  if (agent === 'ux' && artifacts.scaffold?.length) {
    diffs.push({
      title: 'Interface -> Experience',
      before: 'Scaffold funcional',
      after: `${artifacts.scaffold.length} archivos listos para refinamiento`,
      impact: 'UX toma una interfaz viva y la empuja hacia claridad y ritmo de producto.',
    })
  }

  return diffs
}

function buildReplayTimeline(
  events: WorkflowSessionEvent[],
  handoffs: AgentHandoff[]
): OfficeReplayStep[] {
  const handoffMap = new Map<string, WorkflowV2AgentId>()

  for (const handoff of handoffs) {
    handoffMap.set(`${handoff.from}-${handoff.stage}`, handoff.to)
  }

  return [...events]
    .sort((left, right) => new Date(left.timestamp).getTime() - new Date(right.timestamp).getTime())
    .map((event) => ({
      id: event.id,
      timestamp: event.timestamp,
      agent: event.agent,
      stage: event.stage,
      title: event.title,
      message: event.message,
      level: event.level,
      modelLabel: event.modelLabel,
      executionMode: event.executionMode,
      handoffTarget: handoffMap.get(`${event.agent}-${event.stage}`),
    }))
}

function operationalNotes(session: WorkflowSession, events: WorkflowSessionEvent[]): string[] {
  const notes: string[] = []
  const present = artifactPresence(session.artifacts)

  notes.push(`Artefactos vivos: ${Array.from(present).join(', ') || 'ninguno aun'}.`)

  if (session.validation) {
    notes.push(
      session.validation.valid
        ? `Validacion limpia sobre ${session.validation.fileCount} archivos.`
        : `Validacion con ${session.validation.issues.length} observaciones activas.`
    )
  }

  if (session.artifacts.buildReport) {
    notes.push(`Build local: ${session.artifacts.buildReport.status}. ${session.artifacts.buildReport.summary}`)
  }

  if (events.some((event) => event.title.toLowerCase().includes('auto-repair'))) {
    notes.push('La sesion ya paso por auto-reparacion; conviene mostrar repair history en la oficina avanzada.')
  }

  return notes
}

export function buildOfficeScene(
  session: WorkflowSession,
  events: WorkflowSessionEvent[]
): OfficeSceneState {
  const handoffs = inferHandoffs(events)
  const replayTimeline = buildReplayTimeline(events, handoffs)
  const workspaces = (Object.keys(AGENT_LABELS) as WorkflowV2AgentId[]).map((agent) => {
    const meta = AGENT_LABELS[agent]
    const lastEvent = lastEventForAgent(agent, events)
    const artifactDetails = buildWorkspaceArtifactDetails(agent, session.artifacts)

    return {
      agent,
      label: meta.label,
      role: meta.role,
      status: statusFromEvent(agent, lastEvent),
      stage: lastEvent?.stage ?? session.stage,
      currentTask: taskFromEvent(agent, lastEvent, session),
      lastUpdateAt: lastEvent?.timestamp ?? session.updatedAt,
      lastEventTitle: lastEvent?.title,
      lastEventMessage: lastEvent?.message,
      modelLabel: lastEvent?.modelLabel,
      executionMode: lastEvent?.executionMode,
      inputs: AGENT_INPUTS[agent],
      outputs: AGENT_OUTPUTS[agent],
      inputDetails: artifactDetails.inputDetails,
      outputDetails: artifactDetails.outputDetails,
      artifactDiffs: buildArtifactDiffs(agent, session.artifacts),
      dependsOn: AGENT_DEPENDENCIES[agent],
      handoffTargets: AGENT_HANDOFF_TARGETS[agent],
      deskPosition: meta.deskPosition,
    }
  })

  const activeAgent = [...workspaces].sort(
    (left, right) => new Date(right.lastUpdateAt).getTime() - new Date(left.lastUpdateAt).getTime()
  )[0]?.agent ?? 'orbit'

  return {
    sessionId: session.id,
    projectName: session.artifacts.brief?.projectName ?? session.id,
    projectSummary: session.artifacts.brief?.description ?? 'Sesion sin descripcion registrada.',
    currentStage: session.stage,
    phaseStatus: phaseStatus(session.stage),
    activeAgent,
    workspaces,
    handoffs,
    replayTimeline,
    operationalNotes: operationalNotes(session, events),
  }
}
