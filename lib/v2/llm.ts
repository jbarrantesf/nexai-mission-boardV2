import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { hasAnthropicConfig, hasOpenAiConfig, readAppEnv } from '@/lib/env'
import { DEFAULT_MODEL_SELECTION, resolveModelSelection } from '@/lib/v2/models'
import type {
  ApiContract,
  LlmExecutionMode,
  ModelSelection,
  ScaffoldFile,
  WorkflowV2ProjectBrief,
} from '@/lib/v2/types'

function extractFirstCodeFence(raw: string): string | null {
  const match = raw.match(/```(?:tsx|ts|javascript|js)?\s*([\s\S]*?)```/i)
  return match?.[1]?.trim() || null
}

function looksLikeCode(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false

  return [
    /^import\s.+from\s+['"]/m,
    /^export\s+(default\s+)?function\b/m,
    /^export\s+async\s+function\b/m,
    /^function\s+\w+\(/m,
    /^type\s+\w+\s*=/m,
    /^const\s+\w+\s*=/m,
    /^return\s+\(/m,
    /<main[\s>]/,
    /NextResponse/,
  ].some((pattern) => pattern.test(trimmed))
}

function sanitizeGeneratedCode(raw: string, fallback: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return fallback

  const withoutLanguageLabel = trimmed.replace(/^(typescript|tsx|ts|javascript|js|jsx)\s*\n/i, '')

  const fenced = extractFirstCodeFence(withoutLanguageLabel)
  if (fenced && looksLikeCode(fenced)) {
    return fenced
  }

  if (looksLikeCode(withoutLanguageLabel) && !/^#{1,6}\s/m.test(withoutLanguageLabel)) {
    return withoutLanguageLabel
  }

  const lines = withoutLanguageLabel.split('\n')
  const startIndex = lines.findIndex((line) =>
    looksLikeCode(line) ||
    /^(import|export|function|type|const)\b/.test(line.trim()) ||
    /^(<main|<section|<article|<div)/.test(line.trim())
  )

  if (startIndex >= 0) {
    const candidate = lines.slice(startIndex).join('\n').trim()
    if (looksLikeCode(candidate)) {
      return candidate
    }
  }

  return fallback
}

function normalizeBackendCode(code: string): string {
  return code
    .replace(/^\s*(typescript|tsx|ts|javascript|js|jsx)\s*[\r\n]+/i, '')
    .replace(/^\s*[A-Za-z]+\s*[\r\n]+(?=\s*import\b)/, '')
    .replace(/^\s*[A-Za-z]+\s*[\r\n]+(?=\s*export\b)/, '')
    .replace(/await\s+listPrimaryRecords\s*\([^)]*\)/g, 'await listPrimaryRecords()')
    .replace(/listPrimaryRecords\s*\([^)]*\)/g, 'listPrimaryRecords()')
    .replace(
      /await\s+createPrimaryRecord\s*\(\s*[^,()]+\s*,\s*\{\s*title\s*,\s*status\s*\}\s*\)/g,
      'createPrimaryRecord(title)'
    )
    .replace(
      /await\s+createPrimaryRecord\s*\(\s*\{\s*title\s*,\s*status\s*\}\s*\)/g,
      'createPrimaryRecord(title)'
    )
    .replace(
      /createPrimaryRecord\s*\(\s*[^,()]+\s*,\s*\{\s*title\s*,\s*status\s*\}\s*\)/g,
      'createPrimaryRecord(title)'
    )
    .replace(
      /createPrimaryRecord\s*\(\s*\{\s*title\s*,\s*status\s*\}\s*\)/g,
      'createPrimaryRecord(title)'
    )
    .replace(/const\s+status\s*=\s*normalizeStatus\([^)]+\);\n\n/g, '')
    .replace(/const\s+SEGMENT\s*=\s*["'][^"']+["'];\n\n/g, '')
    .replace(
      /const\s+body\s*=\s*\(await request\.json\(\)\)\s+as\s+\{\s*score\?\:\s*number\s*\}/g,
      'const body = (await request.json()) as { score?: number; highScore?: number }'
    )
    .replace(
      /const\s+safeScore\s*=\s*Number\.isFinite\(body\.score\)\s*\?\s*Math\.max\(0,\s*Math\.floor\(body\.score\s*\?\?\s*0\)\)\s*:\s*0/g,
      'const rawScore = body.score ?? body.highScore ?? 0\n  const safeScore = Number.isFinite(rawScore) ? Math.max(0, Math.floor(rawScore)) : 0'
    )
}

