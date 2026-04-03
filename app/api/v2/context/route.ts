import { NextRequest, NextResponse } from 'next/server'
import { buildStructuredContext } from '@/lib/v2/context'
import type { ArtifactBundle, WorkflowV2ProjectBrief } from '@/lib/v2/types'

interface ContextRequestBody {
  brief: WorkflowV2ProjectBrief
  artifacts?: ArtifactBundle
  instructions?: string[]
}

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = (await req.json()) as ContextRequestBody

  if (!body?.brief?.projectName || !body?.brief?.description || !Array.isArray(body?.brief?.objectives)) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Payload invalido. Se requiere brief con projectName, description y objectives[].',
      },
      { status: 400 }
    )
  }

  return NextResponse.json({
    ok: true,
    context: buildStructuredContext({
      brief: body.brief,
      artifacts: body.artifacts,
      instructions: body.instructions,
    }),
  })
}
