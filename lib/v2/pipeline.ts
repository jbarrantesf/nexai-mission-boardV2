import { mergeScaffold } from '@/lib/v2/artifacts'
import { validateScaffold } from '@/lib/v2/validators'
import type {
  ApiContract,
  ArtifactBundle,
  ScaffoldFile,
  ValidationReport,
  WorkflowSession,
  WorkflowV2ProjectBrief,
} from '@/lib/v2/types'

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export function createSessionId(brief: WorkflowV2ProjectBrief): string {
  const slug = slugify(brief.projectName || 'project')
  return `${slug}-${Date.now().toString(36)}`
}

function detectDomain(brief: WorkflowV2ProjectBrief): string {
  const haystack = `${brief.projectName} ${brief.description} ${brief.objectives.join(' ')}`.toLowerCase()

  if (
    [
      'tetris',
      'juego',
      'game',
      'game loop',
      'canvas',
      'keyboard',
      'teclado',
      'tetromino',
      'tablero 10x20',
      'board 10x20',
    ].some((token) => haystack.includes(token))
  ) {
    return 'interactive-game'
  }

  if (haystack.includes('ai') || haystack.includes('ia') || haystack.includes('document')) {
    return 'ai-saas'
  }

  if (haystack.includes('dashboard') || haystack.includes('analytics')) {
    return 'dashboard'
  }

  return 'saas'
}

export function buildKickoffStrategy(brief: WorkflowV2ProjectBrief): string {
  const domain = detectDomain(brief)
  const routePath = `/api/${slugify(brief.projectName).replace(/-/g, '_') || 'records'}`

  if (domain === 'interactive-game') {
    return [
      'Proyecto priorizado como interactive-game.',
      'Stack base recomendado: Next.js App Router, TypeScript y UI cliente para gameplay.',
      `Superficie actual materializable: app/layout.tsx, app/page.tsx, app${routePath}/route.ts y lib/contract-data.ts.`,
      'La prioridad no es CRUD ni dashboard: es motor de juego, tablero, input de teclado, colisiones y score.',
      'Cualquier API debe ser secundaria y solo de soporte para score o high score.',
      'La pagina principal debe ser jugable de verdad y pasar build local.',
      'No proponer Prisma, NestJS ni arquitecturas de backoffice como base del producto.',
    ].join('\n')
  }

  return [
    `Proyecto priorizado como ${domain}.`,
    'Stack base recomendado: Next.js App Router, TypeScript y route handlers en app/api.',
    'Persistencia sugerida: helpers simples o Supabase JS segun evolucione el scaffold.',
    `Superficie actual materializable: app/layout.tsx, app/page.tsx, app${routePath}/route.ts, lib/contract-data.ts y lib/contracts.ts.`,
    'La implementacion debe nacer sobre contratos API y scaffold compartido.',
    'No proponer Prisma, NestJS ni arquitecturas fuera del runtime actual en esta fase.',
    'Cualquier capa adicional debe tratarse como siguiente iteracion, no como parte de la base actual.',
    'El objetivo operativo es reducir fallos de integracion, imports y placeholders antes del build.',
  ].join('\n')
}

export function buildContracts(brief: WorkflowV2ProjectBrief): ApiContract[] {
  if (detectDomain(brief) === 'interactive-game') {
    const resource = slugify(brief.projectName).replace(/-/g, '_') || 'game'
    const basePath = `/api/${resource}`

    return [
      {
        name: 'Read local high score',
        method: 'GET',
        path: basePath,
        auth: 'public',
        responseShape: '{ highScore: number }',
        notes: 'Contrato auxiliar para leer el mejor score local del juego.',
      },
      {
        name: 'Store local high score',
        method: 'POST',
        path: basePath,
        auth: 'public',
        requestShape: '{ score?: number; highScore?: number }',
        responseShape: '{ highScore: number }',
        notes: 'Contrato auxiliar para actualizar el mejor score en memoria. Debe aceptar score o highScore.',
      },
    ]
  }

  const resource = slugify(brief.projectName).replace(/-/g, '_') || 'records'
  const basePath = `/api/${resource}`

  return [
    {
      name: 'List primary records',
      method: 'GET',
      path: basePath,
      auth: 'session',
      responseShape: `{ items: Array<{ id: string; title: string; status: "draft" | "ready" }> }`,
      notes: 'Entrypoint principal para alimentar dashboard y pagina inicial.',
    },
    {
      name: 'Create primary record',
      method: 'POST',
      path: basePath,
      auth: 'session',
      requestShape: '{ title: string }',
      responseShape: '{ item: { id: string; title: string; status: "draft" | "ready" } }',
      notes: 'Permite crear el recurso principal sin depender todavia de persistencia externa.',
    },
  ]
}