function normalizeFrontendCode(code: string, fallback: string): string {
  if (/['"]use client['"]/.test(code) && /useMemo|useState|crypto\.randomUUID/.test(code)) {
    return fallback
  }

  return code
}

function backendReferenceBlock(fallback: string): string {
  return [
    'Implementacion de referencia disponible para este archivo:',
    fallback,
    '',
    'Firmas reales disponibles en lib/contract-data.ts:',
    '- export async function listPrimaryRecords(): Promise<{ items: Array<{ id: string; title: string; status: "draft" | "ready" }> }>',
    '- export function createPrimaryRecord(title: string): { id: string; title: string; status: "draft" | "ready" }',
    '',
    'No inventes overloads, segmentos, payloads extra ni firmas distintas.',
  ].join('\n')
}

function frontendReferenceBlock(fallback: string): string {
  return [
    'Implementacion de referencia disponible para este archivo:',
    fallback,
    '',
    'Firma real disponible en lib/contract-data.ts:',
    '- export async function listPrimaryRecords(): Promise<{ items: Array<{ id: string; title: string; status: "draft" | "ready" }> }>',
    '',
    'Forma preferida:',
    '- Server Component',
    '- export default async function Page()',
    '- const data = await listPrimaryRecords()',
    '- render simple, completo y compilable',
  ].join('\n')
}

function runtimeGuardrailsBlock(): string {
  return [
    'Guardrails obligatorios del runtime actual:',
    '- el scaffold base corre sobre Next.js App Router',
    '- backend en app/api/* con route handlers de Next.js, no Express ni NestJS',
    '- persistencia y acceso a datos orientados a helpers simples o Supabase JS; no Prisma',
    '- evitar recomendar librerias o servicios no presentes en el runtime base salvo que sean opcionales y claramente futuras',
    '- optimizar primero para build verde, coherencia del scaffold y smoke tests locales',
    '- proponer una arquitectura implementable hoy por este pipeline, no una idealizada fuera del sistema',
  ].join('\n')
}

function currentScaffoldBlock(contracts: ApiContract[]): string {
  const primaryRoute = contracts[0]?.path ?? '/api/records'

  return [
    'Scaffold materializable hoy por defecto:',
    '- package.json',
    '- tsconfig.json',
    '- app/layout.tsx',
    '- app/page.tsx',
    `- app${primaryRoute}/route.ts`,
    '- lib/contract-data.ts',
    '- lib/contracts.ts',
    '',
    'Reglas de arquitectura para esta fase:',
    '- describe solo capas y archivos que el scaffold actual ya materializa',
    '- no presentar middleware.ts, lib/services/*, lib/db/*, lib/auth/* o componentes adicionales como si ya existieran',
    '- si quieres proponer extensiones, hazlo bajo una seccion explicita llamada "Siguiente iteracion"',
    '- la arquitectura base debe corresponder 1:1 con el scaffold inicial real',
  ].join('\n')
}

function currentStrategyBlock(contracts: ApiContract[]): string {
  const primaryRoute = contracts[0]?.path ?? '/api/records'

  return [
    'Superficie real que el pipeline puede materializar hoy:',
    '- app/layout.tsx',
    '- app/page.tsx',
    `- app${primaryRoute}/route.ts`,
    '- lib/contract-data.ts',
    '- lib/contracts.ts',
    '',
    'Reglas para la estrategia:',
    '- no presentar lib/auth/*, lib/db/*, lib/tasks/*, lib/activity/*, middleware.ts ni capas extras como parte de la base actual',
    '- si propones esos elementos, deben ir en una seccion separada llamada "Siguiente iteracion"',
    '- la recomendacion principal debe partir del scaffold actual y de sus archivos reales',
  ].join('\n')
}

function getAnthropicClient(): Anthropic | null {
  const env = readAppEnv()
  if (!env.anthropicApiKey) return null
  return new Anthropic({ apiKey: env.anthropicApiKey })
}

function getOpenAiClient(): OpenAI | null {
  const env = readAppEnv()
  if (!env.openaiApiKey) return null
  return new OpenAI({ apiKey: env.openaiApiKey })
}

function briefBlock(brief: WorkflowV2ProjectBrief): string {
  return [
    `Proyecto: ${brief.projectName}`,
    `Descripcion: ${brief.description}`,
    'Objetivos:',
    ...brief.objectives.map((objective, index) => `${index + 1}. ${objective}`),
    ...(brief.constraints?.length ? ['', 'Restricciones:', ...brief.constraints.map((constraint) => `- ${constraint}`)] : []),
    brief.additionalContext ? `Contexto adicional: ${brief.additionalContext}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

function isInteractiveGameBrief(brief: WorkflowV2ProjectBrief): boolean {
  const haystack = `${brief.projectName} ${brief.description} ${brief.objectives.join(' ')}`.toLowerCase()

  return [
    'tetris',
    'juego',
    'game',
    'game loop',
    'canvas',
    'keyboard',
    'teclado',
    'tetromino',
    'board 10x20',
    'tablero 10x20',
    'rotar piezas',
    'lineas completas',
  ].some((token) => haystack.includes(token))
}

function interactiveGameGuardrailsBlock(): string {
  return [
    'Modo detectado: app interactiva / juego.',
    'No convertir este brief en dashboard, CRUD, lista de registros ni gestor de items.',
    'La prioridad es un loop de juego funcional, input de teclado, colisiones, render y estado de partida.',
    'Si existe una API, debe ser secundaria y de soporte; no puede convertirse en el centro del producto.',
    'La pagina principal debe ser jugable de verdad y no solo describir el juego.',
  ].join('\n')
}

async function generateWithAnthropic(
  modelSelection: ModelSelection,
  system: string,
  user: string
): Promise<string | null> {
  if (!hasAnthropicConfig()) return null

  const client = getAnthropicClient()
  if (!client) return null

  const response = await client.messages.create({
    model: modelSelection.model,
    max_tokens: 1400,
    system,
    messages: [{ role: 'user', content: user }],
  })

  return response.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim()
}

async function generateWithOpenAi(
  modelSelection: ModelSelection,
  system: string,
  user: string
): Promise<string | null> {
  if (!hasOpenAiConfig()) return null

  const client = getOpenAiClient()
  if (!client) return null

  const response = await client.responses.create({
    model: modelSelection.model,
    input: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  })

  const text = response.output_text?.trim()
  return text || null
}

async function generateText(
  selection: ModelSelection,
  system: string,
  user: string
): Promise<string | null> {
  if (selection.provider === 'anthropic') {
    return generateWithAnthropic(selection, system, user)
  }

  return generateWithOpenAi(selection, system, user)
}

async function generateWithSelection(
  requestedSelection: ModelSelection | undefined,
  system: string,
  user: string,
  fallback: string,
  outputMode: 'text' | 'code' | 'backend-code' | 'frontend-code' = 'text'
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const modelSelection = resolveModelSelection(requestedSelection ?? DEFAULT_MODEL_SELECTION)

  try {
    const text = await generateText(modelSelection, system, user)
    if (text) {
      const sanitized =
        outputMode === 'text'
          ? text
          : sanitizeGeneratedCode(text, fallback)
      const normalized =
        outputMode === 'backend-code'
          ? normalizeBackendCode(sanitized)
          : outputMode === 'frontend-code'
            ? normalizeFrontendCode(sanitized, fallback)
            : sanitized

      return {
        mode: modelSelection.provider,
        text: normalized,
        modelSelection,
      }
    }
  } catch {
    // fallback below
  }

  return {
    mode: 'deterministic',
    text: fallback,
    modelSelection: resolveModelSelection(requestedSelection ?? modelSelection),
  }
}

export async function generateKickoffStrategy(
  brief: WorkflowV2ProjectBrief,
  fallback: string,
  learnedFailureMemories = '',
  requestedSelection?: ModelSelection
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const isInteractiveGame = isInteractiveGameBrief(brief)
  const contracts = [
    {
      method: 'GET',
      path: `/api/${brief.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/(^_|_$)/g, '') || 'records'}`,
      auth: 'session',
    } as ApiContract,
  ]

  const system = [
    'Eres ORBIT, un orquestador senior de software.',
    'Tu tarea es convertir un brief en una estrategia de ejecucion concreta.',
    'Responde en markdown breve, orientado a accion y calidad de build/deploy.',
    'Debes respetar estrictamente el runtime real del pipeline y no proponer stacks fuera de ese marco.',
    'No debes tratar capas futuras como si ya fueran parte del scaffold actual.',
  ].join(' ')

  const user = [
    briefBlock(brief),
    '',
    'Genera una estrategia ejecutiva con:',
    '- stack recomendado',
    '- riesgos tecnicos',
    '- enfoque de calidad',
    '- siguiente fase inmediata',
    '',
    runtimeGuardrailsBlock(),
    '',
    ...(isInteractiveGame ? [interactiveGameGuardrailsBlock(), ''] : []),
    currentStrategyBlock(contracts),
    '',
    learnedFailureMemories,
  ].join('\n')

  return generateWithSelection(requestedSelection, system, user, fallback)
}

export async function generateArchitectureNarrative(
  brief: WorkflowV2ProjectBrief,
  contracts: ApiContract[],
  fallback: string,
  learnedFailureMemories = '',
  requestedSelection?: ModelSelection
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const isInteractiveGame = isInteractiveGameBrief(brief)
  const system = [
    'Eres ARCH, arquitecto de software.',
    'Tu tarea es producir una arquitectura concreta, clara y implementable.',
    'Optimiza para coherencia entre contratos, scaffold y facilidad de validacion.',
    'Solo puedes proponer una arquitectura compatible con Next.js App Router y route handlers del scaffold actual.',
    'No debes describir archivos o capas inexistentes como parte de la base actual.',
  ].join(' ')

  const user = [
    briefBlock(brief),
    '',
    'Contratos existentes:',
    ...contracts.map((contract) =>
      `- ${contract.method} ${contract.path} (${contract.auth}) | request: ${contract.requestShape ?? 'n/a'} | response: ${contract.responseShape ?? 'n/a'}`
    ),
    '',
    'Genera una arquitectura breve con:',
    '- capas del sistema',
    '- ADRs principales',
    '- decisiones para minimizar fallos de build/deploy',
    '- como frontend y backend se alinean con estos contratos',
    '',
    runtimeGuardrailsBlock(),
    '',
    ...(isInteractiveGame ? [interactiveGameGuardrailsBlock(), ''] : []),
    currentScaffoldBlock(contracts),
    '',
    learnedFailureMemories,
  ].join('\n')

  return generateWithSelection(requestedSelection, system, user, fallback)
}

export async function generateBackendImplementation(
  brief: WorkflowV2ProjectBrief,
  contracts: ApiContract[],
  fallback: string,
  requestedSelection?: ModelSelection
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const isInteractiveGame = isInteractiveGameBrief(brief)
  const system = [
    'Eres BACK, backend engineer senior.',
    'Genera codigo funcional para una ruta API y su servicio asociado.',
    'Prioriza simplicidad, consistencia con contratos y build stability.',
  ].join(' ')

  const user = [
    briefBlock(brief),
    '',
    'Contratos:',
    ...contracts.map((contract) => `- ${contract.method} ${contract.path} -> ${contract.responseShape ?? 'response'}`),
    '',
    ...(isInteractiveGame
      ? [
          interactiveGameGuardrailsBlock(),
          'Si implementas una API, debe ser solo de soporte para score, high score o estado auxiliar.',
          'No conviertas esta ruta en CRUD generico de records, tasks, items ni drafts.',
          '',
        ]
      : []),
    'Debes devolver unicamente el contenido completo de un archivo TypeScript para la ruta API principal.',
    'Objetivo exacto: implementar app/api/<segment>/route.ts para Next.js App Router.',
    'Reglas obligatorias:',
    '- solo codigo TypeScript',
    '- sin markdown',
    '- sin explicaciones',
    '- sin fences',
    '- usar NextResponse de next/server',
    '- no usar Express, NestJS, Prisma ni otros frameworks',
    '- no agregar dependencias nuevas',
    '- reutilizar createPrimaryRecord y listPrimaryRecords desde lib/contract-data',
    '- incluir handlers GET y POST consistentes con los contratos',
    '- usar exactamente las firmas reales de los helpers existentes',
    '',
    backendReferenceBlock(fallback),
  ].join('\n')

  return generateWithSelection(requestedSelection, system, user, fallback, 'backend-code')
}

export async function generateFrontendImplementation(
  brief: WorkflowV2ProjectBrief,
  fallback: string,
  requestedSelection?: ModelSelection
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const isInteractiveGame = isInteractiveGameBrief(brief)
  const system = [
    'Eres FRONT, frontend engineer senior.',
    'Genera UI funcional, clara y conectada a datos existentes.',
    'Optimiza para legibilidad y cero placeholders.',
  ].join(' ')

  const user = [
    briefBlock(brief),
    '',
    ...(isInteractiveGame
      ? [
          interactiveGameGuardrailsBlock(),
          'Debes entregar una pagina jugable de verdad.',
          'Requisitos minimos si el brief pide un juego:',
          '- tablero visible',
          '- estado del juego en memoria',
          '- loop de juego o caida automatica',
          '- controles de teclado',
          '- colisiones y limites',
          '- score, game over y reinicio',
          '',
        ]
      : []),
    'Debes devolver unicamente el contenido completo de app/page.tsx.',
    'Reglas obligatorias:',
    '- solo codigo TSX',
    '- sin markdown',
    '- sin explicaciones',
    '- sin fences',
    ...(isInteractiveGame
      ? [
          '- usar `use client` porque el juego requiere interaccion y estado vivo',
          '- no renderizar listas CRUD, tarjetas de registros ni items administrativos',
          '- si muestras metadata, debe ser secundaria al juego mismo',
        ]
      : [
          '- usar listPrimaryRecords desde lib/contract-data',
          '- usar exactamente await listPrimaryRecords() sin argumentos',
          '- preferir Server Component; no usar hooks ni `use client` salvo que sea imprescindible',
        ]),
    '- no usar lucide-react ni otras dependencias no declaradas',
    '- no usar placeholders ni texto para desarrolladores',
    '- renderizar una pagina util y completa para el proyecto',
    '- mantener compatibilidad con Next.js App Router',
    '',
    frontendReferenceBlock(fallback),
  ].join('\n')

  return generateWithSelection(requestedSelection, system, user, fallback, 'frontend-code')
}

export async function generateBackendRepair(
  brief: WorkflowV2ProjectBrief,
  contracts: ApiContract[],
  currentContent: string,
  errorContext: string,
  fallback: string,
  requestedSelection?: ModelSelection
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const system = [
    'Eres BACK en modo code-fix.',
    'Recibes un archivo backend actual y errores reales de compilacion o smoke tests.',
    'Debes devolver solo codigo TypeScript corregido para ese archivo.',
    'No expliques nada. No uses fences. Prioriza build stability.',
  ].join(' ')

  const user = [
    briefBlock(brief),
    '',
    'Contratos:',
    ...contracts.map((contract) => `- ${contract.method} ${contract.path} -> ${contract.responseShape ?? 'response'}`),
    '',
    'Errores reales:',
    errorContext,
    '',
    backendReferenceBlock(fallback),
    '',
    'Archivo actual:',
    currentContent,
    '',
    'Devuelve el archivo corregido completo.',
  ].join('\n')

  return generateWithSelection(requestedSelection, system, user, fallback, 'backend-code')
}

export async function generateFrontendRepair(
  brief: WorkflowV2ProjectBrief,
  currentContent: string,
  errorContext: string,
  fallback: string,
  requestedSelection?: ModelSelection
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const system = [
    'Eres FRONT en modo code-fix.',
    'Recibes una pagina actual y errores reales de compilacion o smoke tests.',
    'Debes devolver solo codigo TSX corregido para ese archivo.',
    'No expliques nada. No uses fences. Prioriza build stability y render correcto.',
  ].join(' ')

  const user = [
    briefBlock(brief),
    '',
    'Errores reales:',
    errorContext,
    '',
    frontendReferenceBlock(fallback),
    '',
    'Archivo actual:',
    currentContent,
    '',
    'Devuelve el archivo corregido completo.',
  ].join('\n')

  return generateWithSelection(requestedSelection, system, user, fallback, 'frontend-code')
}

export async function generateSecurityNotes(
  brief: WorkflowV2ProjectBrief,
  fallback: string,
  requestedSelection?: ModelSelection
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const system = [
    'Eres SEC, security reviewer.',
    'Produce guidance accionable y breve.',
    'Optimiza para evitar fallos de despliegue y leaks de credenciales.',
  ].join(' ')

  const user = [
    briefBlock(brief),
    '',
    'Genera 4-6 lineas de guidance de seguridad para este proyecto.',
  ].join('\n')

  return generateWithSelection(requestedSelection, system, user, fallback)
}

export async function generateReviewNarrative(
  brief: WorkflowV2ProjectBrief,
  scaffold: ScaffoldFile[],
  validationSummary: string,
  fallback: string,
  requestedSelection?: ModelSelection
): Promise<{ mode: LlmExecutionMode; text: string; modelSelection: ModelSelection }> {
  const system = [
    'Eres ORBIT en modo review final.',
    'Resumes el estado del proyecto despues de validaciones deterministas.',
    'Tu respuesta debe ser breve, concreta y orientada a readiness.',
  ].join(' ')

  const user = [
    briefBlock(brief),
    '',
    `Archivos en scaffold: ${scaffold.length}`,
    '',
    'Resumen de validacion:',
    validationSummary,
    '',
    'Genera un veredicto ejecutivo de review.',
  ].join('\n')

  return generateWithSelection(requestedSelection, system, user, fallback)
}
