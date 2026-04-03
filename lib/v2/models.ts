import type {
  AgentModelSelections,
  ModelProvider,
  ModelOption,
  ModelSelection,
  WorkflowV2AgentId,
} from '@/lib/v2/types'

export const MODEL_CATALOG: ModelOption[] = [
  {
    id: 'claude-sonnet-4-5',
    label: 'Claude Sonnet 4.5',
    provider: 'anthropic',
    model: 'claude-sonnet-4-5',
    description: 'Balance general para estrategia y arquitectura.',
  },
  {
    id: 'claude-opus-4-1',
    label: 'Claude Opus 4.1',
    provider: 'anthropic',
    model: 'claude-opus-4-1',
    description: 'Mayor profundidad para razonamiento arquitectonico.',
  },
  {
    id: 'gpt-5-4',
    label: 'GPT-5.4',
    provider: 'openai',
    model: 'gpt-5.4',
    description: 'Modelo frontier general para decisiones complejas.',
  },
  {
    id: 'gpt-5-4-mini',
    label: 'GPT-5.4 Mini',
    provider: 'openai',
    model: 'gpt-5.4-mini',
    description: 'Mas rapido y economico para ciclos cortos.',
  },
  {
    id: 'gpt-5-3-codex',
    label: 'Codex GPT-5.3',
    provider: 'openai',
    model: 'gpt-5.3-codex',
    description: 'Orientado a flujos de implementacion y codigo.',
  },
]

export const DEFAULT_MODEL_SELECTION: ModelSelection = {
  provider: 'anthropic',
  model: 'claude-sonnet-4-5',
  label: 'Claude Sonnet 4.5',
}

export const CONFIGURABLE_AGENTS: WorkflowV2AgentId[] = [
  'orbit',
  'arch',
  'back',
  'front',
  'sec',
  'ux',
]

export function resolveModelSelection(input?: Partial<ModelSelection> | null): ModelSelection {
  if (!input?.provider || !input?.model) {
    return DEFAULT_MODEL_SELECTION
  }

  const match = MODEL_CATALOG.find(
    (option) => option.provider === input.provider && option.model === input.model
  )

  if (!match) {
    return DEFAULT_MODEL_SELECTION
  }

  return {
    provider: match.provider,
    model: match.model,
    label: match.label,
  }
}

export function resolveAgentModelSelections(
  selections?: AgentModelSelections | null
): AgentModelSelections {
  const resolved: AgentModelSelections = {}

  for (const agent of CONFIGURABLE_AGENTS) {
    const selection = selections?.[agent]
    if (!selection) continue
    resolved[agent] = resolveModelSelection(selection)
  }

  return resolved
}

export function resolveModelForAgent(
  agentId: WorkflowV2AgentId,
  globalSelection?: Partial<ModelSelection> | null,
  agentSelections?: AgentModelSelections | null
): ModelSelection {
  const resolvedAgentSelections = resolveAgentModelSelections(agentSelections)
  return resolvedAgentSelections[agentId] ?? resolveModelSelection(globalSelection)
}

export function groupModelsByProvider(): Record<ModelProvider, ModelOption[]> {
  return {
    anthropic: MODEL_CATALOG.filter((option) => option.provider === 'anthropic'),
    openai: MODEL_CATALOG.filter((option) => option.provider === 'openai'),
  }
}
