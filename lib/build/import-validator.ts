export interface BuildFile {
  path: string
  content: string
}

export interface ImportValidationResult {
  missingLocalFiles: string[]
  missingNpmPackages: string[]
  valid: boolean
}

const ALWAYS_AVAILABLE = new Set([
  'react',
  'react-dom',
  'next',
  'next/server',
  'next/navigation',
  'next/headers',
  'next/link',
  'next/image',
  'next/font/google',
  'server-only',
  'client-only',
  'path',
  'fs',
  'crypto',
  'stream',
  'url',
  'process',
])

function extractImports(content: string): string[] {
  const matches = new Set<string>()
  const patterns = [
    /import\s+(?:type\s+)?(?:[\w*{}\s,]+\s+from\s+)?['"]([^'"]+)['"]/g,
    /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ]

  for (const pattern of patterns) {
    let match: RegExpExecArray | null
    while ((match = pattern.exec(content)) !== null) {
      matches.add(match[1])
    }
  }

  return Array.from(matches)
}

function getPackageName(specifier: string): string {
  if (specifier.startsWith('@')) {
    return specifier.split('/').slice(0, 2).join('/')
  }

  return specifier.split('/')[0]
}

function resolveLocalPath(specifier: string, importingFile: string, pathSet: Set<string>): string | null {
  let resolved = ''

  if (specifier.startsWith('@/')) {
    resolved = specifier.slice(2)
  } else if (specifier.startsWith('./') || specifier.startsWith('../')) {
    const dir = importingFile.split('/').slice(0, -1).join('/')
    const stack = `${dir}/${specifier}`.split('/')
    const normalized: string[] = []

    for (const part of stack) {
      if (!part || part === '.') continue
      if (part === '..') normalized.pop()
      else normalized.push(part)
    }

    resolved = normalized.join('/')
  } else {
    return null
  }

  const candidates = [
    resolved,
    `${resolved}.ts`,
    `${resolved}.tsx`,
    `${resolved}.js`,
    `${resolved}/index.ts`,
    `${resolved}/index.tsx`,
  ]

  return candidates.find((candidate) => pathSet.has(candidate)) ?? resolved
}

export function validateImports(files: BuildFile[]): ImportValidationResult {
  const pathSet = new Set(files.map((file) => file.path))
  const missingLocalFiles = new Set<string>()
  const missingNpmPackages = new Set<string>()
  const pkgFile = files.find((file) => file.path === 'package.json')
  const availablePackages = new Set<string>(ALWAYS_AVAILABLE)

  if (pkgFile) {
    try {
      const pkg = JSON.parse(pkgFile.content) as {
        dependencies?: Record<string, string>
        devDependencies?: Record<string, string>
      }

      for (const key of Object.keys(pkg.dependencies ?? {})) availablePackages.add(key)
      for (const key of Object.keys(pkg.devDependencies ?? {})) availablePackages.add(key)
    } catch {
      // Ignore invalid package.json here; higher level validators will catch it.
    }
  }

  for (const file of files) {
    if (!file.path.endsWith('.ts') && !file.path.endsWith('.tsx')) continue

    for (const specifier of extractImports(file.content)) {
      if (specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('@/')) {
        const resolved = resolveLocalPath(specifier, file.path, pathSet)
        if (resolved && !pathSet.has(resolved)) {
          missingLocalFiles.add(`${file.path} -> ${specifier}`)
        }
      } else {
        const pkgName = getPackageName(specifier)
        if (!availablePackages.has(pkgName)) {
          missingNpmPackages.add(pkgName)
        }
      }
    }
  }

  return {
    missingLocalFiles: Array.from(missingLocalFiles),
    missingNpmPackages: Array.from(missingNpmPackages),
    valid: missingLocalFiles.size === 0 && missingNpmPackages.size === 0,
  }
}
