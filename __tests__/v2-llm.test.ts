import { describe, expect, it } from 'vitest'
import { generateArchitectureNarrative, generateKickoffStrategy } from '@/lib/v2/llm'
import { resolveModelSelection } from '@/lib/v2/models'

const brief = {
  projectName: 'AI Docs Hub',
  description: 'Gestiona documentos y genera hallazgos.',
  objectives: ['Subir', 'Analizar', 'Revisar'],
}

describe('v2 llm fallback', () => {
  it('falls back to deterministic strategy when api key is missing', async () => {
    const result = await generateKickoffStrategy(
      brief,
      'fallback strategy',
      '',
      resolveModelSelection({ provider: 'openai', model: 'gpt-5.4' })
    )

    expect(result.mode).toBe('deterministic')
    expect(result.text).toBe('fallback strategy')
    expect(result.modelSelection.provider).toBe('openai')
  })

  it('falls back to deterministic architecture when api key is missing', async () => {
    const result = await generateArchitectureNarrative(
      brief,
      [
        {
          name: 'List',
          method: 'GET',
          path: '/api/items',
          auth: 'session',
        },
      ],
      'fallback architecture',
      '',
      resolveModelSelection({ provider: 'anthropic', model: 'claude-sonnet-4-5' })
    )

    expect(result.mode).toBe('deterministic')
    expect(result.text).toBe('fallback architecture')
    expect(result.modelSelection.provider).toBe('anthropic')
  })
})
