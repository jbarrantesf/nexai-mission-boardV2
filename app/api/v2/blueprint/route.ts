import { NextResponse } from 'next/server'
import { WORKFLOW_V2_BLUEPRINT } from '@/lib/v2/blueprint'

export const runtime = 'nodejs'

export async function GET() {
  return NextResponse.json({
    ok: true,
    blueprint: WORKFLOW_V2_BLUEPRINT,
  })
}