export function buildArchitectureSpec(
  brief: WorkflowV2ProjectBrief,
  contracts: ApiContract[]
): string {
  const primaryRoute = contracts[0]?.path ?? '/api/records'

  if (detectDomain(brief) === 'interactive-game') {
    return [
      'Sistema orientado a interactive-game con App Router y UI cliente.',
      'La pagina principal concentra el loop de juego, tablero, controles y HUD.',
      'La API se limita a soporte opcional de high score en memoria.',
      'La base actual se limita al scaffold inicial que el pipeline materializa hoy.',
      'Archivos base actuales:',
      '- app/layout.tsx',
      '- app/page.tsx',
      `- app${primaryRoute}/route.ts`,
      '- lib/contract-data.ts',
      '- lib/contracts.ts',
      'ADRs:',
      '- El producto principal debe vivir en gameplay real, no en listas CRUD.',
      '- El motor de juego debe ser determinista y compilar sin dependencias externas.',
      '- Mantener la API como soporte y no como centro del producto.',
      '- Validar build local antes de cualquier preview.',
      `Contratos definidos: ${contracts.map((contract) => `${contract.method} ${contract.path}`).join(', ')}.`,
    ].join('\n')
  }

  return [
    `Sistema orientado a ${detectDomain(brief)} con App Router y serverless APIs.`,
    'La base actual se limita al scaffold inicial que el pipeline materializa hoy.',
    'Se define un boundary claro entre UI en app/page.tsx, contratos y route handlers de Next.js.',
    'Los contratos se convierten en la fuente de verdad para implementacion y review.',
    'Archivos base actuales:',
    '- app/layout.tsx',
    '- app/page.tsx',
    `- app${primaryRoute}/route.ts`,
    '- lib/contract-data.ts',
    '- lib/contracts.ts',
    'ADRs:',
    '- Mantener rutas API finas y composicion en lib/contract-data.ts o helpers equivalentes.',
    '- Mantener compatibilidad con el runtime actual sin Prisma ni NestJS.',
    '- No asumir middleware, service layer o data layer adicionales como parte del scaffold base.',
    '- Validar scaffold antes de cualquier deploy o smoke test.',
    `Contratos definidos: ${contracts.map((contract) => `${contract.method} ${contract.path}`).join(', ')}.`,
  ].join('\n')
}

function buildGameDataFile(): string {
  return [
    'let highScore = 0',
    '',
    'export async function readHighScore() {',
    '  return { highScore }',
    '}',
    '',
    'export function saveHighScore(score: number) {',
    '  highScore = Math.max(highScore, score)',
    '  return { highScore }',
    '}',
  ].join('\n')
}

function buildGameRouteFile(): string {
  return [
    "import { NextResponse } from 'next/server'",
    "import { readHighScore, saveHighScore } from '@/lib/contract-data'",
    '',
    'export async function GET() {',
    '  return NextResponse.json(await readHighScore())',
    '}',
    '',
    'export async function POST(request: Request) {',
    '  const body = (await request.json()) as { score?: number; highScore?: number }',
    '  const rawScore = body.score ?? body.highScore ?? 0',
    '  const safeScore = Number.isFinite(rawScore) ? Math.max(0, Math.floor(rawScore)) : 0',
    '  return NextResponse.json(saveHighScore(safeScore), { status: 201 })',
    '}',
  ].join('\n')
}

