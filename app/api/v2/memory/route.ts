import { NextResponse } from 'next/server'
import { createWorkflowRepository } from '@/lib/v2/repository'

export const runtime = 'nodejs'

export async function GET() {
  const repository = await createWorkflowRepository()

  return NextResponse.json({
    ok: true,
    repositoryMode: repository.mode,
    memories: await repository.listFailureMemories(12),
  })
}
