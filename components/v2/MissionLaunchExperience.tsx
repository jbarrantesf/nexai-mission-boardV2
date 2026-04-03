'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { AgentOfficeScene3D } from '@/components/v2/AgentOfficeScene3D'
import { MODEL_CATALOG } from '@/lib/v2/models'
import type {
  ArtifactBundle,
  ModelSelection,
  OfficeSceneState,
  StablePreview,
  WorkflowSession,
  WorkflowSessionEvent,
} from '@/lib/v2/types'

interface LaunchExperienceProps {
  idleOffice: OfficeSceneState
  sessions: WorkflowSession[]
  sessionEventsById: Record<string, WorkflowSessionEvent[]>
  previewHealthBySessionId: Record<string, boolean>
}

interface SessionResponse {
  ok: boolean
  session?: WorkflowSession
  sessions?: WorkflowSession[]
  error?: string
}

interface PreviewResponse {
  ok: boolean
  preview?: StablePreview | null
  session?: WorkflowSession
  error?: string
}

const defaultModel = MODEL_CATALOG.find((item) => item.id === 'claude-sonnet-4-5')
const ACTIVE_WINDOW_MS = 10 * 60 * 1000
const AGENT_ORDER = ['orbit', 'arch', 'back', 'front', 'sec', 'ux'] as const
const AGENT_LABELS: Record<(typeof AGENT_ORDER)[number], string> = {
  orbit: 'ORBIT',
  arch: 'ARCH',
  back: 'BACK',
  front: 'FRONT',
  sec: 'SEC',
  ux: 'UX',
}
const LIBRARY_VIEWS = ['all', 'active', 'pending', 'completed'] as const
type LibraryView = (typeof LIBRARY_VIEWS)[number]
const DETAIL_VIEWS = ['overview', 'documents', 'agents', 'links'] as const
type DetailView = (typeof DETAIL_VIEWS)[number]

function isCompletedSession(session: WorkflowSession) {
  const passedBuild = session.stage === 'review' && session.validation?.valid === true && session.artifacts.buildReport?.status === 'passed'
  const passedFunctionalQa = session.artifacts.functionalQa?.status === 'passed'

  return passedBuild && (passedFunctionalQa || typeof session.artifacts.functionalQa === 'undefined')
}

function isActiveSession(session: WorkflowSession) {
  return !isCompletedSession(session) && Date.now() - new Date(session.updatedAt).getTime() < ACTIVE_WINDOW_MS
}

function formatStage(stage: WorkflowSession['stage']) {
  switch (stage) {
    case 'kickoff':
      return 'Kickoff'
    case 'architecture':
      return 'Arquitectura'
    case 'implementation':
      return 'Implementacion'
    case 'review':
      return 'Review'
    default:
      return stage
  }
}