function buildTetrisPage(brief: WorkflowV2ProjectBrief): string {
  return [
    "'use client'",
    '',
    "import { useEffect, useMemo, useRef, useState } from 'react'",
    '',
    'const BOARD_WIDTH = 10',
    'const BOARD_HEIGHT = 20',
    'const EMPTY = 0',
    '',
    'const SHAPES = [',
    '  { key: "I", color: "#4dd6ff", cells: [[[1, 1, 1, 1]], [[1], [1], [1], [1]]] },',
    '  { key: "O", color: "#ffd84d", cells: [[[1, 1], [1, 1]]] },',
    '  { key: "T", color: "#c27cff", cells: [[[0, 1, 0], [1, 1, 1]], [[1, 0], [1, 1], [1, 0]], [[1, 1, 1], [0, 1, 0]], [[0, 1], [1, 1], [0, 1]]] },',
    '  { key: "L", color: "#ff9f4d", cells: [[[1, 0], [1, 0], [1, 1]], [[1, 1, 1], [1, 0, 0]], [[1, 1], [0, 1], [0, 1]], [[0, 0, 1], [1, 1, 1]]] },',
    '  { key: "J", color: "#587dff", cells: [[[0, 1], [0, 1], [1, 1]], [[1, 0, 0], [1, 1, 1]], [[1, 1], [1, 0], [1, 0]], [[1, 1, 1], [0, 0, 1]]] },',
    '  { key: "S", color: "#61e294", cells: [[[0, 1, 1], [1, 1, 0]], [[1, 0], [1, 1], [0, 1]]] },',
    '  { key: "Z", color: "#ff6b6b", cells: [[[1, 1, 0], [0, 1, 1]], [[0, 1], [1, 1], [1, 0]]] },',
    '] as const',
    '',
    'type Shape = (typeof SHAPES)[number]',
    'type Cell = { value: number; color: string }',
    'type Piece = { shape: Shape; rotation: number; x: number; y: number }',
    '',
    'function createBoard(): Cell[][] {',
    '  return Array.from({ length: BOARD_HEIGHT }, () =>',
    '    Array.from({ length: BOARD_WIDTH }, () => ({ value: EMPTY, color: "transparent" }))',
    '  )',
    '}',
    '',
    'function randomShape(): Shape {',
    '  return SHAPES[Math.floor(Math.random() * SHAPES.length)]',
    '}',
    '',
    'function createPiece(shape = randomShape()): Piece {',
    '  return { shape, rotation: 0, x: Math.floor(BOARD_WIDTH / 2) - 1, y: 0 }',
    '}',
    '',
    'function pieceCells(piece: Piece) {',
    '  return piece.shape.cells[piece.rotation % piece.shape.cells.length]',
    '}',
    '',
    'function collides(board: Cell[][], piece: Piece) {',
    '  const cells = pieceCells(piece)',
    '  for (let y = 0; y < cells.length; y += 1) {',
    '    for (let x = 0; x < cells[y].length; x += 1) {',
    '      if (!cells[y][x]) continue',
    '      const boardX = piece.x + x',
    '      const boardY = piece.y + y',
    '      if (boardX < 0 || boardX >= BOARD_WIDTH || boardY >= BOARD_HEIGHT) return true',
    '      if (boardY >= 0 && board[boardY][boardX].value !== EMPTY) return true',
    '    }',
    '  }',
    '  return false',
    '}',
    '',
    'function mergePiece(board: Cell[][], piece: Piece) {',
    '  const next = board.map((row) => row.map((cell) => ({ ...cell })))',
    '  const cells = pieceCells(piece)',
    '  for (let y = 0; y < cells.length; y += 1) {',
    '    for (let x = 0; x < cells[y].length; x += 1) {',
    '      if (!cells[y][x]) continue',
    '      const boardX = piece.x + x',
    '      const boardY = piece.y + y',
    '      if (boardY >= 0) next[boardY][boardX] = { value: 1, color: piece.shape.color }',
    '    }',
    '  }',
    '  return next',
    '}',
    '',
    'function clearLines(board: Cell[][]) {',
    '  const remaining = board.filter((row) => row.some((cell) => cell.value === EMPTY))',
    '  const cleared = BOARD_HEIGHT - remaining.length',
    '  while (remaining.length < BOARD_HEIGHT) {',
    '    remaining.unshift(Array.from({ length: BOARD_WIDTH }, () => ({ value: EMPTY, color: "transparent" })))',
    '  }',
    '  return { board: remaining, cleared }',
    '}',
    '',
    'function paintBoard(board: Cell[][], piece: Piece) {',
    '  const next = board.map((row) => row.map((cell) => ({ ...cell })))',
    '  const cells = pieceCells(piece)',
    '  for (let y = 0; y < cells.length; y += 1) {',
    '    for (let x = 0; x < cells[y].length; x += 1) {',
    '      if (!cells[y][x]) continue',
    '      const boardX = piece.x + x',
    '      const boardY = piece.y + y',
    '      if (boardY >= 0 && boardY < BOARD_HEIGHT && boardX >= 0 && boardX < BOARD_WIDTH) {',
    '        next[boardY][boardX] = { value: 1, color: piece.shape.color }',
    '      }',
    '    }',
    '  }',
    '  return next',
    '}',
    '',
    `export default function Page() {`,
    '  const [board, setBoard] = useState<Cell[][]>(() => createBoard())',
    '  const [piece, setPiece] = useState<Piece>(() => createPiece())',
    '  const [score, setScore] = useState(0)',
    '  const [bestScore, setBestScore] = useState(0)',
    '  const [lines, setLines] = useState(0)',
    '  const [running, setRunning] = useState(true)',
    '  const [gameOver, setGameOver] = useState(false)',
    '  const dropInterval = useRef(700)',
    '  const bestScoreSavedRef = useRef(false)',
    '',
    '  useEffect(() => {',
    '    let cancelled = false',
    '    async function loadHighScore() {',
    `      const response = await fetch("/api/${slugify(brief.projectName).replace(/-/g, '_') || 'game'}", { cache: "no-store" })`,
    '      if (!response.ok) return',
    '      const payload = (await response.json()) as { highScore?: number }',
    '      if (!cancelled && Number.isFinite(payload.highScore)) {',
    '        setBestScore(Math.max(0, Math.floor(payload.highScore ?? 0)))',
    '      }',
    '    }',
    '    void loadHighScore()',
    '    return () => {',
    '      cancelled = true',
    '    }',
    '  }, [])',
    '',
    '  function restart() {',
    '    setBoard(createBoard())',
    '    setPiece(createPiece())',
    '    setScore(0)',
    '    setLines(0)',
    '    setRunning(true)',
    '    setGameOver(false)',
    '    bestScoreSavedRef.current = false',
    '    dropInterval.current = 700',
    '  }',
    '',
    '  function lockAndSpawn(currentBoard: Cell[][], currentPiece: Piece) {',
    '    const merged = mergePiece(currentBoard, currentPiece)',
    '    const { board: clearedBoard, cleared } = clearLines(merged)',
    '    if (cleared > 0) {',
    '      setScore((value) => value + cleared * 100)',
    '      setLines((value) => value + cleared)',
    '      dropInterval.current = Math.max(180, dropInterval.current - cleared * 25)',
    '    }',
    '    const nextPiece = createPiece()',
    '    if (collides(clearedBoard, nextPiece)) {',
    '      setBoard(clearedBoard)',
    '      setGameOver(true)',
    '      setRunning(false)',
    '      return',
    '    }',
    '    setBoard(clearedBoard)',
    '    setPiece(nextPiece)',
    '  }',
    '',
    '  function move(dx: number, dy: number) {',
    '    if (!running || gameOver) return',
    '    const nextPiece = { ...piece, x: piece.x + dx, y: piece.y + dy }',
    '    if (collides(board, nextPiece)) {',
    '      if (dy > 0) lockAndSpawn(board, piece)',
    '      return',
    '    }',
    '    setPiece(nextPiece)',
    '  }',
    '',
    '  function rotate() {',
    '    if (!running || gameOver) return',
    '    const nextPiece = { ...piece, rotation: (piece.rotation + 1) % piece.shape.cells.length }',
    '    if (!collides(board, nextPiece)) setPiece(nextPiece)',
    '  }',
    '',
    '  useEffect(() => {',
    '    if (!running || gameOver) return',
    '    const id = window.setInterval(() => move(0, 1), dropInterval.current)',
    '    return () => window.clearInterval(id)',
    '  }, [piece, board, running, gameOver])',
    '',
    '  useEffect(() => {',
    '    function onKeyDown(event: KeyboardEvent) {',
    '      if (event.key === "ArrowLeft") move(-1, 0)',
    '      if (event.key === "ArrowRight") move(1, 0)',
    '      if (event.key === "ArrowDown") move(0, 1)',
    '      if (event.key === "ArrowUp" || event.key.toLowerCase() === "x") rotate()',
    '      if (event.key.toLowerCase() === "p") setRunning((value) => !value)',
    '      if (event.key.toLowerCase() === "r") restart()',
    '    }',
    '    window.addEventListener("keydown", onKeyDown)',
    '    return () => window.removeEventListener("keydown", onKeyDown)',
    '  }, [piece, board, running, gameOver])',
    '',
    '  useEffect(() => {',
    '    if (score > bestScore) {',
    '      setBestScore(score)',
    '    }',
    '  }, [score, bestScore])',
    '',
    '  useEffect(() => {',
    '    if (!gameOver || bestScoreSavedRef.current || score <= 0) return',
    '    bestScoreSavedRef.current = true',
    '    async function persistHighScore() {',
    `      const response = await fetch("/api/${slugify(brief.projectName).replace(/-/g, '_') || 'game'}", {`,
    '        method: "POST",',
    '        headers: { "Content-Type": "application/json" },',
    '        body: JSON.stringify({ score, highScore: score }),',
    '      })',
    '      if (!response.ok) return',
    '      const payload = (await response.json()) as { highScore?: number }',
    '      if (Number.isFinite(payload.highScore)) {',
    '        setBestScore(Math.max(0, Math.floor(payload.highScore ?? 0)))',
    '      }',
    '    }',
    '    void persistHighScore()',
    '  }, [gameOver, score])',
    '',
    '  const paintedBoard = useMemo(() => paintBoard(board, piece), [board, piece])',
    '',
    '  return (',
    '    <main style={{ minHeight: "100vh", background: "#07111b", color: "#f5efe6", padding: 24, fontFamily: "system-ui, sans-serif" }}>',
    '      <div style={{ maxWidth: 980, margin: "0 auto", display: "grid", gap: 24, gridTemplateColumns: "minmax(240px, 320px) minmax(280px, 1fr)" }}>',
    '        <section style={{ display: "grid", gap: 16, alignContent: "start" }}>',
    '          <p style={{ textTransform: "uppercase", letterSpacing: "0.24em", fontSize: 11, color: "#8ad7cc" }}>Interactive game trial</p>',
    `          <h1 style={{ fontSize: 42, lineHeight: 1.1, margin: 0 }}>${brief.projectName}</h1>`,
    `          <p style={{ lineHeight: 1.7, color: "rgba(245,239,230,0.72)" }}>${brief.description}</p>`,
    '          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>',
    '            <article style={{ border: "1px solid rgba(138,215,204,0.18)", borderRadius: 18, padding: 16, background: "rgba(255,255,255,0.04)" }}><div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.2em", color: "#8ad7cc" }}>Score</div><strong style={{ display: "block", marginTop: 8, fontSize: 30 }}>{score}</strong></article>',
    '            <article style={{ border: "1px solid rgba(138,215,204,0.18)", borderRadius: 18, padding: 16, background: "rgba(255,255,255,0.04)" }}><div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.2em", color: "#8ad7cc" }}>Lineas</div><strong style={{ display: "block", marginTop: 8, fontSize: 30 }}>{lines}</strong></article>',
    '          </div>',
    '          <article style={{ border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, padding: 16, background: "rgba(255,255,255,0.03)" }}><div style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.2em", color: "#8ad7cc" }}>Best score</div><strong style={{ display: "block", marginTop: 8, fontSize: 30 }}>{bestScore}</strong></article>',
    '          <div style={{ border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, padding: 18, background: "rgba(255,255,255,0.03)" }}>',
    '            <p style={{ margin: 0, fontWeight: 600 }}>{gameOver ? "Game over" : running ? "Juego en curso" : "Pausa"}</p>',
    '            <p style={{ marginTop: 8, color: "rgba(245,239,230,0.68)", lineHeight: 1.6 }}>Usa flechas izquierda/derecha, flecha arriba para rotar, flecha abajo para acelerar, P para pausar y R para reiniciar.</p>',
    '            <button onClick={restart} style={{ marginTop: 14, border: "none", borderRadius: 999, background: "#8ad7cc", color: "#071118", padding: "12px 18px", fontWeight: 700, cursor: "pointer" }}>Reiniciar partida</button>',
    '          </div>',
    '        </section>',
    '        <section style={{ display: "grid", placeItems: "center" }}>',
    '          <div style={{ display: "grid", gridTemplateColumns: `repeat(${BOARD_WIDTH}, 28px)`, gap: 2, padding: 16, borderRadius: 24, background: "#02060b", boxShadow: "0 28px 80px rgba(0,0,0,0.35)" }}>',
    '            {paintedBoard.flat().map((cell, index) => (',
    '              <div key={index} style={{ width: 28, height: 28, borderRadius: 7, background: cell.value ? cell.color : "rgba(255,255,255,0.06)", border: cell.value ? "1px solid rgba(255,255,255,0.08)" : "1px solid rgba(255,255,255,0.03)" }} />',
    '            ))}',
    '          </div>',
    '        </section>',
    '      </div>',
    '    </main>',
    '  )',
    '}',
  ].join('\n')
}

