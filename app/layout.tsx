import type { Metadata } from 'next'
import { IBM_Plex_Mono, Space_Grotesk } from 'next/font/google'
import { Toaster } from 'sonner'
import { GlobalNavigation } from '@/components/v2/GlobalNavigation'
import './globals.css'

const spaceGrotesk = Space_Grotesk({
  variable: '--font-space-grotesk',
  subsets: ['latin'],
})

const plexMono = IBM_Plex_Mono({
  variable: '--font-plex-mono',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
})

export const metadata: Metadata = {
  title: 'NexAI Orchestrator V2',
  description: 'Arquitectura v2 desde cero para coordinacion multiagente y validacion centralizada.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es">
      <body className={`${spaceGrotesk.variable} ${plexMono.variable}`}>
        <GlobalNavigation />
        {children}
        <Toaster
          position="bottom-right"
          theme="dark"
          toastOptions={{
            style: {
              fontFamily: 'var(--font-plex-mono)',
              fontSize: '11px',
              background: '#101217',
              border: '1px solid rgba(255,255,255,0.12)',
              color: 'rgba(255,255,255,0.9)',
            },
          }}
        />
      </body>
    </html>
  )
}
