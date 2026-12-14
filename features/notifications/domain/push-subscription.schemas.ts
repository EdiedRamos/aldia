import { z } from 'zod'

const IPV4_HOSTNAME_REGEX = /^\d{1,3}(?:\.\d{1,3}){3}$/

function isSafePublicHttpsEndpoint(value: string): boolean {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:') {
      return false
    }

    if (parsed.username || parsed.password) {
      return false
    }

    const hostname = parsed.hostname.toLowerCase()
    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      hostname.startsWith('[') ||
      IPV4_HOSTNAME_REGEX.test(hostname) ||
      !hostname.includes('.')
    ) {
      return false
    }

    return true
  } catch {
    return false
  }
}

const httpsEndpointSchema = z
  .string()
  .trim()
  .url('El endpoint de suscripción push no es una URL válida.')
  .refine(isSafePublicHttpsEndpoint, {
    message:
      'El endpoint de suscripción push debe usar HTTPS hacia un dominio público válido.',
  })

export const subscribePushInputSchema = z.object({
  endpoint: httpsEndpointSchema,
  keys: z.object({
    p256dh: z
      .string()
      .trim()
      .min(1, 'La clave pública p256dh de la suscripción es obligatoria.'),
    auth: z
      .string()
      .trim()
      .min(1, 'La clave auth de la suscripción es obligatoria.'),
  }),
})

export type SubscribePushPayload = z.infer<typeof subscribePushInputSchema>

export const unsubscribePushInputSchema = z.object({
  endpoint: httpsEndpointSchema,
})

export type UnsubscribePushPayload = z.infer<typeof unsubscribePushInputSchema>

export const sendTestPushInputSchema = z.object({
  endpoint: httpsEndpointSchema.optional(),
})

export type SendTestPushPayload = z.infer<typeof sendTestPushInputSchema>
