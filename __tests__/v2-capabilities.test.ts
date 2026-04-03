import { describe, expect, it } from 'vitest'
import { getRuntimeCapabilities } from '@/lib/v2/capabilities'

describe('v2 capabilities', () => {
  it('returns provider and model capabilities', async () => {
    const capabilities = await getRuntimeCapabilities()

    expect(capabilities.providers.length).toBeGreaterThan(0)
    expect(capabilities.models.length).toBeGreaterThan(0)
    expect(capabilities.services.length).toBeGreaterThan(0)
    expect(Array.isArray(capabilities.missingKeys)).toBe(true)
    expect(capabilities.models.every((model) => typeof model.available === 'boolean')).toBe(true)
    expect(capabilities.services.every((service) => ['ready', 'configured', 'missing'].includes(service.status))).toBe(true)
  })
})
