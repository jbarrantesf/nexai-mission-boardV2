import { NextResponse } from 'next/server'
import { buildOrbitCommandCenterState } from '@/lib/v2/orbit-command-center'

export const dynamic = 'force-dynamic'

export async function GET() {
  const state = await buildOrbitCommandCenterState()

  return NextResponse.json({
    ok: true,
    commandCenter: state,
  })
}
