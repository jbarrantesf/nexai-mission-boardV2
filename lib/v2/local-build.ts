import { mkdir, rm, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import type { LocalBuildCheck, LocalBuildReport, ScaffoldFile } from '@/lib/v2/types'

const INSTALL_TIMEOUT_MS = 120_000
const TYPECHECK_TIMEOUT_MS = 120_000
const BUILD_TIMEOUT_MS = 180_000
const START_TIMEOUT_MS = 20_000
const REQUEST_TIMEOUT_MS = 10_000
const OUTPUT_LIMIT = 8_000

function nowIso(): string {
  return new Date().toISOString()
}

function truncateOutput(output: string): string {
  if (output.length <= OUTPUT_LIMIT) return output
  return `${output.slice(0, OUTPUT_LIMIT)}\n...[truncated]`
}

async function ensureWorkspaceFiles(workspaceDir: string, files: ScaffoldFile[]): Promise<void> {
  await rm(workspaceDir, { recursive: true, force: true })
  await mkdir(workspaceDir, { recursive: true })

  for (const file of files) {
    const destination = path.join(workspaceDir, file.path)
    await mkdir(path.dirname(destination), { recursive: true })
    await writeFile(destination, file.content, 'utf8')
  }

  await writeFile(
    path.join(workspaceDir, 'next-env.d.ts'),
    [
      '/// <reference types="next" />',
      '/// <reference types="next/image-types/global" />',
      '',
      '// This file is auto-generated for local validation.',
      '',
    ].join('\n'),
    'utf8'
  )
}

function inferCheckName(args: string[]): LocalBuildCheck['name'] {
  if (args.includes('start')) return 'start'
  if (args.includes('build')) return 'build'
  if (args.includes('tsc')) return 'typecheck'
  return 'install'
}

function detectApiPath(files: ScaffoldFile[]): string {
  const apiRoute = files.find((file) => /^app\/api\/.+\/route\.ts$/.test(file.path))
  if (!apiRoute) return '/api/records'

  const match = apiRoute.path.match(/^app\/api\/(.+)\/route\.ts$/)
  return match?.[1] ? `/api/${match[1]}` : '/api/records'
}

function reservePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('No se pudo reservar un puerto para smoke tests.')))
        return
      }

      const port = address.port
      server.close((error) => {
        if (error) reject(error)
        else resolve(port)
      })
    })
    server.on('error', reject)
  })
}

async function waitForServer(baseUrl: string, timeoutMs: number): Promise<boolean> {
  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(baseUrl, { method: 'GET' })
      if (response.ok) return true
    } catch {
      // Retry until timeout.
    }

    await new Promise((resolve) => setTimeout(resolve, 400))
  }

  return false
}

