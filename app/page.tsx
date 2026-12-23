import type { Metadata } from 'next'

import { LandingPageView } from '@/features/landing/ui/landing-page-view'

export const metadata: Metadata = {
  title: 'aldia — Controla tus préstamos, intereses y servicios',
  description:
    'PWA para controlar préstamos, intereses, servicios recurrentes, tarjetas visuales para WhatsApp y recordatorios Web Push automáticos.',
}

export default function LandingPage() {
  return <LandingPageView />
}
