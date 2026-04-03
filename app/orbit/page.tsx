import Link from 'next/link'
import { buildOrbitCommandCenterState } from '@/lib/v2/orbit-command-center'

export const dynamic = 'force-dynamic'

function statusTone(status: 'ready' | 'partial' | 'unavailable') {
  if (status === 'ready') return 'border-[#8ad7cc55] bg-[#8ad7cc12] text-[#8ad7cc]'
  if (status === 'partial') return 'border-[#e0b07e44] bg-[#c9714412] text-[#e0b07e]'
  return 'border-[#ff8cae44] bg-[#ff8cae12] text-[#ffb3c5]'
}

function statusLabel(status: 'ready' | 'partial' | 'unavailable') {
  if (status === 'ready') return 'Listo'
  if (status === 'partial') return 'Parcial'
  return 'No disponible'
}

function projectTone(status: 'active' | 'pending' | 'completed') {
  if (status === 'completed') return 'border-[#8ad7cc55] bg-[#8ad7cc12] text-[#8ad7cc]'
  if (status === 'active') return 'border-[#c9ff9d44] bg-[#c9ff9d12] text-[#c9ff9d]'
  return 'border-[#e0b07e44] bg-[#c9714412] text-[#e0b07e]'
}

export default async function OrbitCommandCenterPage() {
  const state = await buildOrbitCommandCenterState()

  return (
    <main className="min-h-screen bg-[#04080e] px-4 py-24 text-[#f5efe6] md:px-6">
      <div className="mx-auto max-w-[1480px]">
        <header className="rounded-[1.8rem] border border-white/10 bg-[linear-gradient(180deg,rgba(7,13,20,0.94),rgba(10,18,28,0.9))] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.28)]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#91d7ff]">Orbit Command Center</p>
              <h1 className="mt-2 text-3xl font-semibold text-white">Matriz operativa y acceso end-to-end de ORBIT</h1>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-white/68">
                Esta capa define qué puede observar y ejecutar ORBIT sobre local, GitHub, Supabase y Vercel. El modo actual es supervisado:
                autonomía en ejecución segura y aprobación explícita para acciones sensibles.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/"
                className="rounded-full border border-white/12 bg-white/5 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/78 transition hover:bg-white/10 hover:text-white"
              >
                Volver al panel
              </Link>
              <a
                href="/api/v2/orbit/command-center"
                className="rounded-full border border-[#86dcff55] bg-[#8ad7cc] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#071118] transition hover:brightness-105"
              >
                Ver JSON
              </a>
            </div>
          </div>
        </header>

        <section className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="space-y-5">
            <div className="rounded-[1.8rem] border border-white/10 bg-[rgba(7,13,20,0.88)] p-5 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#8ad7cc]">Permisos de ORBIT</p>
                  <h2 className="mt-2 text-xl font-semibold text-white">Matriz exacta de acceso</h2>
                </div>
                <span className="rounded-full border border-[#8ad7cc33] bg-[#8ad7cc12] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8ad7cc]">
                  {state.operatingMode}
                </span>
              </div>

              <div className="mt-4 grid gap-4">
                {state.permissions.map((rule) => (
                  <article key={rule.scope} className="rounded-[1.3rem] border border-white/10 bg-white/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold text-white">{rule.label}</h3>
                        <p className="mt-1 text-sm text-white/64">{rule.summary}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <span className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] ${statusTone(rule.status)}`}>
                          {statusLabel(rule.status)}
                        </span>
                        <span className="rounded-full border border-white/10 bg-[rgba(255,255,255,0.04)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/74">
                          {rule.level}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      <div className="rounded-[1rem] border border-white/10 bg-[rgba(255,255,255,0.03)] p-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/44">Acciones permitidas</p>
                        <ul className="mt-2 space-y-2 text-sm text-white/74">
                          {rule.allowedActions.map((action) => (
                            <li key={action}>• {action}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="rounded-[1rem] border border-white/10 bg-[rgba(255,255,255,0.03)] p-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/44">Requieren aprobación</p>
                        <ul className="mt-2 space-y-2 text-sm text-white/74">
                          {rule.approvalRequiredActions.map((action) => (
                            <li key={action}>• {action}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {rule.blockers.length ? (
                      <div className="mt-3 rounded-[1rem] border border-dashed border-[#e0b07e44] bg-[#c9714410] p-3 text-sm text-[#f1cca6]">
                        {rule.blockers.map((blocker) => (
                          <p key={blocker}>• {blocker}</p>
                        ))}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </div>

            <div className="rounded-[1.8rem] border border-white/10 bg-[rgba(7,13,20,0.88)] p-5 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#91d7ff]">Guardrails</p>
              <div className="mt-4 grid gap-3">
                {state.guardrails.map((item) => (
                  <div key={item} className="rounded-[1rem] border border-white/10 bg-white/5 p-4 text-sm leading-6 text-white/72">
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-[1.8rem] border border-white/10 bg-[rgba(7,13,20,0.88)] p-5 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#8ad7cc]">Capacidades reales</p>
              <h2 className="mt-2 text-xl font-semibold text-white">Estado de conexiones y herramientas</h2>

              <div className="mt-4 grid gap-3">
                {state.capabilities.map((capability) => (
                  <article key={capability.scope} className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-base font-semibold text-white">{capability.label}</h3>
                      <span className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] ${statusTone(capability.status)}`}>
                        {statusLabel(capability.status)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-white/66">{capability.summary}</p>
                    <ul className="mt-3 space-y-2 text-sm text-white/74">
                      {capability.details.map((detail) => (
                        <li key={detail}>• {detail}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </div>

            <div className="rounded-[1.8rem] border border-white/10 bg-[rgba(7,13,20,0.88)] p-5 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
              <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#91d7ff]">Monitoreo</p>
              <h2 className="mt-2 text-xl font-semibold text-white">Proyectos que ORBIT puede seguir</h2>

              <div className="mt-4 grid gap-3">
                {state.projects.map((project) => (
                  <article key={project.sessionId} className="rounded-[1.2rem] border border-white/10 bg-white/5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-white">{project.projectName}</h3>
                        <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/42">{project.sessionId}</p>
                      </div>
                      <span className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] ${projectTone(project.status)}`}>
                        {project.status}
                      </span>
                    </div>

                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <div className="rounded-[1rem] border border-white/10 bg-[rgba(255,255,255,0.03)] p-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/44">Fase</p>
                        <p className="mt-2 text-sm text-white/78">{project.stage}</p>
                      </div>
                      <div className="rounded-[1rem] border border-white/10 bg-[rgba(255,255,255,0.03)] p-3">
                        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/44">Preview</p>
                        <p className="mt-2 text-sm text-white/78">
                          {project.previewStatus === 'online'
                            ? 'Online'
                            : project.previewStatus === 'offline'
                              ? 'Offline'
                              : 'Sin preview'}
                        </p>
                        {project.previewUrl ? (
                          <a href={project.previewUrl} target="_blank" rel="noreferrer" className="mt-2 block text-sm text-[#9cdcff] underline underline-offset-4">
                            {project.previewUrl}
                          </a>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link href={`/office/${project.sessionId}`} className="rounded-full border border-white/10 bg-white/5 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-white/74 transition hover:bg-white/10 hover:text-white">
                        Abrir Office
                      </Link>
                      <a href={`/api/v2/sessions/${project.sessionId}`} className="rounded-full border border-white/10 bg-white/5 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-white/74 transition hover:bg-white/10 hover:text-white">
                        Ver sesión JSON
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
