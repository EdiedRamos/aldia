import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

import { NotificationDomainError } from '@/features/notifications/domain/push-subscription.entity'
import { notificationsContainer } from '@/features/notifications/infrastructure/notifications.container'
import { getCurrentUser } from '@/lib/auth'

export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user?.uid) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para activar las notificaciones.' },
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

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json(
      { error: 'Datos de suscripción inválidos.' },
      { status: 400 }
    )
  }

  const userAgent = request.headers.get('user-agent') ?? undefined

  try {
    const record = await notificationsContainer.subscribePush({
      userId: user.uid,
      endpoint: body.endpoint,
      keys: body.keys,
      userAgent,
    })

    return NextResponse.json({ ok: true, id: record.id })
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error:
            error.issues[0]?.message ?? 'Datos de suscripción push inválidos.',
        },
        { status: 400 }
      )
    }

    if (error instanceof NotificationDomainError) {
      return NextResponse.json({ error: error.userMessage }, { status: 400 })
    }

    console.error('[POST /api/push/subscribe] Unexpected error:', error)
    return NextResponse.json(
      { error: 'No se pudo guardar la suscripción de notificaciones.' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user?.uid) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para gestionar las notificaciones.' },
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

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json(
      { error: 'Debes indicar el endpoint de la suscripción a eliminar.' },
      { status: 400 }
    )
  }

  try {
    const result = await notificationsContainer.unsubscribePush({
      userId: user.uid,
      endpoint: body.endpoint,
    })

    return NextResponse.json({ ok: true, deleted: result.deleted })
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

    console.error('[DELETE /api/push/subscribe] Unexpected error:', error)
    return NextResponse.json(
      { error: 'No se pudo eliminar la suscripción de notificaciones.' },
      { status: 500 }
    )
  }
}
