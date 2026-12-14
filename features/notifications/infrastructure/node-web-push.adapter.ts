import 'server-only'
import { sendNotification as sendWebPushNotification } from 'web-push'

import {
  NotificationDomainError,
  type PushNotificationPayload,
  type PushSendResult,
  type PushSubscriptionTarget,
} from '@/features/notifications/domain/push-subscription.entity'
import type { WebPushGateway } from '@/features/notifications/domain/push-subscription.ports'

interface VapidConfig {
  subject: string
  publicKey: string
  privateKey: string
}

function getVapidConfig(): VapidConfig {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const subject = process.env.VAPID_SUBJECT?.trim()

  if (!publicKey || !privateKey || !subject) {
    throw new NotificationDomainError(
      'PUSH_NOT_CONFIGURED',
      'Missing NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, or VAPID_SUBJECT',
      'El servicio de notificaciones push no está configurado en el servidor.'
    )
  }

  return { subject, publicKey, privateKey }
}

function getErrorStatusCode(error: unknown): number | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    typeof (error as { statusCode?: unknown }).statusCode === 'number'
  ) {
    return (error as { statusCode: number }).statusCode
  }
  return undefined
}

export class NodeWebPushAdapter implements WebPushGateway {
  async sendNotification(
    subscription: PushSubscriptionTarget,
    payload: PushNotificationPayload
  ): Promise<PushSendResult> {
    const vapidDetails = getVapidConfig()

    try {
      await sendWebPushNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.keys.p256dh,
            auth: subscription.keys.auth,
          },
        },
        JSON.stringify(payload),
        {
          vapidDetails,
        }
      )

      return { ok: true }
    } catch (error) {
      const statusCode = getErrorStatusCode(error)
      if (statusCode === 404 || statusCode === 410) {
        return { ok: false, expired: true }
      }

      console.error('[NodeWebPushAdapter] Failed to send web push:', {
        statusCode,
        message: error instanceof Error ? error.message : 'Unknown error',
      })

      return { ok: false }
    }
  }
}

export const nodeWebPushAdapter = new NodeWebPushAdapter()