function formatTimestamp(value: string) {
  return new Intl.DateTimeFormat('es-CR', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

function statusTone(session: WorkflowSession) {
  if (isCompletedSession(session)) return 'text-[#8ad7cc] border-[#8ad7cc33] bg-[#8ad7cc12]'
  if (isActiveSession(session)) return 'text-[#c9ff9d] border-[#c9ff9d33] bg-[#c9ff9d12]'
  return 'text-[#e0b07e] border-[#c9714433] bg-[#c9714412]'
}

function statusLabel(session: WorkflowSession) {
  if (isCompletedSession(session)) return 'Completada'
  if (isActiveSession(session)) return `Activa · ${formatStage(session.stage)}`
  return `Por retomar · ${formatStage(session.stage)}`
}

function artifactLabels(artifacts: ArtifactBundle) {
  const labels: string[] = []
  if (artifacts.brief) labels.push('Brief')
  if (artifacts.strategy) labels.push('Strategy')
  if (artifacts.architecture) labels.push('Architecture')
  if (artifacts.security) labels.push('Security')
  if (artifacts.buildReport) labels.push('Build')
  if (artifacts.functionalQa) labels.push('Functional QA')
  if (artifacts.reviewNotes) labels.push('Review')
  if (artifacts.preview) labels.push('Preview')
  return labels
}

function summarizeAgentWork(events: WorkflowSessionEvent[]) {
  const latestByAgent = new Map<string, WorkflowSessionEvent>()

  for (const event of events) {
    if (!latestByAgent.has(event.agent)) {
      latestByAgent.set(event.agent, event)
    }
  }

  return AGENT_ORDER.map((agent) => {
    const event = latestByAgent.get(agent)
    return {
      agent,
      label: AGENT_LABELS[agent],
      title: event?.title ?? 'Sin actividad registrada',
      message: event?.message ?? 'Este agente no dejo un evento visible en esta mision.',
    }
  })
}

export function MissionLaunchExperience({
  idleOffice,
  sessions: initialSessions,
  sessionEventsById,
  previewHealthBySessionId: initialPreviewHealthBySessionId,
}: LaunchExperienceProps) {
  const router = useRouter()
  const [sessions, setSessions] = useState(initialSessions)
  const [previewHealthBySessionId, setPreviewHealthBySessionId] = useState(initialPreviewHealthBySessionId)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [libraryView, setLibraryView] = useState<LibraryView>('all')
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(initialSessions[0]?.id ?? null)
  const [detailView, setDetailView] = useState<DetailView>('overview')
  const [projectName, setProjectName] = useState('ProjectFlow')
  const [description, setDescription] = useState(
    'Plataforma SaaS para gestionar proyectos, tableros, listas y tareas con un equipo autonomo que construye una app lista para compilar y desplegar.'
  )
  const [objectivesText, setObjectivesText] = useState(
    'Autenticacion de usuarios\nTableros kanban con listas y tarjetas\nAsignacion de responsables y fechas limite\nDashboard de actividad\nAPI para listar y crear tareas'
  )
  const [selectedModelId, setSelectedModelId] = useState(defaultModel?.id ?? MODEL_CATALOG[0]?.id ?? '')

  const selectedModel = useMemo(
    () => MODEL_CATALOG.find((item) => item.id === selectedModelId) ?? MODEL_CATALOG[0],
    [selectedModelId]
  )

  const objectives = useMemo(
    () =>
      objectivesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    [objectivesText]
  )

  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [sessions]
  )

  const activeSessions = useMemo(
    () => sortedSessions.filter((session) => isActiveSession(session)),
    [sortedSessions]
  )

  const completedSessions = useMemo(
    () => sortedSessions.filter((session) => isCompletedSession(session)),
    [sortedSessions]
  )

  const pendingSessions = useMemo(
    () => sortedSessions.filter((session) => !isCompletedSession(session) && !isActiveSession(session)),
    [sortedSessions]
  )

  const librarySessions = useMemo(() => {
    switch (libraryView) {
      case 'active':
        return activeSessions
      case 'pending':
        return pendingSessions
      case 'completed':
        return completedSessions
      default:
        return sortedSessions
    }
  }, [activeSessions, completedSessions, libraryView, pendingSessions, sortedSessions])

  const selectedSession = useMemo(
    () => librarySessions.find((session) => session.id === selectedSessionId) ?? librarySessions[0],
    [librarySessions, selectedSessionId]
  )

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setModalOpen(false)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!librarySessions.length) {
      setSelectedSessionId(null)
      return
    }

    if (!selectedSessionId || !librarySessions.some((session) => session.id === selectedSessionId)) {
      setSelectedSessionId(librarySessions[0].id)
    }
  }, [librarySessions, selectedSessionId])

  function upsertSession(nextSession: WorkflowSession) {
    setSessions((current) => {
      const existing = current.find((session) => session.id === nextSession.id)
      if (!existing) {
        setSelectedSessionId(nextSession.id)
        return [nextSession, ...current]
      }

      return current.map((session) => (session.id === nextSession.id ? nextSession : session))
    })
  }

  useEffect(() => {
    setPreviewHealthBySessionId(initialPreviewHealthBySessionId)
  }, [initialPreviewHealthBySessionId])

  async function submitMission() {
    if (isSubmitting) return

    if (!projectName.trim() || !description.trim() || objectives.length === 0 || !selectedModel) {
      toast.error('Completa nombre, descripcion, objetivos y modelo antes de iniciar la mision.')
      return
    }

    setIsSubmitting(true)

    fetch('/api/v2/kickoff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: projectName.trim(),
        description: description.trim(),
        objectives,
        modelSelection: {
          provider: selectedModel.provider,
          model: selectedModel.model,
          label: selectedModel.label,
        } satisfies ModelSelection,
      }),
    })
      .then(async (response) => {
        const data = (await response.json()) as SessionResponse
        if (!response.ok || !data.ok || !data.session) {
          throw new Error(data.error ?? 'No se pudo abrir la mision.')
        }

        upsertSession(data.session)
        toast.success('ORBIT recibio el brief y ya abrio la mision.')
        setModalOpen(false)
        router.push(`/office/${data.session.id}`)
        router.refresh()
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : 'No se pudo abrir la mision.')
      })
      .finally(() => {
        setIsSubmitting(false)
      })
  }

  async function createPreview(sessionId: string) {
    setPreviewLoadingId(sessionId)

    try {
      const response = await fetch(`/api/v2/sessions/${sessionId}/preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      const data = (await response.json()) as PreviewResponse
      if (!response.ok || !data.ok || !data.preview || !data.session) {
        throw new Error(data.error ?? 'No se pudo crear la preview local.')
      }

      upsertSession(data.session)
      setPreviewHealthBySessionId((current) => ({ ...current, [sessionId]: true }))
      toast.success(`Preview lista en ${data.preview.url}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear la preview local.')
    } finally {
      setPreviewLoadingId(null)
    }
  }

  return (
    <main className="min-h-screen bg-[#02060b] text-[#f5efe6]">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_8%,rgba(67,118,255,0.16),transparent_16%),radial-gradient(circle_at_12%_25%,rgba(63,181,111,0.08),transparent_24%),radial-gradient(circle_at_88%_30%,rgba(231,138,45,0.08),transparent_24%),linear-gradient(180deg,#010307_0%,#02050c_45%,#07101a_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(circle_at_top,rgba(128,184,255,0.18),transparent_42%)]" />

      <header className="sticky top-0 z-30 border-b border-white/8 bg-[rgba(3,7,12,0.72)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#91d7ff]">NexAI Mission Control</p>
            <h1 className="mt-1 text-xl font-semibold md:text-2xl">Centro simple para ver apps, estados y documentos</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/orbit"
              className="rounded-full border border-white/12 bg-white/5 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.22em] text-white/78 transition hover:bg-white/10 hover:text-white"
            >
              ORBIT
            </Link>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="rounded-full border border-[#86dcff55] bg-[#8ad7cc] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#071118] transition hover:brightness-105"
            >
              Crear proyecto nuevo
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1680px] gap-5 px-4 py-6 md:px-6 md:py-8 xl:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="xl:sticky xl:top-[96px] xl:h-[calc(100vh-128px)] xl:overflow-hidden">
          <div className="flex h-full flex-col rounded-[1.8rem] border border-white/10 bg-[rgba(7,13,20,0.88)] p-4 shadow-[0_18px_48px_rgba(0,0,0,0.24)] backdrop-blur-xl">
            <div className="rounded-[1.4rem] border border-white/10 bg-[rgba(255,255,255,0.03)] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#8ad7cc]">Nueva misión</p>
              <p className="mt-2 text-sm leading-6 text-white/68">Crea una app nueva y deja que ORBIT coordine al equipo de agentes.</p>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="mt-4 w-full rounded-full bg-[#c97144] px-4 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-white transition hover:bg-[#df8254]"
              >
                Crear proyecto
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-[1.1rem] border border-white/10 bg-white/5 p-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/42">Activas</p>
                <p className="mt-2 text-xl font-semibold text-white">{activeSessions.length}</p>
              </div>
              <div className="rounded-[1.1rem] border border-white/10 bg-white/5 p-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/42">Retomar</p>
                <p className="mt-2 text-xl font-semibold text-white">{pendingSessions.length}</p>
              </div>
              <div className="rounded-[1.1rem] border border-white/10 bg-white/5 p-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/42">OK</p>
                <p className="mt-2 text-xl font-semibold text-white">{completedSessions.length}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {LIBRARY_VIEWS.map((view) => {
                const label =
                  view === 'all'
                    ? 'Todas'
                    : view === 'active'
                      ? 'Activas'
                      : view === 'pending'
                        ? 'Por retomar'
                        : 'Completadas'

                return (
                  <button
                    key={view}
                    type="button"
                    onClick={() => setLibraryView(view)}
                    className={`rounded-full px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] transition ${
                      libraryView === view
                        ? 'border border-[#8ad7cc55] bg-[#8ad7cc] text-[#071118]'
                        : 'border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
              <div className="grid gap-2">
                {librarySessions.length === 0 ? (
                  <div className="rounded-[1.2rem] border border-dashed border-white/10 bg-white/5 p-4 text-sm text-white/56">
                    No hay proyectos en esta vista todavía.
                  </div>
                ) : (
                  librarySessions.map((session) => (
                    <button
                      key={`nav-${session.id}`}
                      type="button"
                      onClick={() => {
                        setSelectedSessionId(session.id)
                        setDetailView('overview')
                      }}
                      className={`rounded-[1.2rem] border px-4 py-4 text-left transition ${
                        selectedSession?.id === session.id
                          ? 'border-[#8ad7cc55] bg-[#8ad7cc14]'
                          : 'border-white/8 bg-white/4 hover:bg-white/8'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{session.artifacts.brief?.projectName ?? session.id}</p>
                          <p className="mt-1 truncate font-mono text-[10px] uppercase tracking-[0.2em] text-white/38">{statusLabel(session)}</p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.18em] ${statusTone(session)}`}>
                          {isCompletedSession(session) ? 'OK' : isActiveSession(session) ? 'LIVE' : 'WAIT'}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-sm leading-6 text-white/56">
                        {session.artifacts.brief?.description ?? 'Sin descripción.'}
                      </p>
                      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-white/30">
                        {formatTimestamp(session.updatedAt)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </aside>

        <section className="min-w-0">
          {selectedSession ? (
            (() => {
              const session = selectedSession
              const artifacts = artifactLabels(session.artifacts)
              const preview = session.artifacts.preview
              const previewHealthy = preview ? previewHealthBySessionId[session.id] === true : false
              const eventSummary = summarizeAgentWork(sessionEventsById[session.id] ?? [])
              const documentationSections = [
                { label: 'Brief', value: session.artifacts.brief?.description },
                { label: 'Strategy', value: session.artifacts.strategy },
                { label: 'Architecture', value: session.artifacts.architecture },
                { label: 'Security', value: session.artifacts.security },
                { label: 'Review', value: session.artifacts.reviewNotes },
                { label: 'Build', value: session.artifacts.buildReport?.summary },
                { label: 'Functional QA', value: session.artifacts.functionalQa?.summary },
              ].filter((item) => Boolean(item.value))

              return (
                <article className="rounded-[1.8rem] border border-white/10 bg-[rgba(7,13,20,0.82)] p-5 shadow-[0_18px_48px_rgba(0,0,0,0.24)] md:p-6">
                  <div className="flex flex-col gap-5 border-b border-white/8 pb-5 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-2xl font-semibold text-white">{session.artifacts.brief?.projectName ?? session.id}</h2>
                        <span className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] ${statusTone(session)}`}>
                          {statusLabel(session)}
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.24em] text-white/40">{session.id}</p>
                      <p className="mt-3 max-w-3xl text-sm leading-6 text-white/66">
                        {session.artifacts.brief?.description ?? 'Sin descripción registrada.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link href={`/office/${session.id}`} className="rounded-full border border-white/12 bg-white/5 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/78 transition hover:bg-white/10 hover:text-white">
                        Ver progreso
                      </Link>
                      {preview && previewHealthy ? (
                        <a href={preview.url} target="_blank" rel="noreferrer" className="rounded-full bg-[#8ad7cc] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#071118] transition hover:brightness-105">
                          Abrir preview
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => createPreview(session.id)}
                          disabled={previewLoadingId === session.id}
                          className="rounded-full border border-white/12 bg-white/5 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/78 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                        >
                          {previewLoadingId === session.id ? 'Generando...' : preview ? 'Reactivar preview' : 'Generar preview'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2">
                    {DETAIL_VIEWS.map((view) => {
                      const label =
                        view === 'overview'
                          ? 'Resumen'
                          : view === 'documents'
                            ? 'Documentos'
                            : view === 'agents'
                              ? 'Agentes'
                              : 'Links'

                      return (
                        <button
                          key={view}
                          type="button"
                          onClick={() => setDetailView(view)}
                          className={`rounded-full px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] transition ${
                            detailView === view
                              ? 'border border-[#8ad7cc55] bg-[#8ad7cc] text-[#071118]'
                              : 'border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      )
                    })}
                  </div>

                  {detailView === 'overview' ? (
                    <div className="mt-6 grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
                      <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                            <p className="text-xs text-white/46">Build</p>
                            <p className="mt-2 text-base font-medium text-white">{session.artifacts.buildReport?.status ?? 'pendiente'}</p>
                            <p className="mt-1 text-sm text-white/54">{session.artifacts.buildReport?.summary ?? 'Aún no hay build report final.'}</p>
                          </div>
                          <div className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                            <p className="text-xs text-white/46">Functional QA</p>
                            <p className="mt-2 text-base font-medium text-white">{session.artifacts.functionalQa?.status ?? 'pendiente'}</p>
                            <p className="mt-1 text-sm text-white/54">{session.artifacts.functionalQa?.summary ?? 'Sin validación funcional todavía.'}</p>
                          </div>
                          <div className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                            <p className="text-xs text-white/46">Última actualización</p>
                            <p className="mt-2 text-base font-medium text-white">{formatTimestamp(session.updatedAt)}</p>
                            <p className="mt-1 text-sm text-white/54">Fase {formatStage(session.stage)}</p>
                          </div>
                          <div className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                            <p className="text-xs text-white/46">Preview</p>
                            {preview ? (
                              <a
                                href={preview.url}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-2 block break-all text-base font-medium text-[#8ad7cc] underline decoration-[#8ad7cc55] underline-offset-4 transition hover:text-white"
                              >
                                {preview.url}
                              </a>
                            ) : (
                              <p className="mt-2 break-all text-base font-medium text-white">sin preview</p>
                            )}
                            <p className="mt-1 text-sm text-white/54">
                              {preview ? (previewHealthy ? 'Preview local disponible.' : 'Preview guardada, pero el proceso local está apagado.') : 'Producción: pendiente de integración.'}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#91d7ff]">Documentos disponibles</p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            {artifacts.length > 0 ? (
                              artifacts.map((artifact) => (
                                <span key={`${session.id}-${artifact}`} className="rounded-full border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/72">
                                  {artifact}
                                </span>
                              ))
                            ) : (
                              <span className="text-sm text-white/50">Sin documentos visibles todavía.</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="overflow-hidden rounded-[1.4rem] border border-white/10 bg-[#02060b]">
                        <div className="h-[420px]">
                          <AgentOfficeScene3D office={idleOffice} isLive={false} />
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {detailView === 'documents' ? (
                    <div className="mt-6 grid gap-4 lg:grid-cols-2">
                      {documentationSections.length > 0 ? (
                        documentationSections.map((section) => (
                          <div key={`${session.id}-${section.label}`} className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#91d7ff]">{section.label}</p>
                            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-white/66">{String(section.value).slice(0, 1200)}</p>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-[1.2rem] border border-dashed border-white/10 bg-white/5 p-5 text-sm text-white/56">
                          Esta misión todavía no tiene documentación publicada.
                        </div>
                      )}
                    </div>
                  ) : null}

                  {detailView === 'agents' ? (
                    <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {eventSummary.map((item) => (
                        <div key={`${session.id}-${item.agent}`} className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#91d7ff]">{item.label}</p>
                          <p className="mt-2 text-sm font-medium text-white">{item.title}</p>
                          <p className="mt-2 text-sm leading-6 text-white/60">{item.message}</p>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {detailView === 'links' ? (
                    <div className="mt-6 grid gap-4 lg:grid-cols-2">
                      <div className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#91d7ff]">Navegación</p>
                        <div className="mt-4 grid gap-3">
                          <Link href={`/office/${session.id}`} className="rounded-[1rem] border border-white/10 bg-[rgba(255,255,255,0.03)] px-4 py-3 text-sm text-white/78 transition hover:bg-white/8">
                            Abrir Office y ver progreso
                          </Link>
                          <a href={`/api/v2/sessions/${session.id}/code`} className="rounded-[1rem] border border-white/10 bg-[rgba(255,255,255,0.03)] px-4 py-3 text-sm text-white/78 transition hover:bg-white/8">
                            Descargar código generado
                          </a>
                          <a href={`/api/v2/sessions/${session.id}`} className="rounded-[1rem] border border-white/10 bg-[rgba(255,255,255,0.03)] px-4 py-3 text-sm text-white/78 transition hover:bg-white/8">
                            Abrir JSON técnico de la misión
                          </a>
                        </div>
                      </div>

                      <div className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#91d7ff]">Enlaces</p>
                        <div className="mt-4 grid gap-3">
                          <div className="rounded-[1rem] border border-white/8 bg-[rgba(255,255,255,0.03)] p-3">
                            <p className="text-xs text-white/46">Preview local</p>
                            {preview ? (
                              <a
                                href={preview.url}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-1 block break-all text-sm text-[#8ad7cc] underline decoration-[#8ad7cc55] underline-offset-4 transition hover:text-white"
                              >
                                {preview.url}
                              </a>
                            ) : (
                              <p className="mt-1 break-all text-sm text-white">No creada todavía</p>
                            )}
                            <p className="mt-1 text-xs text-white/48">
                              {preview ? (previewHealthy ? 'Estado: online' : 'Estado: offline, necesita reactivarse') : 'Estado: sin preview'}
                            </p>
                          </div>
                          <div className="rounded-[1rem] border border-white/8 bg-[rgba(255,255,255,0.03)] p-3">
                            <p className="text-xs text-white/46">Repositorio / producción</p>
                            <p className="mt-1 text-sm text-white/56">Pendiente de integración con GitHub y Vercel.</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </article>
              )
            })()
          ) : (
            <div className="rounded-[1.8rem] border border-white/10 bg-[rgba(7,13,20,0.82)] p-6 text-sm text-white/62">
              Selecciona una app en el menú lateral para ver sus documentos, enlaces y resumen por agente.
            </div>
          )}
        </section>
      </div>
      {modalOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(2,5,11,0.74)] px-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-[1.8rem] border border-white/10 bg-[linear-gradient(180deg,rgba(7,13,20,0.95),rgba(10,18,28,0.96))] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.38)] md:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[#8ad7cc]">Nueva mision</p>
                <h2 className="mt-2 text-2xl font-semibold">Cuéntale a ORBIT qué app quieres construir</h2>
                <p className="mt-2 text-sm leading-6 text-white/62">
                  ORBIT convertirá tu brief en un plan, lo alineará con ARCH y luego activará al equipo para producir código compilable.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={isSubmitting}
                className="rounded-full border border-white/12 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/64 transition hover:bg-white/8 hover:text-white disabled:opacity-60"
              >
                Cerrar
              </button>
            </div>

            <div className="mt-6 grid gap-4">
              <label className="grid gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-white/52">Nombre del proyecto</span>
                <input
                  value={projectName}
                  onChange={(event) => setProjectName(event.target.value)}
                  className="rounded-[1.1rem] border border-white/10 bg-white/6 px-4 py-3 text-white outline-none transition focus:border-[#8ad7cc]"
                />
              </label>

              <label className="grid gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-white/52">Descripcion</span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className="min-h-28 rounded-[1.1rem] border border-white/10 bg-white/6 px-4 py-3 text-white outline-none transition focus:border-[#8ad7cc]"
                />
              </label>

              <label className="grid gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-white/52">Objetivos</span>
                <textarea
                  value={objectivesText}
                  onChange={(event) => setObjectivesText(event.target.value)}
                  className="min-h-32 rounded-[1.1rem] border border-white/10 bg-white/6 px-4 py-3 text-white outline-none transition focus:border-[#8ad7cc]"
                />
              </label>

              <label className="grid gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.24em] text-white/52">Modelo principal</span>
                <select
                  value={selectedModelId}
                  onChange={(event) => setSelectedModelId(event.target.value)}
                  className="rounded-[1.1rem] border border-white/10 bg-white/6 px-4 py-3 text-white outline-none transition focus:border-[#8ad7cc]"
                >
                  {MODEL_CATALOG.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.label} · {model.provider}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <p className="max-w-md text-xs leading-5 text-white/52">
                {isSubmitting
                  ? 'ORBIT ya esta recibiendo el brief. La mision puede tardar unos segundos mientras se crea la sesion y se abre la oficina.'
                  : 'Una vez creada la mision, ORBIT tomará el brief, coordinará al equipo y te llevará a la oficina para ver el trabajo en vivo.'}
              </p>
              <button
                type="button"
                onClick={submitMission}
                disabled={isSubmitting}
                className="rounded-full bg-[#8ad7cc] px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[#071118] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? 'Creando mision...' : 'Crear proyecto y abrir mision'}
              </button>
            </div>

            {isSubmitting ? (
              <div className="mt-4 rounded-[1.1rem] border border-[#8ad7cc33] bg-[#8ad7cc12] px-4 py-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#8ad7cc]">ORBIT activandose</p>
                <p className="mt-1 text-sm text-white/72">
                  Estamos creando la sesion y preparando la oficina para mostrar el trabajo del equipo.
                </p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </main>
  )
}
