import type { ScaffoldFile } from '@/lib/v2/types'

export function extractJsonArrayBlock(raw: string): string {
  const trimmed = raw.trim()
  const start = trimmed.indexOf('[')
  const end = trimmed.lastIndexOf(']')

  if (start !== -1 && end > start) {
    return trimmed.slice(start, end + 1)
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)(?:```|$)/i)
  if (fenced?.[1]) {
    const fencedStart = fenced[1].indexOf('[')
    const fencedEnd = fenced[1].lastIndexOf(']')
    if (fencedStart !== -1 && fencedEnd > fencedStart) {
      return fenced[1].slice(fencedStart, fencedEnd + 1)
    }
  }

  return trimmed
}

export function parseScaffold(raw: string): ScaffoldFile[] {
  const candidate = extractJsonArrayBlock(raw)

  try {
    const parsed = JSON.parse(candidate) as unknown
    if (!Array.isArray(parsed)) return []

    return parsed.filter(
      (file): file is ScaffoldFile =>
        typeof (file as { path?: unknown }).path === 'string' &&
        typeof (file as { content?: unknown }).content === 'string'
    )
  } catch {
    return []
  }
}

export function serializeScaffold(files: ScaffoldFile[]): string {
  return JSON.stringify(files, null, 2)
}

export function mergeScaffold(base: ScaffoldFile[], additions: ScaffoldFile[]): ScaffoldFile[] {
  const merged = new Map(base.map((file) => [file.path, file.content]))

  for (const file of additions) {
    merged.set(file.path, file.content)
  }

  return Array.from(merged.entries()).map(([path, content]) => ({ path, content }))
}

export function buildScaffoldManifest(files: ScaffoldFile[], limit = 30): string[] {
  return files.slice(0, limit).map((file) => file.path)
}

export function buildPromptReadyScaffold(files: ScaffoldFile[], maxChars = 8000): string {
  return serializeScaffold(files).slice(0, maxChars)
}
