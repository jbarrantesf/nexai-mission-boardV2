import { ensureStablePreview } from '@/lib/v2/preview'
import { getPrimaryApiRoutePath } from '@/lib/v2/pipeline'
import type {
  FunctionalQaCheck,
  FunctionalQaReport,
  WorkflowSession,
} from '@/lib/v2/types'

function nowIso(): string {
  return new Date().toISOString()
}

function detectInteractiveGame(session: WorkflowSession): boolean {
  const brief = session.artifacts.brief
  if (!brief) return false

  const haystack = `${brief.projectName} ${brief.description} ${brief.objectives.join(' ')}`.toLowerCase()
  return [
    'tetris',
    'breakout',
    'juego',
    'game',
    'game loop',
    'pelota',
    'barra',
    'ladrillos',
    'tetromino',
    'teclado',
  ].some((token) => haystack.includes(token))
}

function apiPathForSession(session: WorkflowSession): string | null {
  const scaffold = session.artifacts.scaffold ?? []
  if (!scaffold.length) return null
  const routePath = getPrimaryApiRoutePath(scaffold, session.artifacts.contracts ?? [])
  return `/${routePath.replace(/^app\//, '').replace(/\/route\.ts$/, '')}`
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al leer ${url}`)
  }

  return response.text()
}

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { cache: 'no-store', ...init })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al leer ${url}`)
  }

  return response.json()
}

async function runInteractiveGameQa(session: WorkflowSession, previewUrl: string): Promise<FunctionalQaCheck[]> {
  const checks: FunctionalQaCheck[] = []
  const html = await fetchText(previewUrl)
  const projectName = session.artifacts.brief?.projectName ?? 'Proyecto'
  const rootHasProject = html.includes(projectName)

  checks.push({
    name: 'render-project-title',
    status: rootHasProject ? 'passed' : 'failed',
    detail: rootHasProject
      ? 'La preview renderiza el nombre del proyecto.'
      : 'La preview no muestra el nombre esperado del proyecto.',
  })

  const hasGameHud =
    /Score/i.test(html) &&
    /(Lineas|Líneas)/i.test(html) &&
    /Reiniciar partida/i.test(html)

  checks.push({
    name: 'render-game-hud',
    status: hasGameHud ? 'passed' : 'failed',
    detail: hasGameHud
      ? 'La UI expone score, lineas y reinicio.'
      : 'La UI no expone claramente los controles/score esperados del juego.',
  })

  const boardCells = (html.match(/width:28px;height:28px/g) ?? []).length
  checks.push({
    name: 'render-board',
    status: boardCells >= 200 ? 'passed' : 'failed',
    detail:
      boardCells >= 200
        ? `Se detectaron ${boardCells} celdas visibles del tablero.`
        : `Solo se detectaron ${boardCells} celdas; el tablero parece incompleto.`,
  })

  const apiPath = apiPathForSession(session)
  if (apiPath) {
    const apiUrl = new URL(apiPath, previewUrl).toString()
    const initial = (await fetchJson(apiUrl)) as { highScore?: number }
    const posted = (await fetchJson(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score: 42, highScore: 42 }),
    })) as { highScore?: number }
    const reloaded = (await fetchJson(apiUrl)) as { highScore?: number }

    const apiWorks = initial.highScore !== undefined && posted.highScore === 42 && reloaded.highScore === 42
    checks.push({
      name: 'api-high-score',
      status: apiWorks ? 'passed' : 'failed',
      detail: apiWorks
        ? 'La API auxiliar de high score persiste y devuelve el valor actualizado.'
        : `La API no mantuvo el high score. inicial=${initial.highScore ?? 'n/a'} post=${posted.highScore ?? 'n/a'} final=${reloaded.highScore ?? 'n/a'}.`,
    })
  } else {
    checks.push({
      name: 'api-high-score',
      status: 'skipped',
      detail: 'No se encontro una ruta API materializada para esta sesion.',
    })
  }

  return checks
}

async function runDefaultQa(session: WorkflowSession, previewUrl: string): Promise<FunctionalQaCheck[]> {
  const checks: FunctionalQaCheck[] = []
  const html = await fetchText(previewUrl)
  const projectName = session.artifacts.brief?.projectName ?? 'Proyecto'

  checks.push({
    name: 'render-project-title',
    status: html.includes(projectName) ? 'passed' : 'failed',
    detail: html.includes(projectName)
      ? 'La preview renderiza el nombre del proyecto.'
      : 'La preview no muestra el nombre esperado del proyecto.',
  })

  const apiPath = apiPathForSession(session)
  if (apiPath) {
    try {
      await fetchJson(new URL(apiPath, previewUrl).toString())
      checks.push({
        name: 'api-responds',
        status: 'passed',
        detail: 'La ruta API principal responde correctamente.',
      })
    } catch (error) {
      checks.push({
        name: 'api-responds',
        status: 'failed',
        detail: error instanceof Error ? error.message : 'La ruta API principal no respondio.',
      })
    }
  }

  return checks
}

export async function runFunctionalQa(session: WorkflowSession): Promise<{
  report: FunctionalQaReport
  preview: WorkflowSession['artifacts']['preview']
}> {
  const startedAt = nowIso()
  const preview = await ensureStablePreview(session)

  let checks: FunctionalQaCheck[] = []
  try {
    checks = detectInteractiveGame(session)
      ? await runInteractiveGameQa(session, preview.url)
      : await runDefaultQa(session, preview.url)
  } catch (error) {
    checks = [
      {
        name: 'functional-qa-runtime',
        status: 'failed',
        detail: error instanceof Error ? error.message : 'La verificacion funcional encontro un error inesperado.',
      },
    ]
  }

  const hasFailedCheck = checks.some((check) => check.status === 'failed')
  const report: FunctionalQaReport = {
    status: hasFailedCheck ? 'failed' : 'passed',
    summary: hasFailedCheck
      ? 'La preview se materializo, pero la verificacion funcional encontro comportamientos incompletos.'
      : 'La preview paso la verificacion funcional automatica.',
    startedAt,
    finishedAt: nowIso(),
    previewUrl: preview.url,
    checks,
  }

  return { report, preview }
}
