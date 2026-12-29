const USER_TAG_PREFIX = 'user'

function normalizeUserId(uid: string): string {
  const normalized = uid.trim()
  if (!normalized) {
    throw new Error('Cache tag requires a non-empty user ID')
  }
  return normalized
}

export function userTag(uid: string): string {
  return `${USER_TAG_PREFIX}:${normalizeUserId(uid)}`
}

export function contactsTag(uid: string): string {
  return `${userTag(uid)}:contacts`
}

export function loansTag(uid: string): string {
  return `${userTag(uid)}:loans`
}

export function servicesTag(uid: string): string {
  return `${userTag(uid)}:services`
}

export function servicePaymentsTag(uid: string): string {
  return `${userTag(uid)}:service-payments`
}

export function whatsappTemplatesTag(uid: string): string {
  return `${userTag(uid)}:whatsapp-templates`
}
