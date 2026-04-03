import { NextRequest, NextResponse } from 'next/server'
import { createWorkflowRepository } from '@/lib/v2/repository'
import { runFullWorkflow } from '@/lib/v2/workflow'
import type { WorkflowV2ProjectBrief } from '@/lib/v2/types'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const repository = await createWorkflowRepository()
  const brief = (await req.json()) as WorkflowV2ProjectBrief

  if (!brief?.projectName || !brief?.description || !Array.isArray(brief?.objectives)) {
    return NextResponse.json(
      { ok: false, error: 'Se requiere projectName, description y objectives[] para correr el workflow.' },
      { status: 400 }
    )
  }

  const result = await runFullWorkflow(brief, repository)
  if (!result.session) {
    return NextResponse.json({ ok: false, error: 'No se pudo completar el workflow.' }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    repositoryMode: repository.mode,
    llmMode: result.session.llmMode ?? 'deterministic',
    session: result.session,
  })
}
