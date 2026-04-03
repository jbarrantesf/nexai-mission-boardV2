import { NextRequest, NextResponse } from 'next/server'
import { createWorkflowRepository } from '@/lib/v2/repository'

export const runtime = 'nodejs'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const repository = await createWorkflowRepository()
  const session = await repository.getSession(id)

  if (!session) {
    return NextResponse.json({ ok: false, error: 'Sesion no encontrada.' }, { status: 404 })
  }

  const events = await repository.listEvents(id)

  return NextResponse.json({
    ok: true,
    repositoryMode: repository.mode,
    events,
  })
}
