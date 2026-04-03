import {
  generateArchitectureNarrative,
  generateBackendImplementation,
  generateBackendRepair,
  generateFrontendImplementation,
  generateFrontendRepair,
  generateKickoffStrategy,
  generateReviewNarrative,
  generateSecurityNotes,
} from '@/lib/v2/llm'
import {
  createFailureMemory,
  formatFailureMemoriesForPrompt,
  summarizeFailurePattern,
} from '@/lib/v2/failure-memory'
import { runFunctionalQa } from '@/lib/v2/functional-qa'
import {
  buildArchitectureSpec,
  buildBackendImplementationFiles,
  buildContracts,
  buildFrontendImplementationFiles,
  buildInitialScaffold,
  buildKickoffStrategy,
  getPrimaryApiRoutePath,
  buildReviewNarrative as buildDeterministicReviewNarrative,
  buildReviewSummary,
  buildSecurityGuidance,
  buildValidationForSession,
  createSessionId,
} from '@/lib/v2/pipeline'
import {
  resolveAgentModelSelections,
  resolveModelForAgent,
  resolveModelSelection,
} from '@/lib/v2/models'
import { createWorkflowRepository, type WorkflowRepository } from '@/lib/v2/repository'
import { mergeScaffold } from '@/lib/v2/artifacts'
import { runLocalBuild } from '@/lib/v2/local-build'
import type {
  LocalBuildReport,
  LlmExecutionMode,
  ModelSelection,
  RepairIteration,
  ScaffoldFile,
  WorkflowSession,
  WorkflowSessionEvent,
  WorkflowV2ProjectBrief,
} from '@/lib/v2/types'

const MAX_AUTO_REPAIR_ATTEMPTS = 2

function nowIso(): string {
  return new Date().toISOString()
}

