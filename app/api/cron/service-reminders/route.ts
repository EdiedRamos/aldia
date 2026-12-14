import { timingSafeEqual } from 'node:crypto'

import { NextResponse } from 'next/server'

import { demoContainer } from '@/features/demo/infrastructure/demo.container'
import { NotificationDomainError } from '@/features/notifications/domain/push-subscription.entity'
import { notificationsContainer } from '@/features/notifications/infrastructure/notifications.container'

const BEARER_PREFIX = 'Bearer '

function isAuthorizedCronRequest(
  request: Request,
  expectedSecret: string
): boolean {
  const authHeader = request.headers.get('authorization')
  if (!authHeader || !authHeader.startsWith(BEARER_PREFIX)) {
    return false
  }

  const providedToken = authHeader.slice(BEARER_PREFIX.length)
  const expectedBuffer = Buffer.from(expectedSecret, 'utf8')
  const providedBuffer = Buffer.from(providedToken, 'utf8')

  if (expectedBuffer.length !== providedBuffer.length) {
    return false
  }

  return timingSafeEqual(expectedBuffer, providedBuffer)
}

export async function GET(request: Request) {
  const expectedSecret = process.env.CRON_SECRET?.trim()
  if (!expectedSecret) {
    console.error(
      '[GET /api/cron/service-reminders] Missing CRON_SECRET in environment'
    )
    return NextResponse.json(
      { error: 'Configuración del servidor incompleta.' },
      { status: 500 }
    )
  }

  if (!isAuthorizedCronRequest(request, expectedSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const summary = await notificationsContainer.sendDueServicePushReminders()

    let demoCleanup = {
      demoUsersCleaned: 0,
      deletedDocuments: 0,
      deletedUsers: 0,
      storageFilesCleaned: 0,
      errors: 0,
    }
    try {
      demoCleanup = await demoContainer.cleanupExpiredDemoData()
    } catch (cleanupError) {
      demoCleanup = {
        demoUsersCleaned: 0,
        deletedDocuments: 0,
        deletedUsers: 0,
        storageFilesCleaned: 0,
        errors: 1,
      }
      console.error(
        '[GET /api/cron/service-reminders] Demo cleanup failed:',
        cleanupError
      )
    }

    return NextResponse.json(
      {
        ...summary,
        demoUsersCleaned: demoCleanup.demoUsersCleaned,
        storageFilesCleaned: demoCleanup.storageFilesCleaned,
        demoCleanup,
      },
      { status: 200 }
    )
  } catch (error) {
    if (
      error instanceof NotificationDomainError &&
      error.code === 'PUSH_NOT_CONFIGURED'
    ) {
      return NextResponse.json({ error: error.userMessage }, { status: 503 })
    }

    console.error('[GET /api/cron/service-reminders] Unexpected error:', error)
    return NextResponse.json(
      { error: 'Error ejecutando el envío de recordatorios de servicios.' },
      { status: 500 }
    )
  }
}
