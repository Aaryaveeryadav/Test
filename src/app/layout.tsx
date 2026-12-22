import type { Metadata, Viewport } from 'next'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/inter/800.css'
import '@fontsource/source-serif-4/600.css'
import '@fontsource/source-serif-4/700.css'
import './globals.css'
import { PWARegister } from '@/components/pwa-register'

export const metadata: Metadata = {
  title: {
    default: 'Kritin Sahayak — Secure Study Platform',
    template: '%s · Kritin Sahayak'
  },
  description:
    'Multi-school study platform for Class 10 & 12: grounded AI tutor over approved material, practice, assignments and progress — with a local AI model only.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#E11D48'
}

import { cookies } from 'next/headers'

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading-support preferences (large text / dyslexia-friendly reading) live in
  // cookies so the server renders the right classes — no layout redesign, both
  // languages and mobile layouts preserved.
  const a11yLarge = (await cookies()).get('sahayak-a11y-large')?.value === '1'
  const a11yDyslexia = (await cookies()).get('sahayak-a11y-dyslexia')?.value === '1'
  return (
    <html
      lang="en"
      className={`${a11yLarge ? 'a11y-large-text' : ''} ${a11yDyslexia ? 'a11y-dyslexia' : ''}`.trim() || undefined}
    >
      <body className="font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-rose-600 focus:px-3 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>
        <PWARegister />
        {children}
      </body>
    </html>
  )
}
