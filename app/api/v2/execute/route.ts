import { NextRequest, NextResponse } from 'next/server'
import { createWorkflowRepository } from '@/lib/v2/repository'
import { advanceExecute } from '@/lib/v2/workflow'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const repository = await createWorkflowRepository()
  const body = (await req.json()) as { sessionId?: string }

  if (!body.sessionId) {
    return NextResponse.json({ ok: false, error: 'sessionId es requerido.' }, { status: 400 })
  }

  const result = await advanceExecute(body.sessionId, repository)
  if (!result.session) {
    return NextResponse.json(
      { ok: false, error: 'La sesion debe pasar por architecture antes de execute.' },
      { status: 400 }
    )
  }

  return NextResponse.json({
    ok: true,
    repositoryMode: repository.mode,
    session: result.session,
  })
}
