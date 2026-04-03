import { NextRequest, NextResponse } from 'next/server'
import { createWorkflowRepository } from '@/lib/v2/repository'
import { kickoffSession } from '@/lib/v2/workflow'
import type { WorkflowV2ProjectBrief } from '@/lib/v2/types'

export const runtime = 'nodejs'

export async function GET() {
  return NextResponse.json({
    ok: true,
    message: 'Use POST para crear una sesion de kickoff v2.',
  })
}

export async function POST(req: NextRequest) {
  const repository = await createWorkflowRepository()
  const brief = (await req.json()) as WorkflowV2ProjectBrief

  if (!brief?.projectName || !brief?.description || !Array.isArray(brief?.objectives)) {
    return NextResponse.json(
      { ok: false, error: 'Se requiere projectName, description y objectives[] para iniciar kickoff.' },
      { status: 400 }
    )
  }

  const result = await kickoffSession(brief, repository)

  return NextResponse.json({
    ok: true,
    repositoryMode: repository.mode,
    llmMode: result.llmMode,
    session: result.session,
  })
}
