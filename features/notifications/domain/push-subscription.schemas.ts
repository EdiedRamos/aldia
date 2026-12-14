import { z } from 'zod'

const httpsEndpointSchema = z
  .string()
  .trim()
  .url('El endpoint de suscripción push no es una URL válida.')
  .refine(
    (value) => {
      try {
        return new URL(value).protocol === 'https:'
      } catch {
        return false
      }
    },
    { message: 'El endpoint de suscripción push debe usar HTTPS.' }
  )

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
