import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

import { NotificationDomainError } from '@/features/notifications/domain/push-subscription.entity'
import { notificationsContainer } from '@/features/notifications/infrastructure/notifications.container'
import { getCurrentUser } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user?.uid) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para probar las notificaciones.' },
      { status: 401 }
    )
  }

  if (user.isDemo) {
    return NextResponse.json(
      {
        error:
          'Las notificaciones push están disponibles solo en cuentas autorizadas.',
      },
      { status: 403 }
    )
  }

  const body = await request.json().catch(() => ({}))
  const endpoint =
    body && typeof body === 'object' && typeof body.endpoint === 'string'
      ? body.endpoint
      : undefined

  try {
    const result = await notificationsContainer.sendTestPush({
      userId: user.uid,
      endpoint,
    })

    if (result.sent === 0 && result.expired > 0) {
      return NextResponse.json(
        {
          error:
            'La suscripción de este dispositivo expiró. Vuelve a activar las alertas.',
          expired: true,
        },
        { status: 410 }
      )
    }

    if (result.sent === 0) {
      return NextResponse.json(
        {
          error:
            'No se pudo entregar la notificación de prueba. Intenta nuevamente.',
        },
        { status: 502 }
      )
    }

    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error:
            error.issues[0]?.message ?? 'Endpoint de suscripción inválido.',
        },
        { status: 400 }
      )
    }

    if (error instanceof NotificationDomainError) {
      const status =
        error.code === 'SUBSCRIPTION_NOT_FOUND'
          ? 404
          : error.code === 'PUSH_NOT_CONFIGURED'
            ? 503
            : 400
      return NextResponse.json({ error: error.userMessage }, { status })
    }

    console.error('[POST /api/push/test] Unexpected error:', error)
    return NextResponse.json(
      { error: 'No se pudo enviar la notificación de prueba.' },
      { status: 500 }
    )
  }
}
