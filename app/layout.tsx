import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'

import { Toaster } from '@/components/ui/sonner'

import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'aldia',
  applicationName: 'aldia',
  description:
    'Gestiona tus préstamos, cobros y servicios con aldia. Registra abonos, controla pagos adelantados de pagos y automatiza recordatorios por WhatsApp.',
  appleWebApp: {
    capable: true,
    title: 'aldia',
    statusBarStyle: 'default',
  },
}

export const viewport: Viewport = {
  themeColor: '#059669',
  viewportFit: 'cover',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster />
      </body>
    </html>
  )
}