function createEventId(sessionId: string, stage: string, agent: string): string {
  return `${sessionId}-${stage}-${agent}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
}

async function logEvent(
  repository: WorkflowRepository,
  event: Omit<WorkflowSessionEvent, 'id' | 'timestamp'>
): Promise<void> {
  await repository.appendEvent({
    ...event,
    id: createEventId(event.sessionId, event.stage, event.agent),
    timestamp: nowIso(),
  })
}

function modelLabel(selection?: ModelSelection): string | undefined {
  return selection?.label
}

function buildSkippedReport(summary: string): LocalBuildReport {
  return {
    status: 'skipped',
    workspaceDir: '',
    startedAt: nowIso(),
    finishedAt: nowIso(),
    summary,
    checks: [],
  }
}

function mergeBuildIntoValidation(
  validation: NonNullable<WorkflowSession['validation']>,
  buildReport: LocalBuildReport
): NonNullable<WorkflowSession['validation']> {
  if (buildReport.status !== 'failed') {
    return validation
  }

  const failingCheck = buildReport.checks.find((check) => check.status === 'failed')

  return {
    ...validation,
    valid: false,
    issues: [
      ...validation.issues,
      {
        code: 'local-build-failed',
        severity: 'error',
        message: `${buildReport.summary}${failingCheck ? ` Comando: ${failingCheck.command}.` : ''}`,
        path: 'local-build',
      },
    ],
  }
}

function mergeFunctionalQaIntoValidation(
  validation: NonNullable<WorkflowSession['validation']>,
  functionalQa: NonNullable<WorkflowSession['artifacts']['functionalQa']>
): NonNullable<WorkflowSession['validation']> {
  if (functionalQa.status !== 'failed') {
    return validation
  }

  const failedChecks = functionalQa.checks.filter((check) => check.status === 'failed')

  return {
    ...validation,
    valid: false,
    issues: [
      ...validation.issues,
      {
        code: 'functional-qa-failed',
        severity: 'error',
        message: `${functionalQa.summary}${failedChecks.length ? ` Checks: ${failedChecks.map((check) => check.name).join(', ')}.` : ''}`,
        path: 'functional-qa',
      },
    ],
  }
}

function getFailureContext(buildReport: LocalBuildReport): string {
  return buildReport.checks
    .filter((check) => check.status === 'failed')
    .map((check) => [`[${check.name}] ${check.command}`, check.output ?? 'Sin output.'].join('\n'))
    .join('\n\n')
}

function inferRepairTargets(
  scaffold: ScaffoldFile[],
  buildReport: LocalBuildReport
): Array<'back' | 'front'> {
  const failedNames = new Set(buildReport.checks.filter((check) => check.status === 'failed').map((check) => check.name))
  const context = getFailureContext(buildReport)
  const targets = new Set<'back' | 'front'>()

  if (failedNames.has('smoke-root') || context.includes('app/page.tsx')) {
    targets.add('front')
  }

  const apiRoutePath = getPrimaryApiRoutePath(scaffold)
  if (
    failedNames.has('smoke-api-get') ||
    failedNames.has('smoke-api-post') ||
    context.includes(apiRoutePath) ||
    context.includes('lib/contract-data.ts')
  ) {
    targets.add('back')
  }

  if (failedNames.has('typecheck') || failedNames.has('build')) {
    if (!targets.size || context.includes('app/page.tsx')) targets.add('front')
    if (!targets.size || context.includes(apiRoutePath) || context.includes('lib/contract-data.ts')) targets.add('back')
  }

  if (!targets.size) {
    targets.add('front')
    targets.add('back')
  }

  return Array.from(targets)
}

function sameScaffold(a: ScaffoldFile[], b: ScaffoldFile[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

async function attemptAutoRepair(
  session: WorkflowSession,
  buildReport: LocalBuildReport,
  repository: WorkflowRepository,
  attemptNumber: number
): Promise<{ session: WorkflowSession; changed: boolean; targets: Array<'back' | 'front'>; changedFiles: string[] }> {
  const brief = session.artifacts.brief
  const scaffold = session.artifacts.scaffold

  if (!brief || !scaffold?.length) {
    return { session, changed: false, targets: [], changedFiles: [] }
  }

  const failureContext = getFailureContext(buildReport)
  const targets = inferRepairTargets(scaffold, buildReport)
  const apiRoutePath = getPrimaryApiRoutePath(scaffold, session.artifacts.contracts ?? [])
  const backendBaselineFiles = buildBackendImplementationFiles(
    brief,
    scaffold,
    session.artifacts.contracts ?? []
  )
  const frontendBaselineFile = buildFrontendImplementationFiles(brief)[0]
  const additions: ScaffoldFile[] = []

  for (const target of targets) {
    if (target === 'front' && frontendBaselineFile) {
      const currentPage =
        scaffold.find((file) => file.path === 'app/page.tsx')?.content ?? frontendBaselineFile.content
      const selection = resolveModelForAgent(
        'front',
        session.modelSelection ?? brief.modelSelection,
        session.agentModelSelections ?? brief.agentModelSelections
      )
      const repair = await generateFrontendRepair(
        brief,
        currentPage,
        failureContext,
        frontendBaselineFile.content,
        selection
      )

      additions.push({
        path: 'app/page.tsx',
        content: repair.text || frontendBaselineFile.content,
      })

      await logEvent(repository, {
        sessionId: session.id,
        stage: 'implementation',
        agent: 'front',
        level: 'info',
        title: `Auto-repair FRONT #${attemptNumber}`,
        message: 'FRONT intento corregir automaticamente el entrypoint principal usando errores reales.',
        modelLabel: modelLabel(selection),
        executionMode: repair.mode,
      })
    }

    if (target === 'back') {
      const selection = resolveModelForAgent(
        'back',
        session.modelSelection ?? brief.modelSelection,
        session.agentModelSelections ?? brief.agentModelSelections
      )
      const routeBaseline =
        backendBaselineFiles.find((file) => file.path === apiRoutePath)?.content ??
        scaffold.find((file) => file.path === apiRoutePath)?.content ??
        ''
      const currentRoute = scaffold.find((file) => file.path === apiRoutePath)?.content ?? routeBaseline
      const repair = await generateBackendRepair(
        brief,
        session.artifacts.contracts ?? [],
        currentRoute,
        failureContext,
        routeBaseline,
        selection
      )

      additions.push({
        path: apiRoutePath,
        content: repair.text || routeBaseline,
      })

      for (const baselineFile of backendBaselineFiles.filter((file) => file.path !== apiRoutePath)) {
        additions.push(baselineFile)
      }

      await logEvent(repository, {
        sessionId: session.id,
        stage: 'implementation',
        agent: 'back',
        level: 'info',
        title: `Auto-repair BACK #${attemptNumber}`,
        message: 'BACK intento corregir automaticamente rutas y servicios usando errores reales de build o smoke tests.',
        modelLabel: modelLabel(selection),
        executionMode: repair.mode,
      })
    }
  }

  const nextScaffold = mergeScaffold(scaffold, additions)
  if (sameScaffold(scaffold, nextScaffold)) {
    return { session, changed: false, targets, changedFiles: [] }
  }

  const changedFiles = nextScaffold
    .filter((file) => scaffold.find((current) => current.path === file.path)?.content !== file.content)
    .map((file) => file.path)

  const updated = await repository.updateSession(session.id, (current) => ({
    ...current,
    stage: 'implementation',
    updatedAt: nowIso(),
    artifacts: {
      ...current.artifacts,
      scaffold: nextScaffold,
    },
  }))

  return {
    session: updated ?? { ...session, artifacts: { ...session.artifacts, scaffold: nextScaffold } },
    changed: true,
    targets,
    changedFiles,
  }
}

