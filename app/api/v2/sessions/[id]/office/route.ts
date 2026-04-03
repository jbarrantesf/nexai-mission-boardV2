import { NextResponse } from 'next/server'
import { buildOfficeScene } from '@/lib/v2/office'
import { createWorkflowRepository } from '@/lib/v2/repository'

export const runtime = 'nodejs'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params
  const repository = await createWorkflowRepository()
  const session = await repository.getSession(id)

  if (!session) {
    return NextResponse.json({ ok: false, error: 'Sesion no encontrada.' }, { status: 404 })
  }

  const events = await repository.listEvents(id)
  const office = buildOfficeScene(session, events)

  return NextResponse.json({
    ok: true,
    repositoryMode: repository.mode,
    office,
    session,
    events,
  })
}
