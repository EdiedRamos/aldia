/**
 * External links shown on the public landing page.
 * Update these URLs (or set NEXT_PUBLIC_GITHUB_REPO_URL) if the repository moves.
 */
const DEFAULT_GITHUB_REPO_URL = 'https://github.com/EdiedRamos/aldia'

const githubRepoUrl =
  process.env.NEXT_PUBLIC_GITHUB_REPO_URL?.trim() || DEFAULT_GITHUB_REPO_URL

export const LANDING_LINKS = {
  githubRepo: githubRepoUrl,
  adrsIndex: `${githubRepoUrl}/tree/main/docs/adr`,
  highlightedAdrs: [
    {
      id: 'ADR-0001',
      title: 'Clean Architecture por features',
      href: `${githubRepoUrl}/blob/main/docs/adr/0001-clean-architecture-y-organizacion-por-features.md`,
    },
    {
      id: 'ADR-0004',
      title: 'Web Push nativo con VAPID',
      href: `${githubRepoUrl}/blob/main/docs/adr/0004-notificaciones-web-push-nativas-con-vapid.md`,
    },
    {
      id: 'ADR-0005',
      title: 'Cron idempotente serverless',
      href: `${githubRepoUrl}/blob/main/docs/adr/0005-motor-de-recordatorios-idempotente-y-cron-serverless.md`,
    },
  ],
} as const
