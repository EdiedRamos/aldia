import { LandingEngineering } from '@/features/landing/ui/landing-engineering'
import { LandingFeatures } from '@/features/landing/ui/landing-features'
import { LandingFooter } from '@/features/landing/ui/landing-footer'
import { LandingHero } from '@/features/landing/ui/landing-hero'
import { LandingNavbar } from '@/features/landing/ui/landing-navbar'

export function LandingPageView() {
  return (
    <div className="flex min-h-svh flex-col overflow-x-clip bg-background text-foreground">
      <LandingNavbar />
      <main className="flex-1">
        <LandingHero />
        <LandingFeatures />
        <LandingEngineering />
      </main>
      <LandingFooter />
    </div>
  )
}
