# ADR-0005: Motor diario de recordatorios idempotente y Cron serverless

- **Estado:** `Aceptado`
- **Fecha:** 2026-12-14

## Contexto y Problema

Contar con suscripciones Web Push activas ([ADR-0004](./0004-notificaciones-web-push-nativas-con-vapid.md)) no basta por sí solo: **aldia** necesita un proceso automático que evalúe diariamente qué servicios recurrentes están próximos a vencer o vencieron recientemente y despache alertas oportunas al propietario sin intervención manual.

Diseñar este motor sobre arquitectura serverless (Vercel Functions + Cloud Firestore) presenta cuatro desafíos técnicos críticos:

1. **Precisión de calendario y fin de mes:** los servidores serverless corren en UTC, mientras los usuarios operan en `America/Bogota` (UTC-5). Además, servicios con `billingDay` en 29, 30 o 31 deben ajustarse en meses cortos (por ejemplo, febrero) y manejar cruces de mes/año (por ejemplo, el 29 de abril evaluando un vencimiento del 2 de mayo, o el 1 de abril evaluando un vencimiento del 31 de marzo).
2. **Idempotencia estricta ante reintentos:** los schedulers HTTP (Vercel Cron) o disparos manuales de recuperación pueden invocar el mismo endpoint más de una vez el mismo día; enviar alertas duplicadas degrada gravemente la experiencia del usuario.
3. **Protección del endpoint Cron:** un Route Handler público bajo `/api/cron/*` podría ser invocado por terceros maliciosos para disparar envíos masivos o agotar cuotas de Firestore si no exige autenticación criptográficamente robusta.
4. **Aislamiento de fallos y ruta de crecimiento:** un fallo de red con un dispositivo o un usuario no debe abortar el procesamiento del resto, y la arquitectura debe dejar clara la transición cuando el volumen de usuarios crezca más allá de una única función serverless.

## Decisión Tomada

Implementar un **motor diario de recordatorios de servicios** compuesto por una política pura de dominio (`evaluateServiceReminder`), un caso de uso orquestador resiliente (`SendDueServicePushRemindersUseCase`), una **llave determinística de idempotencia en `notification_logs`** y un **disparo diario por Vercel Cron autenticado con `CRON_SECRET`**.

### 1. Política pura de evaluación (`evaluateServiceReminder`)

Ubicada en `features/notifications/domain/service-reminder.policy.ts` (100% TypeScript puro, sin dependencias externas):

- **Filtro de elegibilidad:** solo evalúa servicios con `status === 'ACTIVE'` y excluye cualquier periodo ya cubierto por un pago activo (`isActiveServicePayment`, ignorando pagos `VOIDED`).
- **Calendario estricto en `America/Bogota`:** convierte la fecha de referencia (`Date` o `YYYY-MM-DD`) mediante `getBogotaCalendarDate` usando `Intl.DateTimeFormat` en zona `America/Bogota`.
- **Ventana de 3 periodos y ajuste de fin de mes:** evalúa `[periodoAnterior, periodoActual, periodoSiguiente]` descartando periodos anteriores a `service.startPeriod` y aplicando `getClampedDueDay(year, month, service.billingDay)` (acotando al último día válido del mes).
- **Cuatro hitos de disparo (`ServiceReminderTriggerType`):**
  - `DAYS_BEFORE_3` (`diffDays === 3`): _"Próximo vencimiento"_ — faltan 3 días.
  - `DAYS_BEFORE_1` (`diffDays === 1`): _"Servicio vence mañana"_ — falta 1 día.
  - `DUE_TODAY` (`diffDays === 0`): _"Servicio vence hoy"_ — vence hoy.
  - `OVERDUE_1` (`diffDays === -1`): _"Servicio vencido"_ — venció ayer y sigue pendiente.

### 2. Idempotencia determinística en `notification_logs`

- **Identificador compuesto determinístico (`buildServiceWebPushLogId`):**

  ```text
  ${userId}_SERVICE_WEB_PUSH_${serviceId}_${period}_${triggerType}
  ```

