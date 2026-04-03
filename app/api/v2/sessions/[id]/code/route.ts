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

  const scaffold = session.artifacts.scaffold ?? []

  if (scaffold.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'La sesion no tiene codigo materializado para exportar.' },
      { status: 404 }
    )
  }

  const payload = {
    sessionId: session.id,
    projectName: session.artifacts.brief?.projectName ?? session.id,
    stage: session.stage,
    exportedAt: new Date().toISOString(),
    files: scaffold,
  }

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${session.id}-code.json"`,
    },
  })
}
