export interface AppEnv {
  supabaseUrl?: string
  supabaseServiceRoleKey?: string
  anthropicApiKey?: string
  anthropicModel?: string
  openaiApiKey?: string
}

export function readAppEnv(): AppEnv {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY,
    anthropicModel: process.env.ANTHROPIC_MODEL,
    openaiApiKey: process.env.OPENAI_API_KEY,
  }
}

export function hasSupabaseConfig(env = readAppEnv()): boolean {
  return Boolean(env.supabaseUrl && env.supabaseServiceRoleKey)
}

export function hasAnthropicConfig(env = readAppEnv()): boolean {
  return Boolean(env.anthropicApiKey)
}

export function hasOpenAiConfig(env = readAppEnv()): boolean {
  return Boolean(env.openaiApiKey)
}
