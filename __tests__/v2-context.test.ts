import { describe, expect, it } from 'vitest'
import { buildStructuredContext } from '@/lib/v2/context'

describe('buildStructuredContext', () => {
  it('includes brief, contracts and instructions in the final context', () => {
    const context = buildStructuredContext({
      brief: {
        projectName: 'AI Docs',
        description: 'Analizador de documentos',
        objectives: ['Subir archivos', 'Extraer insights'],
      },
      artifacts: {
        contracts: [
          {
            name: 'Upload document',
            method: 'POST',
            path: '/api/documents',
            auth: 'session',
            requestShape: '{ file: Blob }',
            responseShape: '{ id: string }',
          },
        ],
      },
      instructions: ['Responder solo con JSON', 'No introducir Prisma'],
    })

    expect(context).toContain('## Proyecto')
    expect(context).toContain('POST /api/documents')
    expect(context).toContain('Responder solo con JSON')
  })
})