export async function kickoffSession(
  brief: WorkflowV2ProjectBrief,
  repository?: WorkflowRepository
): Promise<{ repository: WorkflowRepository; session: WorkflowSession; llmMode: LlmExecutionMode }> {
  const resolvedRepository = repository ?? await createWorkflowRepository()
  const learnedMemories = await resolvedRepository.listFailureMemories(5)
  const modelSelection = resolveModelSelection(brief.modelSelection)
  const agentModelSelections = resolveAgentModelSelections(brief.agentModelSelections)
  const strategy = await generateKickoffStrategy(
    brief,
    buildKickoffStrategy(brief),
    formatFailureMemoriesForPrompt(learnedMemories),
    resolveModelForAgent('orbit', modelSelection, agentModelSelections)
  )
  const now = nowIso()

  const session: WorkflowSession = {
    id: createSessionId(brief),
    stage: 'kickoff',
    createdAt: now,
    updatedAt: now,
    llmMode: strategy.mode,
    modelSelection,
    agentModelSelections,
    agentExecutionModes: {
      orbit: strategy.mode,
    },
    artifacts: {
      brief: {
        ...brief,
        modelSelection,
        agentModelSelections,
      },
      strategy: strategy.text,
    },
  }

  await resolvedRepository.createSession(session)
  await logEvent(resolvedRepository, {
    sessionId: session.id,
    stage: 'kickoff',
    agent: 'orbit',
    level: 'success',
    title: 'Kickoff completado',
    message: `ORBIT genero la estrategia inicial para ${brief.projectName}.`,
    modelLabel: modelLabel(resolveModelForAgent('orbit', modelSelection, agentModelSelections)),
    executionMode: strategy.mode,
  })
  if (learnedMemories.length) {
    await logEvent(resolvedRepository, {
      sessionId: session.id,
      stage: 'kickoff',
      agent: 'orbit',
      level: 'info',
      title: 'Memoria operativa aplicada',
      message: `ORBIT arranco con ${learnedMemories.length} patrones de fallo recurrente para prevenir regresiones.`,
      modelLabel: modelLabel(resolveModelForAgent('orbit', modelSelection, agentModelSelections)),
      executionMode: strategy.mode,
    })
  }

  return { repository: resolvedRepository, session, llmMode: strategy.mode }
}

