import { NextResponse } from 'next/server'
import { getRuntimeCapabilities } from '@/lib/v2/capabilities'

export const runtime = 'nodejs'

export async function GET() {
  return NextResponse.json({
    ok: true,
    capabilities: await getRuntimeCapabilities(),
  })
}
