import { NextRequest, NextResponse } from 'next/server'
import { parseScaffold } from '@/lib/v2/artifacts'
import { formatValidationReport, validateScaffold } from '@/lib/v2/validators'
import type { ScaffoldFile } from '@/lib/v2/types'

interface ValidationRequestBody {
  scaffold?: string
  files?: ScaffoldFile[]
}

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = (await req.json()) as ValidationRequestBody
  const files = Array.isArray(body.files) ? body.files : parseScaffold(body.scaffold ?? '')

  if (files.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: 'No se encontraron archivos validos para analizar.',
      },
      { status: 400 }
    )
  }

  const report = validateScaffold(files)

  return NextResponse.json({
    ok: true,
    report,
    summary: formatValidationReport(report),
  })
}