export async function advanceArchitecture(
  sessionId: string,
  repository?: WorkflowRepository
): Promise<{ repository: WorkflowRepository; session?: WorkflowSession; llmMode: LlmExecutionMode }> {
  const resolvedRepository = repository ?? await createWorkflowRepository()
  const session = await resolvedRepository.getSession(sessionId)
  if (!session?.artifacts.brief) {
    return { repository: resolvedRepository, session: undefined, llmMode: 'deterministic' }
  }
  const learnedMemories = await resolvedRepository.listFailureMemories(5)

  const archSelection = resolveModelForAgent(
    'arch',
    session.modelSelection ?? session.artifacts.brief.modelSelection,
    session.agentModelSelections ?? session.artifacts.brief.agentModelSelections
  )
  const contracts = buildContracts(session.artifacts.brief)
  const fallbackArchitecture = buildArchitectureSpec(session.artifacts.brief, contracts)
  const architecture = await generateArchitectureNarrative(
    session.artifacts.brief,
    contracts,
    fallbackArchitecture,
    formatFailureMemoriesForPrompt(learnedMemories),
    archSelection
  )
  const scaffold = buildInitialScaffold(session.artifacts.brief, contracts)

  const updated = await resolvedRepository.updateSession(sessionId, (current) => ({
    ...current,
    stage: 'architecture',
    updatedAt: nowIso(),
    llmMode: architecture.mode,
    modelSelection: current.modelSelection ?? architecture.modelSelection,
    agentModelSelections: current.agentModelSelections,
    agentExecutionModes: {
      ...current.agentExecutionModes,
      arch: architecture.mode,
    },
    artifacts: {
      ...current.artifacts,
      brief: current.artifacts.brief
        ? {
            ...current.artifacts.brief,
            modelSelection: current.modelSelection ?? architecture.modelSelection,
            agentModelSelections: current.agentModelSelections,
          }
        : current.artifacts.brief,
      architecture: architecture.text,
      contracts,
      scaffold,
    },
  }))

  if (updated) {
    await logEvent(resolvedRepository, {
      sessionId,
      stage: 'architecture',
      agent: 'arch',
      level: 'success',
      title: 'Arquitectura generada',
      message: `ARCH produjo arquitectura, contratos y scaffold base con ${contracts.length} contratos.`,
      modelLabel: modelLabel(archSelection),
      executionMode: architecture.mode,
    })
    if (learnedMemories.length) {
      await logEvent(resolvedRepository, {
        sessionId,
        stage: 'architecture',
        agent: 'arch',
        level: 'info',
        title: 'Memoria aplicada en arquitectura',
        message: `ARCH considero ${learnedMemories.length} patrones de fallo previo al definir el scaffold.`,
        modelLabel: modelLabel(archSelection),
        executionMode: architecture.mode,
      })
    }
  }

  return { repository: resolvedRepository, session: updated, llmMode: architecture.mode }
}

