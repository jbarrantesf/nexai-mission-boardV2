'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { AgentOfficeScene3D } from '@/components/v2/AgentOfficeScene3D'
import type { OfficeSceneState, StablePreview, WorkflowSession, WorkflowSessionEvent, WorkflowSessionStage } from '@/lib/v2/types'

interface OfficeRouteResponse {
  ok: boolean
  office?: OfficeSceneState
  session?: WorkflowSession
  events?: WorkflowSessionEvent[]
  error?: string
}

interface SessionResponse {
  ok: boolean
  session?: WorkflowSession
  error?: string
}

const nextPhaseByStage: Partial<Record<WorkflowSessionStage, '/api/v2/architecture' | '/api/v2/execute' | '/api/v2/review'>> = {
  kickoff: '/api/v2/architecture',
  architecture: '/api/v2/execute',
  implementation: '/api/v2/review',
}

const stageNarrative: Record<WorkflowSessionStage, string> = {
  kickoff: 'ORBIT esta convirtiendo el brief en una direccion de producto ejecutable.',
  architecture: 'ARCH esta materializando el plan y ORBIT esta verificando la propuesta tecnica.',
  implementation: 'El equipo esta construyendo codigo, sincronizando contratos y preparando validacion.',
  review: 'ORBIT esta cerrando la validacion con build local y criterios de salida.',
}

export function OfficeMissionRuntime({
  initialOffice,
  initialSession,
  initialPreview,
}: {
  initialOffice: OfficeSceneState
  initialSession: WorkflowSession
  initialPreview?: StablePreview
}) {
  const [office, setOffice] = useState(initialOffice)
  const [session, setSession] = useState(initialSession)
  const [preview, setPreview] = useState<StablePreview | undefined>(initialPreview)
  const [autoRunning, setAutoRunning] = useState(initialSession.stage !== 'review')
  const [pendingPhase, setPendingPhase] = useState<WorkflowSessionStage | null>(
    initialSession.stage !== 'review' ? initialSession.stage : null
  )

  async function refreshOffice() {
    const response = await fetch(`/api/v2/sessions/${session.id}/office`, { cache: 'no-store' })
    const data = (await response.json()) as OfficeRouteResponse

    if (!response.ok || !data.ok || !data.office || !data.session) {
      throw new Error(data.error ?? 'No se pudo refrescar la oficina.')
    }

    setOffice(data.office)
    setSession(data.session)
    setPreview(data.session.artifacts.preview)
    return data.session
  }

  useEffect(() => {
    let cancelled = false

    async function runAutonomousMission() {
      let current = initialSession

      while (!cancelled && current.stage !== 'review') {
        const nextEndpoint = nextPhaseByStage[current.stage]
        setPendingPhase(current.stage)

        if (!nextEndpoint) break

        const response = await fetch(nextEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: current.id }),
        })

        const data = (await response.json()) as SessionResponse
        if (!response.ok || !data.ok || !data.session) {
          setAutoRunning(false)
          throw new Error(data.error ?? `No se pudo avanzar la fase ${current.stage}.`)
        }

        current = data.session
        if (cancelled) return
        await refreshOffice()
      }

      if (!cancelled) {
        setPendingPhase(null)
        setAutoRunning(false)
        await refreshOffice()
      }
    }

    if (initialSession.stage !== 'review') {
      runAutonomousMission().catch(() => {
        setAutoRunning(false)
        setPendingPhase(null)
      })
    } else {
      setAutoRunning(false)
      setPendingPhase(null)
    }

    return () => {
      cancelled = true
    }
  }, [initialSession])

  const activePhase = useMemo(() => pendingPhase ?? session.stage, [pendingPhase, session.stage])

  return (
    <main className="min-h-screen overflow-hidden bg-[#02060b] text-[#f5efe6]">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_10%,rgba(67,118,255,0.16),transparent_16%),radial-gradient(circle_at_10%_25%,rgba(63,181,111,0.08),transparent_24%),radial-gradient(circle_at_88%_30%,rgba(231,138,45,0.08),transparent_24%),linear-gradient(180deg,#010307_0%,#02050c_45%,#07101a_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(circle_at_top,rgba(128,184,255,0.2),transparent_44%)]" />

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 px-4 py-4 md:px-6">
        <div className="pointer-events-auto mx-auto flex max-w-[1680px] items-start justify-end gap-4">
          <nav className="pointer-events-auto flex flex-wrap justify-end gap-2">
            <Link
              href="/orbit"
              className="rounded-full border border-white/12 bg-[rgba(7,13,20,0.7)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/74 shadow-[0_12px_30px_rgba(0,0,0,0.24)] backdrop-blur-xl transition hover:bg-white/10 hover:text-white"
            >
              Orbit
            </Link>
            <Link
              href="/"
              className="rounded-full border border-white/12 bg-[rgba(7,13,20,0.7)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/74 shadow-[0_12px_30px_rgba(0,0,0,0.24)] backdrop-blur-xl transition hover:bg-white/10 hover:text-white"
            >
              Inicio
            </Link>
            <button
              type="button"
              onClick={() => window.history.back()}
              className="rounded-full border border-white/12 bg-[rgba(7,13,20,0.7)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/74 shadow-[0_12px_30px_rgba(0,0,0,0.24)] backdrop-blur-xl transition hover:bg-white/10 hover:text-white"
            >
              Regresar
            </button>
            {preview ? (
              <Link
                href={preview.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-[#86dcff55] bg-[#8ad7cc] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#071118] shadow-[0_12px_30px_rgba(0,0,0,0.24)] transition hover:brightness-105"
              >
                Preview
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => {
                refreshOffice().catch(() => undefined)
              }}
              className="rounded-full border border-white/12 bg-[rgba(7,13,20,0.7)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/74 shadow-[0_12px_30px_rgba(0,0,0,0.24)] backdrop-blur-xl transition hover:bg-white/10 hover:text-white"
            >
              Refrescar
            </button>
          </nav>
        </div>
      </header>

      <section className="relative h-screen w-full px-4 pb-4 pt-24 md:px-6 md:pb-6 md:pt-24">
        <div className="mx-auto h-full max-w-[1680px]">
          <AgentOfficeScene3D office={office} isLive={autoRunning} />
        </div>
      </section>
    </main>
  )
}
