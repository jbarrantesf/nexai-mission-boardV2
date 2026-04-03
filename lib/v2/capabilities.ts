import { hasAnthropicConfig, hasOpenAiConfig, hasSupabaseConfig } from '@/lib/env'
import { isSupabaseReady } from '@/lib/supabase/server'
import { MODEL_CATALOG } from '@/lib/v2/models'
import type { ModelOption, ModelProvider } from '@/lib/v2/types'

export interface ModelCapability extends ModelOption {
  available: boolean
  fallbackReason?: string
}

export interface ProviderCapability {
  provider: ModelProvider
  available: boolean
  reason?: string
}

export interface RuntimeCapabilities {
  providers: ProviderCapability[]
  models: ModelCapability[]
  services: Array<{
    id: 'anthropic' | 'openai' | 'supabase'
    available: boolean
    status: 'ready' | 'configured' | 'missing'
    reason?: string
  }>
  missingKeys: string[]
}

export async function getRuntimeCapabilities(): Promise<RuntimeCapabilities> {
  const providerAvailability: Record<ModelProvider, boolean> = {
    anthropic: hasAnthropicConfig(),
    openai: hasOpenAiConfig(),
  }
  const supabaseConfigured = hasSupabaseConfig()
  const supabaseReady = supabaseConfigured ? await isSupabaseReady() : false

  const providerReasons: Record<ModelProvider, string> = {
    anthropic: 'Falta ANTHROPIC_API_KEY, se usara fallback deterministic.',
    openai: 'Falta OPENAI_API_KEY, se usara fallback deterministic.',
  }

  return {
    providers: (Object.keys(providerAvailability) as ModelProvider[]).map((provider) => ({
      provider,
      available: providerAvailability[provider],
      reason: providerAvailability[provider] ? undefined : providerReasons[provider],
    })),
    models: MODEL_CATALOG.map((model) => ({
      ...model,
      available: providerAvailability[model.provider],
      fallbackReason: providerAvailability[model.provider] ? undefined : providerReasons[model.provider],
    })),
    services: [
      {
        id: 'anthropic',
        available: hasAnthropicConfig(),
        status: hasAnthropicConfig() ? 'ready' : 'missing',
        reason: hasAnthropicConfig() ? undefined : 'Configura ANTHROPIC_API_KEY para habilitar modelos Claude.',
      },
      {
        id: 'openai',
        available: hasOpenAiConfig(),
        status: hasOpenAiConfig() ? 'ready' : 'missing',
        reason: hasOpenAiConfig() ? undefined : 'Configura OPENAI_API_KEY para habilitar GPT-5.4 y Codex.',
      },
      {
        id: 'supabase',
        available: supabaseReady,
        status: supabaseReady ? 'ready' : supabaseConfigured ? 'configured' : 'missing',
        reason: supabaseReady
          ? undefined
          : supabaseConfigured
            ? 'Supabase esta configurado, pero el schema v2 aun no responde. Aplica /supabase/schema.sql para habilitar persistencia durable.'
            : 'Configura NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY para persistencia durable.',
      },
    ],
    missingKeys: [
      ...(hasAnthropicConfig() ? [] : ['ANTHROPIC_API_KEY']),
      ...(hasOpenAiConfig() ? [] : ['OPENAI_API_KEY']),
      ...(supabaseConfigured ? [] : ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']),
    ],
  }
}
