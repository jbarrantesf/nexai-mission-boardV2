import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MODEL_SELECTION,
  MODEL_CATALOG,
  resolveAgentModelSelections,
  resolveModelForAgent,
  resolveModelSelection,
} from '@/lib/v2/models'

describe('v2 model catalog', () => {
  it('contains anthropic and openai options', () => {
    expect(MODEL_CATALOG.some((option) => option.provider === 'anthropic')).toBe(true)
    expect(MODEL_CATALOG.some((option) => option.provider === 'openai')).toBe(true)
  })

  it('resolves a valid selection', () => {
    const selection = resolveModelSelection({ provider: 'openai', model: 'gpt-5.4' })

    expect(selection.provider).toBe('openai')
    expect(selection.model).toBe('gpt-5.4')
  })

  it('falls back to default selection for invalid input', () => {
    const selection = resolveModelSelection({ provider: 'openai', model: 'does-not-exist' })

    expect(selection).toEqual(DEFAULT_MODEL_SELECTION)
  })

  it('resolves overrides per agent', () => {
    const selections = resolveAgentModelSelections({
      orbit: { provider: 'openai', model: 'gpt-5.4', label: 'GPT-5.4' },
      arch: { provider: 'anthropic', model: 'claude-opus-4-1', label: 'Claude Opus 4.1' },
    })

    expect(selections.orbit?.model).toBe('gpt-5.4')
    expect(selections.arch?.model).toBe('claude-opus-4-1')
  })

  it('prefers agent override over global selection', () => {
    const selection = resolveModelForAgent(
      'orbit',
      { provider: 'anthropic', model: 'claude-sonnet-4-5' },
      { orbit: { provider: 'openai', model: 'gpt-5.4', label: 'GPT-5.4' } }
    )

    expect(selection.provider).toBe('openai')
    expect(selection.model).toBe('gpt-5.4')
  })
})
