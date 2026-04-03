'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { CONFIGURABLE_AGENTS, MODEL_CATALOG } from '@/lib/v2/models'
import type {
  AgentModelSelections,
  FailurePatternMemory,
  StablePreview,
  WorkflowSession,
  WorkflowSessionEvent,
  WorkflowV2AgentId,
} from '@/lib/v2/types'
import type { RuntimeCapabilities } from '@/lib/v2/capabilities'

interface SessionResponse {
  ok: boolean
  repositoryMode?: 'memory' | 'supabase'
  llmMode?: 'anthropic' | 'deterministic'
  sessions?: WorkflowSession[]
  session?: WorkflowSession
  error?: string
}

interface CapabilitiesResponse {
  ok: boolean
  capabilities?: RuntimeCapabilities
  error?: string
}

interface EventsResponse {
  ok: boolean
  events?: WorkflowSessionEvent[]
  error?: string
}

interface MemoryResponse {
  ok: boolean
  memories?: FailurePatternMemory[]
  error?: string
}

interface PreviewResponse {
  ok: boolean
  preview?: StablePreview | null
  session?: WorkflowSession
  error?: string
}

type ProgressPhase = 'kickoff' | 'architecture' | 'execute' | 'review'
type ReviewSection = 'overview' | 'strategy' | 'architecture' | 'build'

interface ProgressState {
  current: ProgressPhase | null
  completed: ProgressPhase[]
}

interface KickoffPayload {
  projectName: string
  description: string
  objectives: string[]
  modelSelection: {
    provider: 'anthropic' | 'openai'
    model: string
    label: string
  }
  agentModelSelections: AgentModelSelections
}

const initialPayload: KickoffPayload = {
  projectName: 'AI Docs Hub',
  description: 'Gestiona y analiza documentos empresariales con contratos estructurados.',
  objectives: [
    'Crear una sesion v2 con brief claro',
    'Generar arquitectura y scaffold',
    'Validar el flujo completo antes de build',
  ],
  modelSelection: {
    provider: 'anthropic',
    model: 'claude-sonnet-4-5',
    label: 'Claude Sonnet 4.5',
  },
  agentModelSelections: {
    orbit: {
      provider: 'openai',
      model: 'gpt-5.4',
      label: 'GPT-5.4',
    },
    arch: {
      provider: 'anthropic',
      model: 'claude-opus-4-1',
      label: 'Claude Opus 4.1',
    },
  },
}

const actionConfig = [
  { label: 'Kickoff', path: '/api/v2/kickoff' },
  { label: 'Architecture', path: '/api/v2/architecture' },
  { label: 'Execute', path: '/api/v2/execute' },
  { label: 'Review', path: '/api/v2/review' },
] as const

