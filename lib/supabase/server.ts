import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readAppEnv } from '@/lib/env'

let cachedClient: SupabaseClient | null = null
let cachedReadiness: boolean | null = null

export function createServiceClient(): SupabaseClient {
  if (cachedClient) return cachedClient

  const env = readAppEnv()

  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new Error('Supabase no configurado. Define NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.')
  }

  cachedClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  return cachedClient
}

export async function isSupabaseReady(): Promise<boolean> {
  if (cachedReadiness !== null) {
    return cachedReadiness
  }

  try {
    const client = createServiceClient()
    const { error } = await client
      .from('workflow_v2_sessions')
      .select('id')
      .limit(1)

    cachedReadiness = !error
    return cachedReadiness
  } catch {
    cachedReadiness = false
    return false
  }
}

export function resetSupabaseReadinessCache(): void {
  cachedReadiness = null
}
