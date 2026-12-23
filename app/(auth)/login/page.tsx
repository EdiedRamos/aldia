import Link from 'next/link'
import { ArrowLeftIcon } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { LoginForm } from '@/features/auth/ui/login-form'
import { ThemeToggle } from '@/shared/ui/theme-toggle'

export default function LoginPage() {
  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6 md:p-10">
      <div className="absolute top-[calc(env(safe-area-inset-top)+1rem)] left-4">
        <Link
          href="/"
          className={buttonVariants({
            variant: 'ghost',
            size: 'sm',
            className: 'text-muted-foreground hover:text-foreground',
          })}
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          <span>Inicio</span>
        </Link>
      </div>
      <div className="absolute top-[calc(env(safe-area-inset-top)+1rem)] right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <LoginForm />
      </div>
    </div>
  )
}