export function buildInitialScaffold(
  brief: WorkflowV2ProjectBrief,
  contracts: ApiContract[]
): ScaffoldFile[] {
  const contractConst = JSON.stringify(contracts, null, 2)
  const apiSegment = contracts[0]?.path.split('/').filter(Boolean).pop() ?? 'records'
  const isInteractiveGame = detectDomain(brief) === 'interactive-game'

  return [
    {
      path: 'package.json',
      content: JSON.stringify(
        {
          name: slugify(brief.projectName) || 'nexai-app',
          private: true,
          scripts: {
            dev: 'next dev',
            build: 'next build',
            start: 'next start',
          },
          dependencies: {
            next: '16.1.6',
            react: '19.2.0',
            'react-dom': '19.2.0',
          },
          devDependencies: {
            typescript: '^5.9.3',
            '@types/node': '^24.6.0',
            '@types/react': '^19.2.2',
            '@types/react-dom': '^19.2.2',
          },
        },
        null,
        2
      ),
    },
    {
      path: 'tsconfig.json',
      content: JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2017',
            lib: ['dom', 'dom.iterable', 'esnext'],
            allowJs: false,
            skipLibCheck: true,
            strict: true,
            noEmit: true,
            esModuleInterop: true,
            module: 'esnext',
            moduleResolution: 'bundler',
            resolveJsonModule: true,
            isolatedModules: true,
            jsx: 'preserve',
            incremental: true,
            plugins: [{ name: 'next' }],
            paths: {
              '@/*': ['./*'],
            },
          },
          include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
          exclude: ['node_modules'],
        },
        null,
        2
      ),
    },
    {
      path: 'app/layout.tsx',
      content: [
        "import type { ReactNode } from 'react'",
        '',
        'export default function RootLayout({ children }: { children: ReactNode }) {',
        '  return (',
        "    <html lang=\"es\">",
        '      <body>{children}</body>',
        '    </html>',
        '  )',
        '}',
      ].join('\n'),
    },
    {
      path: 'app/page.tsx',
      content: isInteractiveGame
        ? buildTetrisPage(brief)
        : [
            "import { listPrimaryRecords } from '@/lib/contract-data'",
            '',
            'export default async function Page() {',
            '  const data = await listPrimaryRecords()',
            '',
            '  return (',
            '    <main>',
            `      <h1>${brief.projectName}</h1>`,
            `      <p>${brief.description}</p>`,
            '      <ul>',
            '        {data.items.map((item) => (',
            '          <li key={item.id}>{item.title} - {item.status}</li>',
            '        ))}',
            '      </ul>',
            '    </main>',
            '  )',
            '}',
          ].join('\n'),
    },
    {
      path: `app/api/${apiSegment}/route.ts`,
      content: isInteractiveGame
        ? buildGameRouteFile()
        : [
            "import { NextResponse } from 'next/server'",
            "import { createPrimaryRecord, listPrimaryRecords } from '@/lib/contract-data'",
            '',
            'export async function GET() {',
            '  return NextResponse.json(await listPrimaryRecords())',
            '}',
            '',
            'export async function POST(request: Request) {',
            '  const body = (await request.json()) as { title?: string }',
            "  const item = createPrimaryRecord(body.title ?? 'Nuevo item')",
            '  return NextResponse.json({ item }, { status: 201 })',
            '}',
          ].join('\n'),
    },
    {
      path: 'lib/contract-data.ts',
      content: isInteractiveGame
        ? buildGameDataFile()
        : [
            'type PrimaryRecord = {',
            '  id: string',
            '  title: string',
            '  status: "draft" | "ready"',
            '}',
            '',
            'const items: PrimaryRecord[] = [',
            "  { id: 'seed-1', title: 'Primer entregable', status: 'ready' },",
            "  { id: 'seed-2', title: 'Revision pendiente', status: 'draft' },",
            ']',
            '',
            'export async function listPrimaryRecords() {',
            '  return { items }',
            '}',
            '',
            'export function createPrimaryRecord(title: string) {',
            "  const item: PrimaryRecord = { id: `item-${items.length + 1}`, title, status: 'draft' }",
            '  items.unshift(item)',
            '  return item',
            '}',
          ].join('\n'),
    },
    {
      path: 'lib/contracts.ts',
      content: [`export const contracts = ${contractConst} as const`, ''].join('\n'),
    },
  ]
}