async function runSmokeCheck(
  name: Extract<LocalBuildCheck['name'], 'smoke-root' | 'smoke-api-get' | 'smoke-api-post'>,
  requestUrl: string,
  init?: RequestInit
): Promise<LocalBuildCheck> {
  const startedAt = Date.now()

  try {
    const response = await fetch(requestUrl, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    const body = await response.text()

    return {
      name,
      status: response.ok ? 'passed' : 'failed',
      command: `${init?.method ?? 'GET'} ${requestUrl}`,
      durationMs: Date.now() - startedAt,
      output: truncateOutput(`HTTP ${response.status}\n${body}`),
    }
  } catch (error) {
    return {
      name,
      status: 'failed',
      command: `${init?.method ?? 'GET'} ${requestUrl}`,
      durationMs: Date.now() - startedAt,
      output: truncateOutput(error instanceof Error ? error.message : 'Smoke test fallido.'),
    }
  }
}

async function runSmokeSuite(
  workspaceDir: string,
  files: ScaffoldFile[]
): Promise<{ baseUrl: string; checks: LocalBuildCheck[] }> {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  const apiPath = detectApiPath(files)
  const child = spawn('npm', ['run', 'start', '--', '--port', String(port), '--hostname', '127.0.0.1'], {
    cwd: workspaceDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      CI: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  let serverOutput = ''
  child.stdout.on('data', (chunk) => {
    serverOutput += chunk.toString()
  })
  child.stderr.on('data', (chunk) => {
    serverOutput += chunk.toString()
  })

  const serverReady = await waitForServer(baseUrl, START_TIMEOUT_MS)
  const checks: LocalBuildCheck[] = [
    {
      name: 'start',
      status: serverReady ? 'passed' : 'failed',
      command: `npm run start -- --port ${port} --hostname 127.0.0.1`,
      durationMs: 0,
      output: truncateOutput(serverOutput),
    },
  ]

  if (serverReady) {
    checks.push(
      await runSmokeCheck('smoke-root', `${baseUrl}/`),
      await runSmokeCheck('smoke-api-get', `${baseUrl}${apiPath}`),
      await runSmokeCheck('smoke-api-post', `${baseUrl}${apiPath}`, {
        method: 'POST',
        body: JSON.stringify({ title: 'Smoke item' }),
      })
    )
  }

  child.kill('SIGTERM')
  await new Promise((resolve) => child.once('close', resolve))

  return { baseUrl, checks }
}

function runCommand(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number
): Promise<LocalBuildCheck> {
  const startedAt = Date.now()

  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        CI: '1',
        npm_config_audit: 'false',
        npm_config_fund: 'false',
        npm_config_production: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    let output = ''
    const timer = setTimeout(() => {
      child.kill('SIGTERM')
    }, timeoutMs)

    child.stdout.on('data', (chunk) => {
      output += chunk.toString()
    })

    child.stderr.on('data', (chunk) => {
      output += chunk.toString()
    })

    child.on('close', (code, signal) => {
      clearTimeout(timer)
      resolve({
        name: inferCheckName(args),
        status: code === 0 ? 'passed' : 'failed',
        command: [command, ...args].join(' '),
        durationMs: Date.now() - startedAt,
        output: truncateOutput(
          signal ? `${output}\nProcess terminated by signal ${signal}.` : output
        ),
      })
    })

    child.on('error', (error) => {
      clearTimeout(timer)
      resolve({
        name: inferCheckName(args),
        status: 'failed',
        command: [command, ...args].join(' '),
        durationMs: Date.now() - startedAt,
        output: truncateOutput(error.message),
      })
    })
  })
}

export async function runLocalBuild(sessionId: string, files: ScaffoldFile[]): Promise<LocalBuildReport> {
  const startedAt = nowIso()
  const workspaceDir = path.join(os.tmpdir(), 'nexai-v2-builds', sessionId)

  await ensureWorkspaceFiles(workspaceDir, files)

  const installCheck = await runCommand(
    'npm',
    ['install', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund'],
    workspaceDir,
    INSTALL_TIMEOUT_MS
  )

  if (installCheck.status !== 'passed') {
    return {
      status: 'failed',
      workspaceDir,
      startedAt,
      finishedAt: nowIso(),
      summary: 'La instalacion de dependencias fallo antes del typecheck.',
      checks: [installCheck],
    }
  }

  const typecheckCheck = await runCommand('npx', ['tsc', '--noEmit'], workspaceDir, TYPECHECK_TIMEOUT_MS)

  if (typecheckCheck.status !== 'passed') {
    return {
      status: 'failed',
      workspaceDir,
      startedAt,
      finishedAt: nowIso(),
      summary: 'El typecheck local fallo.',
      checks: [installCheck, typecheckCheck],
    }
  }

  const buildCheck = await runCommand('npm', ['run', 'build'], workspaceDir, BUILD_TIMEOUT_MS)

  if (buildCheck.status !== 'passed') {
    return {
      status: 'failed',
      workspaceDir,
      startedAt,
      finishedAt: nowIso(),
      summary: 'El next build local fallo.',
      checks: [installCheck, typecheckCheck, buildCheck],
    }
  }

  const smokeSuite = await runSmokeSuite(workspaceDir, files)
  const smokeFailed = smokeSuite.checks.some((check) => check.status === 'failed')

  return {
    status: smokeFailed ? 'failed' : 'passed',
    workspaceDir,
    smokeBaseUrl: smokeSuite.baseUrl,
    startedAt,
    finishedAt: nowIso(),
    summary:
      smokeFailed
        ? 'El build paso, pero los smoke tests HTTP fallaron.'
        : 'Instalacion, typecheck, next build y smoke tests HTTP pasaron localmente.',
    checks: [installCheck, typecheckCheck, buildCheck, ...smokeSuite.checks],
  }
}
