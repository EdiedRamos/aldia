import type { NotificationLogRepository } from '@/features/notifications/domain/notification-log.ports'
import {
  NotificationDomainError,
  type PushNotificationPayload,
  type PushSubscriptionRecord,
} from '@/features/notifications/domain/push-subscription.entity'
import type {
  PushSubscriptionRepository,
  WebPushGateway,
} from '@/features/notifications/domain/push-subscription.ports'
import {
  buildServiceWebPushLogId,
  evaluateServiceReminder,
} from '@/features/notifications/domain/service-reminder.policy'
import type { IServiceRepository } from '@/features/services/domain/service.repository'

export const SERVICE_REMINDER_URL = '/servicios'

export interface SendDueServicePushRemindersDependencies {
  pushSubscriptionRepository: PushSubscriptionRepository
  notificationLogRepository: NotificationLogRepository
  serviceRepository: IServiceRepository
  webPushGateway: WebPushGateway
  now?: () => Date
}

export interface SendDueServicePushRemindersResult {
  usersProcessed: number
  alertsSent: number
  expiredCleaned: number
  errors: number
}

/**
 * Orchestrates the daily Web Push reminder batch for due and overdue active services:
 * 1. Discovers all users with at least one active push subscription and groups them in memory.
 * 2. Loads only each user's active services and evaluates them against the current date in `America/Bogota`.
 * 3. Checks already-logged alerts in parallel via deterministic idempotency keys in `NotificationLogRepository`.
 * 4. Fans out each alert to all subscribed devices, purges expired (`404`/`410`) devices,
 *    and records the idempotency log once at least one device receives the notification.
 */
