import { NextRequest, NextResponse } from 'next/server'
import { createWorkflowRepository } from '@/lib/v2/repository'
import { ensureStablePreview } from '@/lib/v2/preview'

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

  return NextResponse.json({
    ok: true,
    repositoryMode: repository.mode,
    preview: session.artifacts.preview ?? null,
    session,
  })
}

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const repository = await createWorkflowRepository()
  const session = await repository.getSession(id)

  if (!session) {
    return NextResponse.json({ ok: false, error: 'Sesion no encontrada.' }, { status: 404 })
  }

  try {
    const preview = await ensureStablePreview(session)
    const updated = await repository.updateSession(id, (current) => ({
      ...current,
      updatedAt: new Date().toISOString(),
      artifacts: {
        ...current.artifacts,
        preview,
      },
    }))

    return NextResponse.json({
      ok: true,
      repositoryMode: repository.mode,
      preview,
      session: updated ?? session,
    })
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : 'No se pudo crear la preview estable.',
      },
      { status: 500 }
    )
  }
}