export function getPrimaryApiRoutePath(
  scaffold: ScaffoldFile[],
  contracts?: ApiContract[]
): string {
  const scaffoldMatch = scaffold.find((file) => /app\/api\/.+\/route\.ts$/.test(file.path))
  if (scaffoldMatch) return scaffoldMatch.path

  const apiSegment = contracts?.[0]?.path.split('/').filter(Boolean).pop() ?? 'records'
  return `app/api/${apiSegment}/route.ts`
}

export function buildBackendImplementationFiles(
  brief: WorkflowV2ProjectBrief,
  scaffold: ScaffoldFile[],
  contracts: ApiContract[]
): ScaffoldFile[] {
  const apiRoutePath = getPrimaryApiRoutePath(scaffold, contracts)

  if (detectDomain(brief) === 'interactive-game') {
    return [
      {
        path: apiRoutePath,
        content: buildGameRouteFile(),
      },
      {
        path: 'lib/contract-data.ts',
        content: buildGameDataFile(),
      },
    ]
  }

  return [
    {
      path: apiRoutePath,
      content: [
        "import { NextResponse } from 'next/server'",
        "import { createPrimaryRecord, listPrimaryRecords } from '@/lib/contract-data'",
        '',
        'export async function GET() {',
        '  const data = await listPrimaryRecords()',
        '  return NextResponse.json(data)',
        '}',
        '',
        'export async function POST(request: Request) {',
        '  const body = (await request.json()) as { title?: string }',
        "  const safeTitle = body.title?.trim() || 'Nuevo item'",
        '  const item = createPrimaryRecord(safeTitle)',
        '  return NextResponse.json({ item }, { status: 201 })',
        '}',
      ].join('\n'),
    },
    {
      path: 'lib/contract-data.ts',
      content: [
        'type PrimaryRecord = {',
        '  id: string',
        '  title: string',
        '  status: "draft" | "ready"',
        '}',
        '',
        'const items: PrimaryRecord[] = [',
        "  { id: 'seed-1', title: 'Primer entregable', status: 'ready' },",
        "  { id: 'seed-2', title: 'Revision pendiente', status: 'draft' },",
        ']',
        '',
        'export async function listPrimaryRecords() {',
        '  return { items }',
        '}',
        '',
        'export function createPrimaryRecord(title: string) {',
        "  const item: PrimaryRecord = { id: `item-${items.length + 1}`, title, status: 'draft' }",
        '  items.unshift(item)',
        '  return item',
        '}',
      ].join('\n'),
    },
  ]
}

