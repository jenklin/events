import './globals.css'
import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import localFont from 'next/font/local'

const inter = localFont({ src: './fonts/inter-latin-wght-normal.woff2', weight: '100 900', variable: '--font-inter', display: 'swap' })
const playfair = localFont({ src: './fonts/playfair-display-latin-wght-normal.woff2', weight: '400 900', variable: '--font-playfair', display: 'swap' })
const jetbrains = localFont({ src: './fonts/jetbrains-mono-latin-wght-normal.woff2', weight: '100 800', variable: '--font-jetbrains', display: 'swap' })

export const metadata: Metadata = {
  title: 'cloudpeers Gallery',
  description: 'cloudpeers Events Photo Gallery - Share event photos with magic link access',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen font-sans bg-paradigm-deep-black text-paradigm-text antialiased">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:p-6">{children}</div>
      </body>
    </html>
  )
}
