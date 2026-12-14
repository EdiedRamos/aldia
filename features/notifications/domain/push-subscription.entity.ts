export interface PushSubscriptionKeys {
  p256dh: string
  auth: string
}

export interface PushSubscriptionRecord {
  id: string
  userId: string
  endpoint: string
  keys: PushSubscriptionKeys
  userAgent?: string
  createdAt: string
  updatedAt: string
}

export interface PushSubscriptionTarget {
  endpoint: string
  keys: PushSubscriptionKeys
}

export interface PushNotificationPayload {
  title: string
  body: string
  url: string
  tag: string
}

export interface PushSendResult {
  ok: boolean
  expired?: boolean
}

export type NotificationDomainErrorCode =
  | 'INVALID_SUBSCRIPTION'
  | 'SUBSCRIPTION_NOT_FOUND'
  | 'PUSH_NOT_CONFIGURED'
  | 'PUSH_SEND_FAILED'

export class NotificationDomainError extends Error {
  readonly code: NotificationDomainErrorCode
  readonly userMessage: string

  constructor(
    code: NotificationDomainErrorCode,
    message: string,
    userMessage: string
  ) {
    super(message)
    this.name = 'NotificationDomainError'
    this.code = code
    this.userMessage = userMessage
  }
}