export async function sendDueServicePushRemindersUseCase(
  deps: SendDueServicePushRemindersDependencies
): Promise<SendDueServicePushRemindersResult> {
  const referenceDate = deps.now ? deps.now() : new Date()
  const allSubscriptions = await deps.pushSubscriptionRepository.listAll()

  const subscriptionsByUserId = new Map<string, PushSubscriptionRecord[]>()
  for (const subscription of allSubscriptions) {
    const uid = subscription.userId.trim()
    if (!uid) {
      continue
    }
    const existing = subscriptionsByUserId.get(uid)
    if (existing) {
      existing.push(subscription)
    } else {
      subscriptionsByUserId.set(uid, [subscription])
    }
  }

  let usersProcessed = 0
  let alertsSent = 0
  let expiredCleaned = 0
  let errors = 0

  for (const [userId, initialSubscriptions] of subscriptionsByUserId) {
    try {
      const [services, payments] = await Promise.all([
        deps.serviceRepository.findActiveByUserId(userId),
        deps.serviceRepository.findPaymentsByUserId(userId),
      ])

      const activeServices = services.filter(
        (service) => service.status === 'ACTIVE'
      )

      usersProcessed += 1

      const candidates = activeServices.flatMap((service) => {
        const evaluation = evaluateServiceReminder(
          service,
          referenceDate,
          payments
        )

        if (!evaluation) {
          return []
        }

        const logId = buildServiceWebPushLogId({
          userId,
          serviceId: evaluation.serviceId,
          period: evaluation.period,
          triggerType: evaluation.triggerType,
        })

        return [{ service, evaluation, logId }]
      })

      if (candidates.length === 0) {
        continue
      }

      const idempotencyChecks = await Promise.all(
        candidates.map(async (candidate) => {
          try {
            const alreadySent = await deps.notificationLogRepository.existsById(
              candidate.logId
            )
            return { candidate, alreadySent }
          } catch (checkError) {
            if (
              checkError instanceof NotificationDomainError &&
              checkError.code === 'PUSH_NOT_CONFIGURED'
            ) {
              throw checkError
            }

            errors += 1
            console.error(
              '[SendDueServicePushRemindersUseCase] Failed to check notification log:',
              {
                userId,
                serviceId: candidate.service.id,
                logId: candidate.logId,
                error: checkError,
              }
            )
            return { candidate, alreadySent: true }
          }
        })
      )

      let userSubscriptions = [...initialSubscriptions]

      for (const { candidate, alreadySent } of idempotencyChecks) {
        if (alreadySent || userSubscriptions.length === 0) {
          continue
        }

        const { service, evaluation, logId } = candidate

        try {
          const payload: PushNotificationPayload = {
            title: evaluation.title,
            body: evaluation.body,
            url: SERVICE_REMINDER_URL,
            tag: `service-${service.id}`,
          }

          let deliveredCount = 0
          const expiredSubscriptionIds = new Set<string>()

          for (const subscription of userSubscriptions) {
            try {
              const result = await deps.webPushGateway.sendNotification(
                {
                  endpoint: subscription.endpoint,
                  keys: subscription.keys,
                },
                payload
              )

              if (result.ok) {
                deliveredCount += 1
              } else if (result.expired) {
                expiredSubscriptionIds.add(subscription.id)
                try {
                  await deps.pushSubscriptionRepository.deleteById(
                    subscription.id
                  )
                  expiredCleaned += 1
                } catch (deleteError) {
                  errors += 1
                  console.error(
                    '[SendDueServicePushRemindersUseCase] Failed to delete expired subscription:',
                    {
                      userId,
                      subscriptionId: subscription.id,
                      message:
                        deleteError instanceof Error
                          ? deleteError.message
                          : 'Unknown error',
                    }
                  )
                }
              } else {
                errors += 1
              }
            } catch (sendError) {
              if (
                sendError instanceof NotificationDomainError &&
                sendError.code === 'PUSH_NOT_CONFIGURED'
              ) {
                throw sendError
              }

              errors += 1
              console.error(
                '[SendDueServicePushRemindersUseCase] Unexpected error sending push notification:',
                {
                  userId,
                  serviceId: service.id,
                  subscriptionId: subscription.id,
                  message:
                    sendError instanceof Error
                      ? sendError.message
                      : 'Unknown error',
                }
              )
            }
          }

          if (expiredSubscriptionIds.size > 0) {
            userSubscriptions = userSubscriptions.filter(
              (sub) => !expiredSubscriptionIds.has(sub.id)
            )
          }

          if (deliveredCount > 0) {
            await deps.notificationLogRepository.save({
              id: logId,
              userId,
              channel: 'WEB_PUSH',
              targetType: 'SERVICE_WEB_PUSH',
              serviceId: evaluation.serviceId,
              period: evaluation.period,
              triggerType: evaluation.triggerType,
              status: 'SENT',
              deliveredCount,
              sentAt: referenceDate.toISOString(),
            })
            alertsSent += 1
          }
        } catch (alertError) {
          if (
            alertError instanceof NotificationDomainError &&
            alertError.code === 'PUSH_NOT_CONFIGURED'
          ) {
            throw alertError
          }

          errors += 1
          console.error(
            '[SendDueServicePushRemindersUseCase] Failed to process service reminder:',
            {
              userId,
              serviceId: service.id,
              logId,
              error: alertError,
            }
          )
        }
      }
    } catch (userError) {
      if (
        userError instanceof NotificationDomainError &&
        userError.code === 'PUSH_NOT_CONFIGURED'
      ) {
        throw userError
      }

      errors += 1
      console.error(
        '[SendDueServicePushRemindersUseCase] Failed to process user services:',
        {
          userId,
          error: userError,
        }
      )
    }
  }

  return {
    usersProcessed,
    alertsSent,
    expiredCleaned,
    errors,
  }
}

export class SendDueServicePushRemindersUseCase {
  constructor(private readonly deps: SendDueServicePushRemindersDependencies) {}

  execute(): Promise<SendDueServicePushRemindersResult> {
    return sendDueServicePushRemindersUseCase(this.deps)
  }
}
