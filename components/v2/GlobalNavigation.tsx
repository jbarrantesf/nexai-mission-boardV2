'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

function pathLabel(pathname: string) {
  if (pathname === '/') return 'Panel principal'
  if (pathname.startsWith('/office/')) return 'Mission Theater'
  return 'NexAI'
}

export function GlobalNavigation() {
  const pathname = usePathname()
  const router = useRouter()

  if (pathname === '/' || pathname.startsWith('/office/')) {
    return null
  }

  const label = pathLabel(pathname)

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 px-4 py-3 md:px-6">
      <div className="pointer-events-auto mx-auto flex max-w-[1680px] items-center justify-between gap-3">
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-[rgba(6,10,16,0.76)] px-2 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.28)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-full border border-white/10 bg-white/5 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/74 transition hover:bg-white/10 hover:text-white"
          >
            Atrás
          </button>
          <Link
            href="/"
            className={`rounded-full px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] transition ${
              pathname === '/'
                ? 'border border-[#8ad7cc55] bg-[#8ad7cc] text-[#071118]'
                : 'border border-white/10 bg-white/5 text-white/74 hover:bg-white/10 hover:text-white'
            }`}
          >
            Inicio
          </Link>
        </div>

        <div className="rounded-full border border-white/10 bg-[rgba(6,10,16,0.76)] px-4 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.28)] backdrop-blur-xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#91d7ff]">{label}</p>
        </div>
      </div>
    </div>
  )
}