export default function OrchestratorWorkbench() {
  const [payload, setPayload] = useState<KickoffPayload>(initialPayload)
  const [sessions, setSessions] = useState<WorkflowSession[]>([])
  const [selectedSessionId, setSelectedSessionId] = useState<string>('')
  const [repositoryMode, setRepositoryMode] = useState<'memory' | 'supabase'>('memory')
  const [capabilities, setCapabilities] = useState<RuntimeCapabilities | null>(null)
  const [events, setEvents] = useState<WorkflowSessionEvent[]>([])
  const [memories, setMemories] = useState<FailurePatternMemory[]>([])
  const [pendingAction, setPendingAction] = useState<string | null>(null)
  const [progress, setProgress] = useState<ProgressState>({ current: null, completed: [] })
  const [reviewSection, setReviewSection] = useState<ReviewSection>('overview')
  const [isPending, startTransition] = useTransition()

  const selectedSession = useMemo(
    () => sessions.find((session) => session.id === selectedSessionId),
    [selectedSessionId, sessions]
  )

  async function loadSessions(preferredSessionId?: string) {
    const response = await fetch('/api/v2/sessions', { cache: 'no-store' })
    const data = (await response.json()) as SessionResponse

    if (!response.ok || !data.ok) {
      throw new Error(data.error ?? 'No se pudieron cargar las sesiones.')
    }

    const nextSessions = data.sessions ?? []
    setSessions(nextSessions)
    if (data.repositoryMode) setRepositoryMode(data.repositoryMode)

    const nextSelected =
      preferredSessionId && nextSessions.some((session) => session.id === preferredSessionId)
        ? preferredSessionId
        : nextSessions[0]?.id ?? ''

    setSelectedSessionId(nextSelected)
  }

  async function loadEvents(sessionId: string) {
    if (!sessionId) {
      setEvents([])
      return
    }

    const response = await fetch(`/api/v2/sessions/${sessionId}/events`, { cache: 'no-store' })
    const data = (await response.json()) as EventsResponse

    if (!response.ok || !data.ok) {
      throw new Error(data.error ?? 'No se pudieron cargar los eventos.')
    }

    setEvents(data.events ?? [])
  }

  async function loadFailureMemories() {
    const response = await fetch('/api/v2/memory', { cache: 'no-store' })
    const data = (await response.json()) as MemoryResponse

    if (!response.ok || !data.ok) {
      throw new Error(data.error ?? 'No se pudo cargar la memoria operativa.')
    }

    setMemories(data.memories ?? [])
  }

  useEffect(() => {
    loadSessions().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Error cargando sesiones.'
      toast.error(message)
    })

    fetch('/api/v2/capabilities', { cache: 'no-store' })
      .then((response) => response.json() as Promise<CapabilitiesResponse>)
      .then((data) => {
        if (data.ok && data.capabilities) {
          setCapabilities(data.capabilities)
        }
      })
      .catch(() => {
        // non-fatal
      })

    loadFailureMemories().catch(() => {
      setMemories([])
    })
  }, [])

  useEffect(() => {
    loadEvents(selectedSessionId).catch(() => {
      setEvents([])
    })
  }, [selectedSessionId])

  useEffect(() => {
    setReviewSection('overview')
  }, [selectedSessionId])

  function modelAvailability(optionId: string) {
    return capabilities?.models.find((model) => model.id === optionId)
  }

  async function runKickoff() {
    const response = await fetch('/api/v2/kickoff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const data = (await response.json()) as SessionResponse
    if (!response.ok || !data.ok || !data.session) {
      throw new Error(data.error ?? 'Kickoff fallido.')
    }

    setRepositoryMode(data.repositoryMode ?? repositoryMode)
    await loadSessions(data.session.id)
    await loadFailureMemories()
    toast.success(`Sesion creada: ${data.session.id}`)
  }

  async function runAction(path: string) {
    if (!selectedSessionId) {
      toast.error('Selecciona una sesion primero.')
      return
    }

    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: selectedSessionId }),
    })

    const data = (await response.json()) as SessionResponse
    if (!response.ok || !data.ok || !data.session) {
      throw new Error(data.error ?? `Accion fallida en ${path}.`)
    }

    setRepositoryMode(data.repositoryMode ?? repositoryMode)
    await loadSessions(data.session.id)
    await loadFailureMemories()
    toast.success(`${path.split('/').pop()} completado.`)
  }

  async function runFullWorkflowStepByStep() {
    const phases: Array<{ phase: ProgressPhase; path?: string }> = [
      { phase: 'kickoff' },
      { phase: 'architecture', path: '/api/v2/architecture' },
      { phase: 'execute', path: '/api/v2/execute' },
      { phase: 'review', path: '/api/v2/review' },
    ]

    let sessionId = ''

    for (const item of phases) {
      setProgress((current) => ({ ...current, current: item.phase }))

      if (item.phase === 'kickoff') {
        const response = await fetch('/api/v2/kickoff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })

        const data = (await response.json()) as SessionResponse
        if (!response.ok || !data.ok || !data.session) {
          throw new Error(data.error ?? 'Kickoff fallido.')
        }

        sessionId = data.session.id
        setRepositoryMode(data.repositoryMode ?? repositoryMode)
        await loadSessions(sessionId)
        await loadFailureMemories()
      } else {
        if (!sessionId) {
          throw new Error('No se pudo continuar el pipeline porque falta la sesion de kickoff.')
        }

        const response = await fetch(item.path!, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        })

        const data = (await response.json()) as SessionResponse
        if (!response.ok || !data.ok || !data.session) {
          throw new Error(data.error ?? `Fallo en fase ${item.phase}.`)
        }

        setRepositoryMode(data.repositoryMode ?? repositoryMode)
        await loadSessions(sessionId)
        await loadEvents(sessionId)
        await loadFailureMemories()
      }

      setProgress((current) => ({
        current: item.phase,
        completed: current.completed.includes(item.phase)
          ? current.completed
          : [...current.completed, item.phase],
      }))
    }

    if (sessionId) {
      await loadSessions(sessionId)
      await loadEvents(sessionId)
    }

    toast.success(`Workflow completo listo: ${sessionId}`)
  }

  function handleObjectivesChange(value: string) {
    const objectives = value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    setPayload((current) => ({ ...current, objectives }))
  }

  function handleModelChange(value: string) {
    const option = MODEL_CATALOG.find((item) => item.id === value)
    if (!option) return

    setPayload((current) => ({
      ...current,
      modelSelection: {
        provider: option.provider,
        model: option.model,
        label: option.label,
      },
    }))
  }

  function handleAgentModelChange(agentId: WorkflowV2AgentId, value: string) {
    const option = MODEL_CATALOG.find((item) => item.id === value)

    setPayload((current) => {
      if (!option) {
        const nextSelections = { ...current.agentModelSelections }
        delete nextSelections[agentId]
        return {
          ...current,
          agentModelSelections: nextSelections,
        }
      }

      return {
        ...current,
        agentModelSelections: {
          ...current.agentModelSelections,
          [agentId]: {
            provider: option.provider,
            model: option.model,
            label: option.label,
          },
        },
      }
    })
  }

  function submitKickoff() {
    setPendingAction('Crear sesion')
    setProgress({ current: 'kickoff', completed: [] })
    startTransition(() => {
      runKickoff().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Error ejecutando kickoff.'
        toast.error(message)
      }).finally(() => {
        setProgress({ current: null, completed: ['kickoff'] })
        setPendingAction(null)
      })
    })
  }

  function submitRunFullWorkflow() {
    setPendingAction('Run full pipeline')
    setProgress({ current: 'kickoff', completed: [] })
    startTransition(() => {
      runFullWorkflowStepByStep().catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Error ejecutando workflow completo.'
        toast.error(message)
      }).finally(() => {
        setProgress((current) => ({ ...current, current: null }))
        setPendingAction(null)
      })
    })
  }

  function submitAction(path: string) {
    const actionName = path.split('/').pop() ?? 'accion'
    setPendingAction(actionName)
    startTransition(() => {
      runAction(path).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Error ejecutando accion.'
        toast.error(message)
      }).finally(() => {
        setPendingAction(null)
      })
    })
  }

  function submitPreview() {
    if (!selectedSessionId) {
      toast.error('Selecciona una sesion primero.')
      return
    }

    setPendingAction('preview estable')
    startTransition(() => {
      fetch(`/api/v2/sessions/${selectedSessionId}/preview`, {
        method: 'POST',
      })
        .then(async (response) => {
          const data = (await response.json()) as PreviewResponse
          if (!response.ok || !data.ok || !data.preview) {
            throw new Error(data.error ?? 'No se pudo crear la preview estable.')
          }

          await loadSessions(selectedSessionId)
          toast.success(`Preview lista en ${data.preview.url}`)
          window.open(data.preview.url, '_blank', 'noopener,noreferrer')
        })
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : 'Error creando preview estable.'
          toast.error(message)
        })
        .finally(() => {
          setPendingAction(null)
        })
    })
  }

  return (
    <section className="grid gap-6 xl:grid-cols-[460px_minmax(0,1fr)]">
      <div className="xl:sticky xl:top-6 xl:self-start">
        <div className="overflow-hidden rounded-[2rem] border border-[#22343a] bg-[#08161a] text-[#f5efe6] shadow-[0_28px_80px_rgba(8,22,26,0.28)]">
          <div className="border-b border-white/10 bg-[radial-gradient(circle_at_top_left,_rgba(79,178,167,0.25),_transparent_34%),radial-gradient(circle_at_top_right,_rgba(201,113,68,0.22),_transparent_28%)] p-6 md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.34em] text-[#8ad7cc]">
                  Launch Pad
                </p>
                <h2 className="mt-4 text-3xl font-semibold leading-tight">
                  Diseña la misión antes de soltar a los agentes.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-7 text-white/72">
                  Brief, objetivos y mezcla de modelos en una sola superficie. Menos ruido, más intención.
                </p>
              </div>

              <span className="rounded-full border border-white/12 bg-white/8 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.22em] text-white/82">
                {repositoryMode} · {isPending ? pendingAction ?? 'running' : selectedSession?.llmMode ?? 'deterministic'}
              </span>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-4 xl:grid-cols-2">
              {(['kickoff', 'architecture', 'execute', 'review'] as ProgressPhase[]).map((phase) => {
                const completed = progress.completed.includes(phase)
                const active = progress.current === phase

                return (
                  <div
                    key={phase}
                    className={`rounded-[1.2rem] border px-3 py-3 ${
                      completed
                        ? 'border-[#2f7f73] bg-[#123a35] text-[#dff7f2]'
                        : active
                          ? 'border-[#cf7d54] bg-[#47291f] text-[#ffe6d8]'
                          : 'border-white/10 bg-white/6 text-white/62'
                    }`}
                  >
                    <span className="block font-mono text-[11px] uppercase tracking-[0.18em]">
                      {phase}
                    </span>
                    <span className="mt-2 block text-sm">
                      {completed ? 'Completado' : active ? 'En progreso' : 'Pendiente'}
                    </span>
                  </div>
                )
              })}
            </div>

            {isPending ? (
              <div className="mt-5 rounded-[1.3rem] border border-[#cf7d54]/40 bg-[#372017] px-4 py-3 text-sm text-[#ffd7c2]">
                Ejecutando `{pendingAction ?? 'pipeline'}`. Con agentes reales esto puede tardar varios segundos mientras responde el modelo y se sincroniza la sesión.
              </div>
            ) : null}
          </div>

          <div className="space-y-6 p-6 md:p-8">
            <div className="grid gap-4">
              <label className="grid gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#8ad7cc]">
                  Project Name
                </span>
                <input
                  value={payload.projectName}
                  onChange={(event) => setPayload((current) => ({ ...current, projectName: event.target.value }))}
                  className="rounded-[1.2rem] border border-white/10 bg-white/8 px-4 py-3 text-white outline-none transition placeholder:text-white/35 focus:border-[#8ad7cc]"
                />
              </label>

              <label className="grid gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#8ad7cc]">
                  Description
                </span>
                <textarea
                  value={payload.description}
                  onChange={(event) => setPayload((current) => ({ ...current, description: event.target.value }))}
                  className="min-h-28 rounded-[1.2rem] border border-white/10 bg-white/8 px-4 py-3 text-white outline-none transition placeholder:text-white/35 focus:border-[#8ad7cc]"
                />
              </label>

              <label className="grid gap-2">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#8ad7cc]">
                  Objectives
                </span>
                <textarea
                  defaultValue={payload.objectives.join('\n')}
                  onChange={(event) => handleObjectivesChange(event.target.value)}
                  className="min-h-32 rounded-[1.2rem] border border-white/10 bg-white/8 px-4 py-3 text-white outline-none transition placeholder:text-white/35 focus:border-[#8ad7cc]"
                />
              </label>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#f3b596]">
                Mission Brain
              </p>
              <div className="mt-4 grid gap-4">
                <label className="grid gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/68">
                    Model For Project
                  </span>
                  <select
                    value={MODEL_CATALOG.find(
                      (option) =>
                        option.provider === payload.modelSelection.provider &&
                        option.model === payload.modelSelection.model
                    )?.id}
                    onChange={(event) => handleModelChange(event.target.value)}
                    className="rounded-[1.2rem] border border-white/10 bg-[#10252a] px-4 py-3 text-white outline-none transition focus:border-[#8ad7cc]"
                  >
                    {MODEL_CATALOG.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label} · {option.provider}
                      </option>
                    ))}
                  </select>
                  <p className="text-sm leading-6 text-white/58">
                    {MODEL_CATALOG.find(
                      (option) =>
                        option.provider === payload.modelSelection.provider &&
                        option.model === payload.modelSelection.model
                    )?.description ?? 'Selecciona el modelo que ejecutara kickoff y architecture.'}
                  </p>
                  {(() => {
                    const activeId = MODEL_CATALOG.find(
                      (option) =>
                        option.provider === payload.modelSelection.provider &&
                        option.model === payload.modelSelection.model
                    )?.id
                    const availability = activeId ? modelAvailability(activeId) : null
                    return availability ? (
                      <p className={`text-sm leading-6 ${availability.available ? 'text-[#8ad7cc]' : 'text-[#f3b596]'}`}>
                        {availability.available ? 'Disponible en runtime.' : availability.fallbackReason}
                      </p>
                    ) : null
                  })()}
                </label>

                <div className="grid gap-3 md:grid-cols-2">
                  {CONFIGURABLE_AGENTS.map((agentId) => {
                    const selected = payload.agentModelSelections[agentId]
                    const selectedValue = selected
                      ? MODEL_CATALOG.find(
                          (option) =>
                            option.provider === selected.provider &&
                            option.model === selected.model
                        )?.id ?? ''
                      : ''

                    return (
                      <label key={agentId} className="grid gap-2 rounded-[1.2rem] border border-white/8 bg-black/10 p-3">
                        <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/72">
                          {agentId}
                        </span>
                        <select
                          value={selectedValue}
                          onChange={(event) => handleAgentModelChange(agentId, event.target.value)}
                          className="rounded-[1rem] border border-white/10 bg-[#10252a] px-3 py-2 text-sm text-white outline-none transition focus:border-[#8ad7cc]"
                        >
                          <option value="">Use global model</option>
                          {MODEL_CATALOG.map((option) => (
                            <option key={`${agentId}-${option.id}`} value={option.id}>
                              {option.label} · {option.provider}
                            </option>
                          ))}
                        </select>
                        <p className={`text-xs leading-5 ${
                          selectedValue
                            ? modelAvailability(selectedValue)?.available
                              ? 'text-[#8ad7cc]'
                              : 'text-[#f3b596]'
                            : 'text-white/48'
                        }`}>
                          {selectedValue
                            ? modelAvailability(selectedValue)?.available
                              ? 'Disponible para este agente.'
                              : modelAvailability(selectedValue)?.fallbackReason ?? 'Caera a fallback.'
                            : 'Usara el modelo global del proyecto.'}
                        </p>
                      </label>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={submitKickoff}
                disabled={isPending}
                className="rounded-full bg-[#8ad7cc] px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[#08161a] transition hover:bg-[#a7efe5] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pendingAction === 'Crear sesion' ? 'Creando...' : 'Crear Sesion'}
              </button>

              <button
                type="button"
                onClick={submitRunFullWorkflow}
                disabled={isPending}
                className="rounded-full bg-[#c97144] px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-white transition hover:bg-[#df8254] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pendingAction === 'Run full pipeline' ? 'Corriendo...' : 'Run Full Pipeline'}
              </button>

              <button
                type="button"
                onClick={() => {
                  startTransition(() => {
                    loadSessions(selectedSessionId).catch((error: unknown) => {
                      const message = error instanceof Error ? error.message : 'No se pudo refrescar.'
                      toast.error(message)
                    })
                  })
                }}
                disabled={isPending}
                className="rounded-full border border-white/14 px-5 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-white/82 transition hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Refrescar
              </button>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-[#0f2126] p-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#f3b596]">
                Mission Controls
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {actionConfig.slice(1).map((action) => (
                  <button
                    key={action.path}
                    type="button"
                    onClick={() => submitAction(action.path)}
                    disabled={isPending || !selectedSessionId}
                    className="rounded-[1.2rem] border border-white/10 bg-white/6 px-4 py-3 text-left text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span className="block font-mono text-[11px] uppercase tracking-[0.2em] text-[#8ad7cc]">
                      POST
                    </span>
                    <span className="mt-2 block text-sm font-medium">
                      {pendingAction === (action.path.split('/').pop() ?? 'accion') ? `${action.label}...` : action.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6">
        <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="panel rounded-[2rem] border border-[#d7c8b7]/45 bg-[rgba(255,251,245,0.72)] p-6 shadow-[0_16px_48px_rgba(21,19,15,0.06)] md:p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold">Runtime Health</h2>
                <p className="mt-2 text-sm leading-6 text-black/62">
                  Estado real del runtime para modelos, persistencia y claves.
                </p>
              </div>
              <span className="rounded-full bg-[#0d1e22] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#dff7f2]">
                {capabilities
                  ? `${capabilities.services.filter((service) => service.available).length}/${capabilities.services.length} ready`
                  : 'cargando'}
              </span>
            </div>

            <div className="mt-5 grid gap-3">
              {capabilities?.services.map((service) => (
                <div key={service.id} className="rounded-[1.2rem] border border-black/8 bg-white/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent-dark)]">
                      {service.id}
                    </p>
                    <span
                      className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] ${
                        service.status === 'ready'
                          ? 'bg-[#d9eee7] text-[#1d4f45]'
                          : service.status === 'configured'
                            ? 'bg-[#efe4c8] text-[#8a5b16]'
                            : 'bg-[#f5ddd3] text-[#b75d39]'
                      }`}
                    >
                      {service.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-black/68">
                    {service.status === 'ready' ? 'Disponible para ejecucion real.' : service.reason}
                  </p>
                </div>
              )) ?? (
                <div className="rounded-[1.2rem] border border-dashed border-black/15 bg-white/55 p-4 text-sm text-black/60">
                  Cargando capacidades del entorno...
                </div>
              )}
            </div>

            <div className="mt-4 rounded-[1.2rem] border border-black/8 bg-[#0d1e22] p-4">
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#8ad7cc]">
                Missing Keys
              </p>
              {capabilities?.missingKeys.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {capabilities.missingKeys.map((key) => (
                    <span
                      key={key}
                      className="rounded-full border border-white/10 bg-white/6 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-white/84"
                    >
                      {key}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm leading-6 text-[#dff7f2]">
                  No faltan claves para los servicios detectados.
                </p>
              )}
            </div>
          </div>

          <div className="panel rounded-[2rem] border border-[#d7c8b7]/45 bg-[rgba(255,251,245,0.72)] p-6 shadow-[0_16px_48px_rgba(21,19,15,0.06)] md:p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold">Operational Memory</h2>
                <p className="mt-2 text-sm leading-6 text-black/62">
                  Patrones que el sistema ya convirtió en aprendizaje preventivo.
                </p>
              </div>
              <span className="rounded-full bg-[#efe2d2] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#79472f]">
                {memories.length} patrones
              </span>
            </div>

            <div className="mt-5 grid gap-3">
              {memories.length === 0 ? (
                <div className="rounded-[1.3rem] border border-dashed border-black/15 bg-white/55 p-5 text-sm text-black/60">
                  Aun no hay memoria acumulada. Cuando el pipeline encuentre fallos reales, comenzara a aprenderlos.
                </div>
              ) : (
                memories.map((memory) => (
                  <div key={memory.key} className="rounded-[1.3rem] border border-black/8 bg-white/72 p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent)]">
                          {memory.affectedAgent} · {memory.sourceStage}
                        </p>
                        <h3 className="mt-2 text-base font-medium">{memory.title}</h3>
                      </div>
                      <span className="rounded-full bg-[#0d1e22] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] text-[#dff7f2]">
                        {memory.occurrenceCount}x
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-black/68">{memory.summary}</p>
                    <p className="mt-2 text-sm leading-6 text-black/68">Guidance: {memory.guidance}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="panel rounded-[2rem] border border-[#d7c8b7]/45 bg-[rgba(255,251,245,0.76)] p-6 shadow-[0_16px_48px_rgba(21,19,15,0.06)] md:p-8">
          <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold">Active Missions</h2>
                  <p className="mt-2 text-sm leading-6 text-black/62">
                    Sesiones vivas del pipeline, listas para abrir su oficina o revisar sus artefactos.
                  </p>
                </div>
                <span className="rounded-full bg-[#0d1e22] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#dff7f2]">
                  {sessions.length} activas
                </span>
              </div>

              <div className="mt-5 grid gap-3">
                {sessions.length === 0 ? (
                  <div className="rounded-[1.4rem] border border-dashed border-black/15 bg-white/55 p-5 text-sm text-black/60">
                    Aun no hay sesiones. Crea una desde el Launch Pad.
                  </div>
                ) : (
                  sessions.map((session) => {
                    const active = session.id === selectedSessionId

                    return (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => setSelectedSessionId(session.id)}
                        className={`rounded-[1.5rem] border p-4 text-left transition ${
                          active
                            ? 'border-[#0d1e22] bg-[#0d1e22] text-[#f8f3ec] shadow-[0_18px_38px_rgba(13,30,34,0.18)]'
                            : 'border-black/8 bg-white/72 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className={`font-mono text-[11px] uppercase tracking-[0.22em] ${active ? 'text-[#8ad7cc]' : 'text-[var(--accent)]'}`}>
                              {session.stage}
                            </p>
                            <h3 className="mt-2 text-lg font-medium">
                              {session.artifacts.brief?.projectName ?? session.id}
                            </h3>
                            <p className={`mt-2 line-clamp-2 text-sm leading-6 ${active ? 'text-white/72' : 'text-black/58'}`}>
                              {session.artifacts.brief?.description ?? 'Sin descripcion todavia.'}
                            </p>
                            <p className={`mt-2 text-sm ${active ? 'text-white/72' : 'text-black/65'}`}>
                              {session.modelSelection?.label ?? 'Modelo no definido'}
                            </p>
                            <p className={`mt-2 text-sm ${active ? 'text-white/60' : 'text-black/52'}`}>
                              {session.id}
                            </p>
                          </div>
                          <span className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] ${
                            active ? 'bg-white/10 text-white/80' : 'bg-[#efe2d2] text-[#79472f]'
                          }`}>
                            {session.validation?.valid ? 'ready' : 'live'}
                          </span>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            <div className="grid gap-6">
              <div className="rounded-[1.6rem] border border-black/8 bg-white/72 p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-semibold">Mission Timeline</h2>
                    <p className="mt-2 text-sm leading-6 text-black/62">
                      Trazabilidad real por sesion, agente y modo efectivo de ejecucion.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#efe2d2] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#79472f]">
                    {events.length} eventos
                  </span>
                </div>

                <div className="mt-5 grid gap-3">
                  {!selectedSessionId ? (
                    <div className="rounded-[1.3rem] border border-dashed border-black/15 bg-white/60 p-5 text-sm text-black/60">
                      Selecciona una sesion para ver su timeline.
                    </div>
                  ) : events.length === 0 ? (
                    <div className="rounded-[1.3rem] border border-dashed border-black/15 bg-white/60 p-5 text-sm text-black/60">
                      Esta sesion aun no registra eventos.
                    </div>
                  ) : (
                    <div className="relative pl-8">
                      <div className="absolute left-[11px] top-2 bottom-2 w-px bg-[linear-gradient(180deg,rgba(13,30,34,0.22),rgba(183,93,57,0.18))]" />
                      <div className="grid gap-4">
                        {events.map((event) => (
                          <div key={event.id} className="relative">
                            <div
                              className={`absolute -left-8 top-6 h-6 w-6 rounded-full border-4 border-[#f6efe6] shadow-[0_6px_16px_rgba(21,19,15,0.08)] ${
                                event.level === 'success'
                                  ? 'bg-[#1d4f45]'
                                  : event.level === 'warning'
                                    ? 'bg-[#c08a2b]'
                                    : event.level === 'error'
                                      ? 'bg-[#b75d39]'
                                      : 'bg-[#7f8578]'
                              }`}
                            />

                            <div className="rounded-[1.35rem] border border-black/8 bg-[linear-gradient(180deg,#fffdf9_0%,#f7efe5_100%)] p-4 shadow-[0_10px_28px_rgba(21,19,15,0.05)]">
                              <div className="flex items-start justify-between gap-4">
                                <div>
                                  <div className="flex flex-wrap gap-2">
                                    <span className="rounded-full bg-[#0d1e22] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[#dff7f2]">
                                      {event.agent}
                                    </span>
                                    <span className="rounded-full border border-black/10 px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent-dark)]">
                                      {event.stage}
                                    </span>
                                  </div>
                                  <h3 className="mt-3 text-base font-semibold">{event.title}</h3>
                                </div>
                                <span className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-[0.2em] ${
                                  event.level === 'success'
                                    ? 'bg-[#d9eee7] text-[#1d4f45]'
                                    : event.level === 'warning'
                                      ? 'bg-[#efe4c8] text-[#8a5b16]'
                                      : event.level === 'error'
                                        ? 'bg-[#f5ddd3] text-[#b75d39]'
                                        : 'bg-[#e8e1d8] text-[#6a5d4b]'
                                }`}>
                                  {event.level}
                                </span>
                              </div>

                              <p className="mt-3 text-sm leading-6 text-black/68">{event.message}</p>

                              <div className="mt-4 flex flex-wrap items-center gap-2">
                                {event.modelLabel ? (
                                  <span className="rounded-full bg-[#143137] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#dff7f2]">
                                    {event.modelLabel}
                                  </span>
                                ) : null}
                                {event.executionMode ? (
                                  <span className="rounded-full bg-[#efe2d2] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#79472f]">
                                    {event.executionMode}
                                  </span>
                                ) : null}
                                <span className="rounded-full border border-black/10 bg-white/70 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent-dark)]">
                                  {new Date(event.timestamp).toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-[1.6rem] border border-black/8 bg-white/72 p-5">
                <h2 className="text-2xl font-semibold">Artifact Review</h2>
                {!selectedSession ? (
                  <p className="mt-4 text-sm leading-6 text-black/68">
                    Selecciona una sesion para revisar sus artefactos, su veredicto y sus salidas listas para preview.
                  </p>
                ) : (
                  <div className="mt-5 grid gap-4">
                    <div className="flex flex-wrap gap-2">
                      {([
                        ['overview', 'Overview'],
                        ['strategy', 'Strategy'],
                        ['architecture', 'Architecture'],
                        ['build', 'Build'],
                      ] as Array<[ReviewSection, string]>).map(([section, label]) => (
                        <button
                          key={section}
                          type="button"
                          onClick={() => setReviewSection(section)}
                          className={`rounded-full px-4 py-2 font-mono text-[11px] uppercase tracking-[0.18em] transition ${
                            reviewSection === section
                              ? 'bg-[#0d1e22] text-[#dff7f2]'
                              : 'border border-black/10 bg-white text-black/62 hover:bg-[#fbf7f2]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="rounded-[1.4rem] border border-black/8 bg-[#fbf7f2] p-4">
                      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent-dark)]">
                        Brief
                      </p>
                      <h3 className="mt-2 text-lg font-medium">{selectedSession.artifacts.brief?.projectName}</h3>
                      <p className="mt-2 text-sm leading-6 text-black/68">
                        {selectedSession.artifacts.brief?.description}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-3">
                        <a
                          href={selectedSession ? `/office/${selectedSession.id}` : '#'}
                          className="rounded-full bg-[#0d1e22] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#dff7f2] transition hover:bg-[#143137]"
                        >
                          Abrir Agent Office
                        </a>
                        <button
                          type="button"
                          onClick={submitPreview}
                          disabled={isPending || !selectedSession.artifacts.scaffold?.length}
                          className="rounded-full bg-[var(--accent)] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-white transition hover:bg-[var(--accent-dark)] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {pendingAction === 'preview estable' ? 'Preparando...' : 'Abrir Preview Estable'}
                        </button>
                        {selectedSession.artifacts.preview ? (
                          <a
                            href={selectedSession.artifacts.preview.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full border border-black/10 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--accent-dark)] transition hover:bg-white"
                          >
                            {selectedSession.artifacts.preview.projectSlug} · {selectedSession.artifacts.preview.port}
                          </a>
                        ) : null}
                      </div>
                    </div>

                    {reviewSection === 'overview' ? (
                      <>
                        <ArtifactBlock title="Review Notes" content={selectedSession.artifacts.reviewNotes} />
                        <div className="grid gap-3 md:grid-cols-3">
                          <MetricCard
                            label="Validation"
                            value={
                              selectedSession.validation
                                ? selectedSession.validation.valid
                                  ? 'Clean'
                                  : 'Issues'
                                : 'Pending'
                            }
                            tone={selectedSession.validation?.valid ? 'success' : selectedSession.validation ? 'warning' : 'neutral'}
                          />
                          <MetricCard
                            label="Build"
                            value={selectedSession.artifacts.buildReport?.status ?? 'pending'}
                            tone={
                              selectedSession.artifacts.buildReport?.status === 'passed'
                                ? 'success'
                                : selectedSession.artifacts.buildReport?.status === 'failed'
                                  ? 'danger'
                                  : 'neutral'
                            }
                          />
                          <MetricCard
                            label="Preview"
                            value={selectedSession.artifacts.preview ? 'Ready' : 'Not yet'}
                            tone={selectedSession.artifacts.preview ? 'success' : 'neutral'}
                          />
                        </div>
                      </>
                    ) : null}

                    {reviewSection === 'strategy' ? (
                      <ArtifactBlock title="Strategy" content={selectedSession.artifacts.strategy} />
                    ) : null}

                    {reviewSection === 'architecture' ? (
                      <ArtifactBlock title="Architecture" content={selectedSession.artifacts.architecture} />
                    ) : null}

                    {reviewSection === 'build' ? (
                      <div className="rounded-[1.4rem] border border-black/8 bg-[#fbf7f2] p-4">
                        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent-dark)]">
                          Local Build
                        </p>
                        <p className="mt-2 text-sm leading-6 text-black/68">
                          {selectedSession.artifacts.buildReport
                            ? `${selectedSession.artifacts.buildReport.status.toUpperCase()} · ${selectedSession.artifacts.buildReport.summary}`
                            : 'Aun no se ha ejecutado build local.'}
                        </p>
                        {selectedSession.artifacts.buildReport?.checks.length ? (
                          <div className="mt-3 grid gap-2">
                            {selectedSession.artifacts.buildReport.checks.map((check) => (
                              <div
                                key={`${check.name}-${check.command}`}
                                className="rounded-2xl border border-black/8 bg-white px-3 py-3 text-sm text-black/68"
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--accent)]">
                                    {check.name}
                                  </span>
                                  <span className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] ${
                                    check.status === 'passed'
                                      ? 'bg-[#d9eee7] text-[#1d4f45]'
                                      : check.status === 'failed'
                                        ? 'bg-[#f5ddd3] text-[#b75d39]'
                                        : 'bg-[#efe4c8] text-[#8a5b16]'
                                  }`}>
                                    {check.status}
                                  </span>
                                </div>
                                <p className="mt-2 font-mono text-[12px] leading-6 text-black/72">{check.command}</p>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function ArtifactBlock({ title, content }: { title: string; content?: string }) {
  return (
    <div className="rounded-[1.4rem] border border-black/8 bg-[#fbf7f2] p-4">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent-dark)]">
        {title}
      </p>
      <pre className="mt-3 overflow-x-auto whitespace-pre-wrap font-mono text-[12px] leading-6 text-black/72">
        {content ?? 'No disponible todavia.'}
      </pre>
    </div>
  )
}

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'success' | 'warning' | 'danger' | 'neutral'
}) {
  const toneClasses =
    tone === 'success'
      ? 'border-[#b5d8cc] bg-[#eef8f4] text-[#1d4f45]'
      : tone === 'warning'
        ? 'border-[#efe4c8] bg-[#fff7e8] text-[#8a5b16]'
        : tone === 'danger'
          ? 'border-[#f5ddd3] bg-[#fff1ed] text-[#b75d39]'
          : 'border-black/8 bg-white text-black/68'

  return (
    <div className={`rounded-[1.2rem] border p-4 ${toneClasses}`}>
      <p className="font-mono text-[11px] uppercase tracking-[0.18em]">{label}</p>
      <p className="mt-2 text-lg font-semibold">{value}</p>
    </div>
  )
}