- **Semántica de registro (`FirestoreNotificationLogRepository`):**
  - Antes de despachar un recordatorio, `sendDueServicePushRemindersUseCase` consulta `notificationLogRepository.existsById(logId)`. Si ya existe, omite el envío por completo.
  - Si no existe, hace fan-out hacia todas las suscripciones registradas del usuario (`pushSubscriptionRepository.listByUserId(userId)`), limpia automáticamente cualquier dispositivo que devuelva `404`/`410` (`expiredCleaned`), y **únicamente si al menos un dispositivo recibió el mensaje (`deliveredCount > 0`)** guarda el registro en `notification_logs` con `channel: 'WEB_PUSH'`, `targetType: 'SERVICE_WEB_PUSH'`, `status: 'SENT'`, `deliveredCount` y `sentAt`.
  - Si todos los envíos fallan temporalmente (por ejemplo, caída transitoria del Push Service), **no se escribe el log**, permitiendo que un reintento posterior entregue la alerta.
- **Seguridad e índices:** `notification_logs` es estrictamente solo-servidor en `firestore.rules` (`allow read, write: if false`) y cuenta con índice compuesto `(userId ASC, sentAt DESC)` en `firestore.indexes.json`.

### 3. Orquestación resiliente (`SendDueServicePushRemindersUseCase`)

En `features/notifications/application/send-due-service-push-reminders.use-case.ts`:

- Descubre el conjunto deduplicado de `userId` con al menos una suscripción activa (`pushSubscriptionRepository.listAll()`).
- Por cada usuario, carga sus `services` y `servicePayments` en paralelo (`Promise.all`), filtra los activos y evalúa cada servicio.
- Encapsula errores por usuario, por alerta y por dispositivo individual para que una falla puntual incremente `errors` sin interrumpir el resto del lote (propagando únicamente `PUSH_NOT_CONFIGURED` para devolver `503` de forma inmediata si faltan credenciales VAPID).
- Retorna un resumen estructurado para observabilidad: `{ usersProcessed, alertsSent, expiredCleaned, errors }`.

### 4. Disparo diario serverless autenticado con `CRON_SECRET`

- **Programación en `vercel.json`:**

  ```json
  {
    "crons": [
      {
        "path": "/api/cron/service-reminders",
        "schedule": "0 13 * * *"
      }
    ]
  }
  ```

  La expresión `0 13 * * *` (13:00 UTC) corresponde exactamente a las **08:00 AM hora Colombia (`America/Bogota`, UTC-5)**.

- **Autenticación fail-closed (`app/api/cron/service-reminders/route.ts`):**
  - Verifica que `process.env.CRON_SECRET` esté configurado (si falta, responde `500` y registra el error).
  - Valida la cabecera `Authorization: Bearer <CRON_SECRET>` comparando los buffers UTF-8 en **tiempo constante** con `timingSafeEqual` de `node:crypto` para mitigar ataques de temporización, respondiendo `401 Unauthorized` ante cualquier credencial ausente o inválida.
  - Invoca `notificationsContainer.sendDueServicePushReminders()` y responde `200` con las métricas del lote (`usersProcessed`, `alertsSent`, `expiredCleaned`, `errors`).

## Alternativas Descartadas

- **Servidor siempre encendido (`node-cron` / VPS dedicado):** descartado porque rompe el costo operativo de `$0` e introduce administración de procesos, monitoreo de disponibilidad y parches de sistema operativo innecesarios para una ejecución diaria de pocos segundos.
- **Cloud Functions for Firebase programadas (`onSchedule`):** descartadas porque requieren activar el plan de facturación Blaze en Google Cloud y dividir el código de despliegue fuera de Vercel/Next.js, duplicando pipelines y configuración de secretos.
- **Almacenar `lastRemindedAt` dentro del documento `services/{serviceId}` en lugar de `notification_logs`:** descartado porque sobrescribe el historial de alertas, no diferencia limpiamente los cuatro hitos (`DAYS_BEFORE_3`, `DAYS_BEFORE_1`, `DUE_TODAY`, `OVERDUE_1`) por periodo `YYYY-MM` y acopla el estado de mensajería al modelo contable del servicio.
- **Comparación de `CRON_SECRET` con operador `===`:** descartada en favor de `crypto.timingSafeEqual` como buena práctica estándar de seguridad en verificación de secretos compartidos.

## Consecuencias Positivas/Negativas

### Positivas

