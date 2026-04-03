import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { hasSupabaseConfig } from '@/lib/env'
import { isPreviewHealthy } from '@/lib/v2/preview'
import { createWorkflowRepository } from '@/lib/v2/repository'
import type {
  OrbitCapabilityStatus,
  OrbitCommandCapability,
  OrbitCommandCenterState,
  OrbitMonitoredProject,
  OrbitPermissionRule,
  WorkflowSession,
} from '@/lib/v2/types'
import { isSupabaseReady } from '@/lib/supabase/server'

const ACTIVE_WINDOW_MS = 10 * 60 * 1000

function safeCommand(command: string, cwd: string) {
  try {
    return execSync(command, { cwd, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}

function sessionStatus(session: WorkflowSession): OrbitMonitoredProject['status'] {
  const passedBuild = session.stage === 'review' && session.validation?.valid === true && session.artifacts.buildReport?.status === 'passed'
  const passedFunctionalQa = session.artifacts.functionalQa?.status === 'passed'
  const completed = passedBuild && (passedFunctionalQa || typeof session.artifacts.functionalQa === 'undefined')

  if (completed) return 'completed'
  if (Date.now() - new Date(session.updatedAt).getTime() < ACTIVE_WINDOW_MS) return 'active'
  return 'pending'
}

async function previewStatus(session: WorkflowSession): Promise<OrbitMonitoredProject['previewStatus']> {
  if (!session.artifacts.preview) return 'none'
  return (await isPreviewHealthy(session.artifacts.preview)) ? 'online' : 'offline'
}

function buildPermissionRule(
  scope: OrbitPermissionRule['scope'],
  label: string,
  level: OrbitPermissionRule['level'],
  status: OrbitCapabilityStatus,
  summary: string,
  allowedActions: string[],
  approvalRequiredActions: string[],
  blockers: string[] = []
): OrbitPermissionRule {
  return {
    scope,
    label,
    level,
    status,
    summary,
    allowedActions,
    approvalRequiredActions,
    blockers,
  }
}

export async function buildOrbitCommandCenterState(): Promise<OrbitCommandCenterState> {
  const projectRoot = process.cwd()
  const repository = await createWorkflowRepository()
  const sessions = await repository.listSessions()

  const nodePath = safeCommand('command -v node', projectRoot)
  const npmPath = safeCommand('command -v npm', projectRoot)
  const vercelCliPath = safeCommand('command -v vercel', projectRoot)
  const ghPath = safeCommand('command -v gh', projectRoot)
  const isGitRepo = safeCommand('git rev-parse --is-inside-work-tree', projectRoot) === 'true'
  const gitRemote = isGitRepo ? safeCommand('git remote get-url origin', projectRoot) : ''
  const vercelProjectJsonPath = path.join(projectRoot, '.vercel', 'project.json')
  const hasVercelLink = fs.existsSync(vercelProjectJsonPath)
  const supabaseConfigured = hasSupabaseConfig()
  const supabaseReady = supabaseConfigured ? await isSupabaseReady() : false

  const capabilities: OrbitCommandCapability[] = [
    {
      scope: 'local',
      label: 'Local workspace',
      status: nodePath && npmPath ? 'ready' : 'partial',
      summary: nodePath && npmPath ? 'ORBIT puede inspeccionar, editar, compilar y levantar previews locales.' : 'El workspace existe, pero faltan binarios base para ejecutar el flujo completo.',
      details: [
        `Workspace: ${projectRoot}`,
        nodePath ? `Node detectado: ${nodePath}` : 'Node no detectado.',
        npmPath ? `npm detectado: ${npmPath}` : 'npm no detectado.',
      ],
    },
    {
      scope: 'github',
      label: 'GitHub',
      status: isGitRepo && gitRemote && ghPath ? 'ready' : isGitRepo ? 'partial' : 'unavailable',
      summary:
        isGitRepo && gitRemote && ghPath
          ? 'ORBIT puede inspeccionar repositorio, ramificar y publicar cambios con soporte CLI.'
          : isGitRepo
            ? 'Hay estructura git parcial, pero faltan remoto o CLI para un ciclo completo con GitHub.'
            : 'No hay repositorio git inicializado en este proyecto.',
      details: [
        isGitRepo ? 'Repositorio git detectado.' : 'Repositorio git no detectado.',
        gitRemote ? `Remote origin: ${gitRemote}` : 'No se detectó remote origin.',
        ghPath ? `gh detectado: ${ghPath}` : 'gh CLI no detectado.',
      ],
    },
    {
      scope: 'supabase',
      label: 'Supabase',
      status: supabaseReady ? 'ready' : supabaseConfigured ? 'partial' : 'unavailable',
      summary:
        supabaseReady
          ? 'ORBIT puede persistir sesiones, eventos y memoria operativa en Supabase.'
          : supabaseConfigured
            ? 'Supabase está configurado, pero el schema o la conectividad no están listos del todo.'
            : 'Supabase no está configurado en este runtime.',
      details: [
        supabaseConfigured ? 'Variables de Supabase detectadas.' : 'Faltan variables de Supabase.',
        supabaseReady ? 'Lectura de workflow_v2_sessions confirmada.' : 'No se pudo confirmar readiness de workflow_v2_sessions.',
      ],
    },
    {
      scope: 'vercel',
      label: 'Vercel',
      status: hasVercelLink && vercelCliPath ? 'ready' : hasVercelLink || vercelCliPath ? 'partial' : 'unavailable',
      summary:
        hasVercelLink && vercelCliPath
          ? 'ORBIT puede operar previews y despliegues desde un proyecto Vercel enlazado.'
          : hasVercelLink || vercelCliPath
            ? 'Hay piezas de Vercel disponibles, pero falta el enlace o el CLI para un flujo completo.'
            : 'No se detectó enlace local con Vercel ni CLI disponible.',
      details: [
        hasVercelLink ? `Proyecto enlazado: ${vercelProjectJsonPath}` : 'No se detectó .vercel/project.json.',
        vercelCliPath ? `vercel detectado: ${vercelCliPath}` : 'vercel CLI no detectado.',
      ],
    },
  ]

  const permissions: OrbitPermissionRule[] = [
    buildPermissionRule(
      'local',
      'Local workspace',
      'execute-safe',
      capabilities.find((item) => item.scope === 'local')?.status ?? 'partial',
      'ORBIT puede desarrollar, compilar, probar y monitorear el workspace local de principio a fin.',
      ['Leer y editar archivos', 'Ejecutar lint, typecheck y build', 'Levantar previews locales', 'Inspeccionar procesos y logs'],
      ['Borrar artefactos o directorios críticos', 'Reemplazar trabajo del usuario sin confirmación'],
      nodePath && npmPath ? [] : ['Node o npm no detectados para ejecución completa.']
    ),
    buildPermissionRule(
      'github',
      'GitHub',
      'execute-safe',
      capabilities.find((item) => item.scope === 'github')?.status ?? 'unavailable',
      'ORBIT puede usar GitHub para versionado y revisión, pero producción de cambios sensibles debe seguir bajo supervisión del CEO.',
      ['Leer estado del repo', 'Crear ramas de trabajo', 'Preparar commits y PRs', 'Inspeccionar issues y comentarios'],
      ['Push a main', 'Cerrar PRs o borrar ramas compartidas'],
      isGitRepo ? [] : ['No hay repositorio git inicializado.']
    ),
    buildPermissionRule(
      'supabase',
      'Supabase',
      'execute-sensitive',
      capabilities.find((item) => item.scope === 'supabase')?.status ?? 'unavailable',
      'ORBIT puede monitorear persistencia y consultar el estado operativo. Cambios estructurales de base de datos deben quedar supervisados.',
      ['Consultar sesiones, eventos y memoria', 'Validar readiness del schema', 'Leer estado operativo'],
      ['Aplicar migraciones destructivas', 'Borrar datos o tablas productivas'],
      supabaseConfigured ? [] : ['Supabase no está configurado en este entorno.']
    ),
    buildPermissionRule(
      'vercel',
      'Vercel',
      'execute-sensitive',
      capabilities.find((item) => item.scope === 'vercel')?.status ?? 'unavailable',
      'ORBIT puede monitorear previews y despliegues. Producción debe mantenerse con aprobación explícita.',
      ['Inspeccionar previews', 'Reactivar previews locales', 'Preparar deploy preview'],
      ['Deploy a producción', 'Modificar variables críticas o promover releases'],
      hasVercelLink || vercelCliPath ? [] : ['No hay enlace local a Vercel ni CLI disponible.']
    ),
  ]

  const projects: OrbitMonitoredProject[] = await Promise.all(
    sessions.map(async (session) => ({
      sessionId: session.id,
      projectName: session.artifacts.brief?.projectName ?? session.id,
      stage: session.stage,
      status: sessionStatus(session),
      previewStatus: await previewStatus(session),
      previewUrl: session.artifacts.preview?.url,
      updatedAt: session.updatedAt,
    }))
  )

  return {
    updatedAt: new Date().toISOString(),
    operatingMode: 'supervised-autonomous',
    permissions,
    capabilities,
    guardrails: [
      'ORBIT puede observar todo el pipeline, pero no debe ejecutar acciones destructivas sin aprobación del CEO.',
      'Deploy a producción, cambios destructivos de base de datos y push directo a ramas críticas requieren aprobación explícita.',
      'El workspace local, previews, build y monitoreo end-to-end se consideran zona segura de ejecución autónoma.',
    ],
    projects,
  }
}