export async function advanceExecute(
  sessionId: string,
  repository?: WorkflowRepository
): Promise<{ repository: WorkflowRepository; session?: WorkflowSession }> {
  const resolvedRepository = repository ?? await createWorkflowRepository()
  const session = await resolvedRepository.getSession(sessionId)
  if (!session?.artifacts.brief || !session.artifacts.scaffold) {
    return { repository: resolvedRepository, session: undefined }
  }

  const backSelection = resolveModelForAgent(
    'back',
    session.modelSelection ?? session.artifacts.brief.modelSelection,
    session.agentModelSelections ?? session.artifacts.brief.agentModelSelections
  )
  const frontSelection = resolveModelForAgent(
    'front',
    session.modelSelection ?? session.artifacts.brief.modelSelection,
    session.agentModelSelections ?? session.artifacts.brief.agentModelSelections
  )
  const secSelection = resolveModelForAgent(
    'sec',
    session.modelSelection ?? session.artifacts.brief.modelSelection,
    session.agentModelSelections ?? session.artifacts.brief.agentModelSelections
  )

  const backendFallbackFiles = buildBackendImplementationFiles(
    session.artifacts.brief,
    session.artifacts.scaffold,
    session.artifacts.contracts ?? []
  )
  const frontendFallbackFiles = buildFrontendImplementationFiles(session.artifacts.brief)
  const securityFallback = buildSecurityGuidance(session.artifacts.brief)

  const backendResult = await generateBackendImplementation(
    session.artifacts.brief,
    session.artifacts.contracts ?? [],
    backendFallbackFiles[0]?.content ?? '',
    backSelection
  )
  const frontendResult = await generateFrontendImplementation(
    session.artifacts.brief,
    frontendFallbackFiles[0]?.content ?? '',
    frontSelection
  )
  const securityResult = await generateSecurityNotes(
    session.artifacts.brief,
    securityFallback,
    secSelection
  )

  const backendFiles = backendResult.mode === 'deterministic'
    ? backendFallbackFiles
    : [
        { ...backendFallbackFiles[0], content: backendResult.text || backendFallbackFiles[0].content },
        ...(backendFallbackFiles[1] ? [backendFallbackFiles[1]] : []),
      ]
  const frontendFiles = frontendResult.mode === 'deterministic'
    ? frontendFallbackFiles
    : [{ ...frontendFallbackFiles[0], content: frontendResult.text || frontendFallbackFiles[0].content }]

  const implemented = mergeScaffold(
    mergeScaffold(session.artifacts.scaffold, backendFiles),
    frontendFiles
  )
  const updated = await resolvedRepository.updateSession(sessionId, (current) => ({
    ...current,
    stage: 'implementation',
    updatedAt: nowIso(),
    agentExecutionModes: {
      ...current.agentExecutionModes,
      back: backendResult.mode,
      front: frontendResult.mode,
      sec: securityResult.mode,
    },
    artifacts: {
      ...current.artifacts,
      scaffold: implemented,
      security: securityResult.text,
    },
  }))

  if (updated) {
    const implementationSummary = [
      `BACK=${backendResult.mode}`,
      `FRONT=${frontendResult.mode}`,
      `SEC=${securityResult.mode}`,
    ].join(' · ')

    await Promise.all([
      logEvent(resolvedRepository, {
        sessionId,
        stage: 'implementation',
        agent: 'back',
        level: 'success',
        title: 'Backend implementado',
        message: `BACK actualizo artefactos backend. ${implementationSummary}.`,
        modelLabel: modelLabel(backSelection),
        executionMode: backendResult.mode,
      }),
      logEvent(resolvedRepository, {
        sessionId,
        stage: 'implementation',
        agent: 'front',
        level: 'success',
        title: 'Frontend implementado',
        message: 'FRONT genero la capa de interfaz conectada al scaffold actual.',
        modelLabel: modelLabel(frontSelection),
        executionMode: frontendResult.mode,
      }),
      logEvent(resolvedRepository, {
        sessionId,
        stage: 'implementation',
        agent: 'sec',
        level: 'info',
        title: 'Revision de seguridad emitida',
        message: 'SEC agrego notas y mitigaciones sobre el scaffold implementado.',
        modelLabel: modelLabel(secSelection),
        executionMode: securityResult.mode,
      }),
    ])
  }

  return { repository: resolvedRepository, session: updated }
}