- **Cero alertas duplicadas:** la clave determinística `${userId}_SERVICE_WEB_PUSH_${serviceId}_${period}_${triggerType}` asegura idempotencia ante reintentos del Cron o invocaciones manuales de contingencia.
- **Cero costo operativo e infraestructura mínima:** el disparo diario corre nativamente dentro del plan de Vercel sin servidores persistentes ni colas adicionales.
- **Exactitud contable en Colombia:** las pruebas unitarias (`service-reminder.policy.test.ts` y `send-due-service-push-reminders.use-case.test.ts`) verifican cambios de mes/año, años bisiestos, días 31 acotados a febrero y horarios nocturnos UTC vs. `America/Bogota`.
- **Observabilidad inmediata:** cada invocación retorna contadores claros (`usersProcessed`, `alertsSent`, `expiredCleaned`, `errors`) inspeccionables directamente en los logs de Vercel.

### Negativas y compromisos

- **Procesamiento secuencial en un único endpoint:** adecuado para decenas o cientos de usuarios, pero limitado por el tiempo máximo de ejecución (_timeout_) de una función serverless en Vercel si la base de usuarios crece drásticamente.
- **Ventana de carrera teórica ante ejecuciones simultáneas:** el flujo actual ejecuta `existsById` → enviar push → `save`. Si dos instancias corrieran en paralelo en el mismo milisegundo sobre el mismo usuario, podría ocurrir un doble envío; a escala actual el Cron se dispara una vez al día con riesgo despreciable, pero deberá endurecerse al paralelizar.
- **Frecuencia diaria fija en Vercel Hobby:** los planes gratuitos de Vercel limitan la granularidad de los Cron Jobs (un disparo diario a las 08:00 AM Colombia), suficiente para servicios mensuales pero insuficiente si se requirieran recordatorios por hora exacta personalizable.

## Notas de Escalabilidad

La implementación actual es intencionalmente simple para operar a `$0` con bajo volumen, pero fue diseñada siguiendo Clean Architecture ([ADR-0001](./0001-clean-architecture-y-organizacion-por-features.md)) para evolucionar sin reescribir las reglas de dominio ni el esquema de idempotencia cuando **aldia** escale a decenas de miles o millones de usuarios:

1. **Desacoplamiento por patrón _Fan-out_ + Colas Distribuidas:**
   - El endpoint Cron (`/api/cron/service-reminders`) dejará de consultar servicios y enviar Web Push directamente. Pasará a actuar como un **planificador ligero (_dispatcher_)** que pagina usuarios activos con suscripciones push (o filtra por `billingDay` indexado en Firestore para leer solo los servicios candidatos del día) y publica mensajes por lotes de `userId` en una cola distribuida (**AWS SQS**, **Google Cloud Tasks** o **Upstash QStash**).
2. **Workers stateless y concurrencia horizontal:**
   - Un grupo de **workers concurrentes** (Cloud Run, AWS Lambda o endpoints worker dedicados con verificación de firma de cola) consumirá cada lote en paralelo, reutilizando exactamente la misma regla pura `evaluateServiceReminder` y el mismo adaptador `NodeWebPushAdapter`, con _rate limiting_ hacia los Push Services, reintentos con _exponential backoff_ y _Dead-Letter Queue (DLQ)_ para fallos persistentes.
3. **Reserva atómica de idempotencia ante alta concurrencia:**
   - Al pasar a workers paralelos, el repositorio `FirestoreNotificationLogRepository` evolucionará de `existsById` + `save` a una **creación atómica (`docRef.create(...)` en estado `IN_PROGRESS`)** antes del envío: Firestore rechaza con `ALREADY_EXISTS` cualquier worker competidor, eliminando la ventana de carrera. Si el envío falla por completo, el registro se transiciona a `FAILED` (o se libera para reintento).
4. **Extensión a préstamos y múltiples zonas horarias:**
   - El formato de `notification_logs` (`targetType` + `period` + `triggerType`) ya está preparado para extender el motor a recordatorios de préstamos (`LOAN_INSTALLMENT`, `LOAN_OPEN_INTEREST`) y para particionar los disparos horarios por zona horaria del usuario (`timezoneBucket`) en lugar de un único horario `America/Bogota`.