export function buildFrontendImplementationFiles(brief: WorkflowV2ProjectBrief): ScaffoldFile[] {
  if (detectDomain(brief) === 'interactive-game') {
    return [
      {
        path: 'app/page.tsx',
        content: buildTetrisPage(brief),
      },
    ]
  }

  return [
    {
      path: 'app/page.tsx',
      content: [
        "import { listPrimaryRecords } from '@/lib/contract-data'",
        '',
        'function statusTone(status: "draft" | "ready") {',
        "  return status === 'ready' ? '#1d4f45' : '#b75d39'",
        '}',
        '',
        'export default async function Page() {',
        '  const data = await listPrimaryRecords()',
        '',
        '  return (',
        '    <main style={{ padding: 32, fontFamily: "sans-serif" }}>',
        `      <p style={{ textTransform: 'uppercase', letterSpacing: '0.24em', fontSize: 11 }}>Proyecto</p>`,
        `      <h1 style={{ fontSize: 40, marginTop: 12 }}>${brief.projectName}</h1>`,
        `      <p style={{ maxWidth: 680, lineHeight: 1.7 }}>${brief.description}</p>`,
        '      <section style={{ marginTop: 28, display: "grid", gap: 16 }}>',
        '        {data.items.map((item) => (',
        '          <article',
        '            key={item.id}',
        '            style={{',
        '              border: "1px solid rgba(0,0,0,0.12)",',
        '              borderRadius: 20,',
        '              padding: 20,',
        '              background: "rgba(255,255,255,0.7)",',
        '            }}',
        '          >',
        '            <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>',
        '              <strong>{item.title}</strong>',
        '              <span style={{ color: statusTone(item.status), fontSize: 12 }}>{item.status}</span>',
        '            </div>',
        '          </article>',
        '        ))}',
        '      </section>',
        '    </main>',
        '  )',
        '}',
      ].join('\n'),
    },
  ]
}

