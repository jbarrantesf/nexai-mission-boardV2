import type { FailurePatternMemory, LocalBuildReport, WorkflowSession } from '@/lib/v2/types'

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

function firstFailureLine(buildReport: LocalBuildReport): string {
  const failed = buildReport.checks.find((check) => check.status === 'failed')
  return failed?.output?.split('\n').find(Boolean)?.trim() ?? buildReport.summary
}

export function summarizeFailurePattern(buildReport: LocalBuildReport): {
  key: string
  title: string
  summary: string
  guidance: string
  affectedAgent: FailurePatternMemory['affectedAgent']
} {
  const failedCheck = buildReport.checks.find((check) => check.status === 'failed')
  const output = firstFailureLine(buildReport)
  const failedName = failedCheck?.name ?? 'build'
  const baseSummary = `${failedName}: ${output}`

  if (failedName === 'typecheck' && output.includes('Cannot find name')) {
    return {
      key: 'front-undefined-runtime-identifiers',
      title: 'Identificadores no definidos en TSX',
      summary: baseSummary,
      guidance: 'Evita dejar identificadores runtime no declarados dentro de TSX. Resuelve valores del brief al generar el scaffold o define variables explicitamente.',
      affectedAgent: 'front',
    }
  }

  if (failedName === 'smoke-api-get' || failedName === 'smoke-api-post') {
    return {
      key: `back-${normalize(failedName)}`,
      title: 'Contrato API desalineado en smoke test',
      summary: baseSummary,
      guidance: 'Mantener handlers API y servicios alineados con los contratos. Verificar GET y POST reales despues del build.',
      affectedAgent: 'back',
    }
  }

  if (failedName === 'smoke-root') {
    return {
      key: 'front-smoke-root-failure',
      title: 'Fallo de render en ruta principal',
      summary: baseSummary,
      guidance: 'La pagina principal debe renderizar sin dependencias implícitas ni errores de SSR/SSG. Mantener app/page.tsx minimalista y estable.',
      affectedAgent: 'front',
    }
  }

  if (failedName === 'build') {
    return {
      key: 'orbit-build-instability',
      title: 'Build inestable en revision final',
      summary: baseSummary,
      guidance: 'ORBIT y ARCH deben priorizar decisiones que reduzcan side effects, warnings fatales y errores de prerender durante next build.',
      affectedAgent: 'orbit',
    }
  }

  return {
    key: `${failedName}-${normalize(output).slice(0, 48) || 'generic'}`,
    title: 'Fallo recurrente detectado en pipeline',
    summary: baseSummary,
    guidance: 'Aplicar contratos mas estrictos y validar localmente antes de dar una fase por aprobada.',
    affectedAgent: 'orbit',
  }
}

export function createFailureMemory(
  session: WorkflowSession,
  buildReport: LocalBuildReport
): FailurePatternMemory | null {
  if (buildReport.status !== 'failed') {
    return null
  }

  const summary = summarizeFailurePattern(buildReport)
  const timestamp = new Date().toISOString()

  return {
    key: summary.key,
    title: summary.title,
    summary: summary.summary,
    guidance: summary.guidance,
    firstSeenAt: timestamp,
    lastSeenAt: timestamp,
    occurrenceCount: 1,
    sourceStage: 'review',
    affectedAgent: summary.affectedAgent,
    lastSessionId: session.id,
  }
}

export function formatFailureMemoriesForPrompt(memories: FailurePatternMemory[]): string {
  if (!memories.length) {
    return 'No hay memoria operativa previa registrada.'
  }

  return [
    'Memoria operativa de fallos recurrentes:',
    ...memories.map(
      (memory, index) =>
        `${index + 1}. ${memory.title} | ocurrencias=${memory.occurrenceCount} | guidance=${memory.guidance}`
    ),
  ].join('\n')
}