export async function advanceReview(
  sessionId: string,
  repository?: WorkflowRepository
): Promise<{ repository: WorkflowRepository; session?: WorkflowSession }> {
  const resolvedRepository = repository ?? await createWorkflowRepository()
  let session = await resolvedRepository.getSession(sessionId)
  if (!session) {
    return { repository: resolvedRepository, session: undefined }
  }

  const orbitSelection = resolveModelForAgent(
    'orbit',
    session.modelSelection ?? session.artifacts.brief?.modelSelection,
    session.agentModelSelections ?? session.artifacts.brief?.agentModelSelections
  )
  let validation = buildValidationForSession(session)
  let buildReport = session.artifacts.scaffold?.length
    ? validation.valid
      ? await runLocalBuild(sessionId, session.artifacts.scaffold)
      : buildSkippedReport('El build local se omitio porque la validacion automatica ya detecto errores.')
    : buildSkippedReport('No hay scaffold disponible para ejecutar build local.')

  for (let attempt = 1; attempt <= MAX_AUTO_REPAIR_ATTEMPTS; attempt += 1) {
    if (!session.artifacts.brief || !session.artifacts.scaffold?.length) break
    if (buildReport.status !== 'failed') break

    await logEvent(resolvedRepository, {
      sessionId,
      stage: 'implementation',
      agent: 'orbit',
      level: 'warning',
      title: `Auto-repair loop #${attempt}`,
      message: `ORBIT detecto fallos reales y disparo una iteracion de auto-reparacion ${attempt}/${MAX_AUTO_REPAIR_ATTEMPTS}.`,
      modelLabel: modelLabel(orbitSelection),
      executionMode: 'deterministic',
    })

    const attemptStartedAt = nowIso()
    const failureContext = getFailureContext(buildReport) || 'Build or smoke failure'
    const repairResult = await attemptAutoRepair(session, buildReport, resolvedRepository, attempt)
    if (!repairResult.changed) {
      await logEvent(resolvedRepository, {
        sessionId,
        stage: 'implementation',
        agent: 'orbit',
        level: 'warning',
        title: `Auto-repair sin cambios #${attempt}`,
        message: 'No se detectaron cambios efectivos en el scaffold durante esta iteracion.',
        modelLabel: modelLabel(orbitSelection),
        executionMode: 'deterministic',
      })
      break
    }

    session = repairResult.session
    validation = buildValidationForSession(session)
    buildReport = validation.valid
      ? await runLocalBuild(sessionId, session.artifacts.scaffold ?? [])
      : buildSkippedReport('El build local se omitio porque la validacion automatica sigue detectando errores.')

    const orbitVerdict: RepairIteration['orbitVerdict'] =
      buildReport.status === 'passed' ? 'approved' : 'needs_more_fixes'
    const iteration: RepairIteration = {
      attempt,
      triggeredBy: failureContext,
      targets: repairResult.targets,
      changedFiles: repairResult.changedFiles,
      startedAt: attemptStartedAt,
      finishedAt: nowIso(),
      buildReport,
      orbitVerdict,
    }

    const sessionAfterIteration = await resolvedRepository.updateSession(session.id, (current) => ({
      ...current,
      updatedAt: nowIso(),
      artifacts: {
        ...current.artifacts,
        buildReport,
        repairHistory: [...(current.artifacts.repairHistory ?? []), iteration],
      },
    }))

    if (sessionAfterIteration) {
      session = sessionAfterIteration
    }

    await logEvent(resolvedRepository, {
      sessionId,
      stage: 'review',
      agent: 'orbit',
      level: orbitVerdict === 'approved' ? 'success' : 'warning',
      title: `ORBIT recheck #${attempt}`,
      message:
        orbitVerdict === 'approved'
          ? `ORBIT aprobo la iteracion ${attempt} tras ${repairResult.changedFiles.length} cambios.`
          : `ORBIT marco que la iteracion ${attempt} aun necesita mas fixes.`,
      modelLabel: modelLabel(orbitSelection),
      executionMode: session.agentExecutionModes?.orbit ?? 'deterministic',
    })
  }

  if (buildReport.status === 'failed') {
    const failureMemory = createFailureMemory(session, buildReport)
    if (failureMemory) {
      const storedMemory = await resolvedRepository.upsertFailureMemory(failureMemory)
      const memorySummary = summarizeFailurePattern(buildReport)

      await logEvent(resolvedRepository, {
        sessionId,
        stage: 'review',
        agent: storedMemory.affectedAgent,
        level: 'warning',
        title: 'Memoria de fallo actualizada',
        message: `${memorySummary.title}. Ocurrencias acumuladas: ${storedMemory.occurrenceCount}.`,
        executionMode: session.agentExecutionModes?.orbit ?? 'deterministic',
      })
    }
  }

  let functionalQa = session.artifacts.functionalQa
  let preview = session.artifacts.preview
  let finalValidation = mergeBuildIntoValidation(validation, buildReport)

  if (buildReport.status === 'passed') {
    const functionalQaResult = await runFunctionalQa(session)
    functionalQa = functionalQaResult.report
    preview = functionalQaResult.preview
    finalValidation = mergeFunctionalQaIntoValidation(finalValidation, functionalQa)
  }

  const fallbackReview = buildDeterministicReviewNarrative(finalValidation, session)
  const reviewNarrative = session.artifacts.brief
    ? await generateReviewNarrative(
        session.artifacts.brief,
        session.artifacts.scaffold ?? [],
        buildReviewSummary(finalValidation, session),
        fallbackReview,
        orbitSelection
      )
    : { mode: 'deterministic' as LlmExecutionMode, text: fallbackReview, modelSelection: orbitSelection }
  const updated = await resolvedRepository.updateSession(sessionId, (current) => ({
    ...current,
    stage: 'review',
    updatedAt: nowIso(),
    validation: finalValidation,
    agentExecutionModes: {
      ...current.agentExecutionModes,
      orbit: reviewNarrative.mode,
    },
    artifacts: {
      ...current.artifacts,
      buildReport,
      functionalQa,
      preview,
      reviewNotes: reviewNarrative.text,
    },
  }))

  if (updated) {
    await Promise.all([
      logEvent(resolvedRepository, {
        sessionId,
        stage: 'review',
        agent: 'orbit',
        level: finalValidation.valid ? 'success' : 'warning',
        title: finalValidation.valid ? 'Review aprobada' : 'Review con observaciones',
        message: finalValidation.valid
          ? `ORBIT cerro review con ${finalValidation.fileCount} archivos y sin issues.`
          : `ORBIT detecto ${finalValidation.issues.length} issues en ${finalValidation.fileCount} archivos.`,
        modelLabel: modelLabel(orbitSelection),
        executionMode: reviewNarrative.mode,
      }),
      logEvent(resolvedRepository, {
        sessionId,
        stage: 'review',
        agent: 'orbit',
        level:
          buildReport.status === 'passed'
            ? 'success'
            : buildReport.status === 'failed'
              ? 'error'
              : 'warning',
        title:
          buildReport.status === 'passed'
            ? 'Build local aprobado'
            : buildReport.status === 'failed'
              ? 'Build local fallido'
              : 'Build local omitido',
        message: buildReport.summary,
      }),
      ...(functionalQa
        ? [
            logEvent(resolvedRepository, {
              sessionId,
              stage: 'review',
              agent: 'orbit',
              level: functionalQa.status === 'passed' ? 'success' : functionalQa.status === 'failed' ? 'error' : 'warning',
              title:
                functionalQa.status === 'passed'
                  ? 'Functional QA aprobada'
                  : functionalQa.status === 'failed'
                    ? 'Functional QA fallida'
                    : 'Functional QA omitida',
              message: functionalQa.summary,
            }),
          ]
        : []),
    ])
  }

  return { repository: resolvedRepository, session: updated }
}

export async function runFullWorkflow(
  brief: WorkflowV2ProjectBrief,
  repository?: WorkflowRepository
): Promise<{ repository: WorkflowRepository; session?: WorkflowSession }> {
  const resolvedRepository = repository ?? await createWorkflowRepository()
  const kickoff = await kickoffSession(brief, resolvedRepository)
  const architecture = await advanceArchitecture(kickoff.session.id, resolvedRepository)
  if (!architecture.session) return { repository: resolvedRepository, session: undefined }
  const execution = await advanceExecute(architecture.session.id, resolvedRepository)
  if (!execution.session) return { repository: resolvedRepository, session: undefined }
  const review = await advanceReview(execution.session.id, resolvedRepository)
  return { repository: resolvedRepository, session: review.session }
}