export function buildSecurityGuidance(_brief: WorkflowV2ProjectBrief): string {
  return [
    'No exponer secrets al cliente.',
    'Mantener IO externo y credenciales en server-only.',
    'Validar payloads de entrada antes de mutaciones.',
    'Preparar auth de sesion en todas las rutas principales.',
  ].join('\n')
}

export function buildReviewSummary(report: ValidationReport, session: WorkflowSession): string {
  const outcome = report.valid ? 'READY_FOR_BUILD' : 'NEEDS_FIXES'

  return [
    `Session: ${session.id}`,
    `Outcome: ${outcome}`,
    `Stage: ${session.stage}`,
    `Artifacts: ${Object.keys(session.artifacts).join(', ')}`,
    `Errors: ${report.issues.filter((issue) => issue.severity === 'error').length}`,
    `Warnings: ${report.issues.filter((issue) => issue.severity === 'warning').length}`,
  ].join('\n')
}

export function buildReviewNarrative(report: ValidationReport, session: WorkflowSession): string {
  const verdict = report.valid ? 'READY_FOR_BUILD' : 'NEEDS_FIXES'
  const issueLines = report.issues.length
    ? report.issues.map((issue) => `- [${issue.severity}] ${issue.message}`).join('\n')
    : '- Sin issues detectados por la validacion automatica.'

  return [
    `Veredicto: ${verdict}`,
    `Proyecto: ${session.artifacts.brief?.projectName ?? session.id}`,
    `Fase actual: ${session.stage}`,
    '',
    'Resumen:',
    issueLines,
  ].join('\n')
}

export function buildArchitectureArtifacts(brief: WorkflowV2ProjectBrief): ArtifactBundle {
  const contracts = buildContracts(brief)
  const architecture = buildArchitectureSpec(brief, contracts)
  const scaffold = buildInitialScaffold(brief, contracts)

  return {
    strategy: buildKickoffStrategy(brief),
    architecture,
    contracts,
    scaffold,
  }
}

export function buildImplementedArtifacts(brief: WorkflowV2ProjectBrief, artifacts: ArtifactBundle): ArtifactBundle {
  const scaffold = artifacts.scaffold ?? []
  const contracts = artifacts.contracts ?? []
  const implemented = mergeScaffold(
    mergeScaffold(scaffold, buildBackendImplementationFiles(brief, scaffold, contracts)),
    buildFrontendImplementationFiles(brief)
  )

  return {
    ...artifacts,
    scaffold: implemented,
    security: buildSecurityGuidance(brief),
  }
}

export function buildValidationForSession(session: WorkflowSession): ValidationReport {
  return validateScaffold(session.artifacts.scaffold ?? [])
}
