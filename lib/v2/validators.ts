import { validateImports } from '@/lib/build/import-validator'
import type { ScaffoldFile, ValidationIssue, ValidationReport } from '@/lib/v2/types'

const PLACEHOLDER_PATTERNS = [
  /\bTODO\b/i,
  /return\s+null\s*[;}]?/,
  /loading\.\.\./i,
  /coming soon/i,
  /placeholder/i,
  /Response\.json\(\s*\{\s*\}\s*\)/,
]

function isPlaceholder(content: string): boolean {
  const trimmed = content.trim()
  if (!trimmed) return true

  const hasImplementationSignals = [
    /^import\s.+from\s+['"]/m,
    /^export\s+default\s+function\b/m,
    /^export\s+(async\s+)?function\b/m,
    /<main[\s>]/,
    /className=/,
    /style=\{\{/,
    /map\(/,
  ].some((pattern) => pattern.test(trimmed))

  if (trimmed.length > 400 && hasImplementationSignals) {
    return false
  }

  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed))
}

function findEntrypoint(files: ScaffoldFile[], candidates: string[]): ScaffoldFile | undefined {
  return candidates.map((candidate) => files.find((file) => file.path === candidate)).find(Boolean)
}

export function validateScaffold(files: ScaffoldFile[]): ValidationReport {
  const issues: ValidationIssue[] = []
  const placeholderFiles: string[] = []
  const packageJson = files.find((file) => file.path === 'package.json')
  const layout = findEntrypoint(files, ['app/layout.tsx', 'src/app/layout.tsx'])
  const page = findEntrypoint(files, ['app/page.tsx', 'src/app/page.tsx'])

  if (!packageJson) {
    issues.push({
      code: 'missing-package-json',
      severity: 'error',
      message: 'Falta package.json en el scaffold.',
      path: 'package.json',
    })
  }

  if (!layout) {
    issues.push({
      code: 'missing-layout',
      severity: 'error',
      message: 'Falta app/layout.tsx o src/app/layout.tsx.',
    })
  }

  if (!page) {
    issues.push({
      code: 'missing-page',
      severity: 'error',
      message: 'Falta app/page.tsx o src/app/page.tsx.',
    })
  }

  for (const file of files) {
    if (!isPlaceholder(file.content)) continue

    placeholderFiles.push(file.path)
    issues.push({
      code: file === page ? 'placeholder-entrypoint' : 'placeholder-file',
      severity: file === page ? 'error' : 'warning',
      message:
        file === page
          ? 'El entrypoint principal parece placeholder o stub.'
          : 'El archivo parece placeholder o sin implementacion real.',
      path: file.path,
    })
  }

  const importResult = validateImports(files)

  for (const missing of importResult.missingLocalFiles) {
    issues.push({
      code: 'missing-local-import',
      severity: 'error',
      message: `Import local no resuelto: ${missing}`,
    })
  }

  for (const pkg of importResult.missingNpmPackages) {
    issues.push({
      code: 'missing-package',
      severity: 'error',
      message: `Dependencia no declarada en package.json: ${pkg}`,
      path: 'package.json',
    })
  }

  return {
    valid: issues.every((issue) => issue.severity !== 'error'),
    issues,
    fileCount: files.length,
    placeholderFiles,
  }
}

export function formatValidationReport(report: ValidationReport): string {
  const lines = report.issues.map((issue) => {
    const path = issue.path ? ` (${issue.path})` : ''
    return `- [${issue.severity.toUpperCase()}] ${issue.code}${path}: ${issue.message}`
  })

  return [
    report.valid ? 'VALIDATION_PASSED' : 'VALIDATION_FAILED',
    `Files: ${report.fileCount}`,
    ...lines,
  ].join('\n')
}
