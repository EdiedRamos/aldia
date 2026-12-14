# ADR-005: Automatización de recordatorios con WhatsApp Cloud API

- **Estado:** `Proposed` _(listo para activar al adquirir una línea SIM/eSIM dedicada)_
- **Fecha:** 2026-12-03

## Contexto

Actualmente **aldia** opera recordatorios de cobro a `$0` de costo operativo mediante enlaces manuales UTF-8 (`https://api.whatsapp.com/send?phone=...&text=...`) y plantillas personalizables por usuario (`features/loans/domain/loan-whatsapp-template.ts`, persistidas en `users/{uid}/settings/whatsappTemplates`). Este flujo funciona sin fricción inicial, pero depende de que el usuario abra manualmente la aplicación y dispare cada recordatorio uno por uno.

Al escalar el volumen de préstamos y servicios con vencimientos recurrentes, se requiere una vía automatizada, confiable y auditable que envíe recordatorios proactivos sin comprometer la línea personal de WhatsApp del propietario ni exponerse a bloqueos por uso de clientes no oficiales.

## Decisión

Diseñar e implementar (al activar el prerrequisito de línea dedicada) un módulo aislado **`features/notifications/`** alineado con Clean Architecture ([ADR-001](./001-clean-architecture-feature-sliced.md)), integrado con **Meta WhatsApp Cloud API** bajo las siguientes reglas arquitectónicas:

### 1. Línea SIM/eSIM dedicada exclusiva para Meta Cloud API

- El número conectado a WhatsApp Business Platform / Cloud API pertenecerá a una **SIM/eSIM dedicada exclusivamente al bot de notificaciones**, separada completamente del número personal de WhatsApp del usuario.
- Esto evita perder el acceso a la app estándar de WhatsApp en el teléfono personal (requisito técnico al migrar un número a Cloud API) y aísla la reputación de envíos automatizados de las conversaciones personales.

### 2. Envío exclusivo de plantillas aprobadas categoría `UTILITY`

- Todos los recordatorios proactivos iniciados por el sistema (fuera de la ventana de atención de 24 horas) utilizarán únicamente **Message Templates aprobadas por Meta en categoría `UTILITY`** (por ejemplo, recordatorio de vencimiento de cuota/interés directo o vía intermediario, y recordatorio de vencimiento de servicio).
- Se prohíbe enviar texto libre fuera de ventana o contenido promocional (`MARKETING`), reduciendo costos por conversación y protegiendo la calificación de calidad del número.
- El flujo manual actual (`api.whatsapp.com/send`) permanecerá disponible como canal complementario y respaldo a `$0`.

### 3. Disparo diario con Vercel Cron protegido por `CRON_SECRET`

- Un trabajo programado en Vercel Cron (`vercel.json`) invocará diariamente un Route Handler dedicado (por ejemplo, `GET /api/cron/reminders`) en zona horaria configurada.
- El endpoint exigirá la cabecera `Authorization: Bearer <CRON_SECRET>` validada contra `process.env.CRON_SECRET` con comparación en tiempo constante (`crypto.timingSafeEqual`), rechazando con `401` cualquier petición sin credencial válida.
- El caso de uso consultará los usuarios con automatización activa (`users/{uid}.whatsappConfig.status === 'CONNECTED'`) y evaluará vencimientos según su ventana configurada (`preferences.reminderDaysBefore`), respetando la regla de canal efectivo de contactos (teléfono directo o intermediario/codeudor).

### 4. Recepción de estados mediante Webhook firmado (`X-Hub-Signature-256`)

- Un endpoint de webhook (por ejemplo, `app/api/webhooks/whatsapp/route.ts`) implementará:
  - `GET`: verificación inicial de suscripción de Meta validando `hub.mode === 'subscribe'` y `hub.verify_token` contra `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
  - `POST`: recepción de actualizaciones de estado (`sent`, `delivered`, `read`, `failed`) y errores de entrega.
- **Validación obligatoria de firma:** toda petición `POST` leerá el cuerpo crudo (`request.text()` / bytes sin modificar) y verificará la cabecera `X-Hub-Signature-256` (`sha256=<hex>`) calculando HMAC-SHA256 con `WHATSAPP_APP_SECRET` y comparación en tiempo constante antes de parsear el JSON o tocar Firestore.

### 5. Idempotencia determinística en `notification_logs`

- Para garantizar entrega **exactamente-una-vez** frente a reintentos del Cron, ejecuciones concurrentes o caídas parciales, cada intento de notificación se registra en la colección `notification_logs` de Firestore con identificador determinístico compuesto:

  ```text
  ${userId}_${targetType}_${targetId}_${referencePeriod}
  ```

  Donde:
  - `userId`: UID del propietario.
  - `targetType`: tipo de obligación (`LOAN_INSTALLMENT`, `LOAN_OPEN_INTEREST`, `SERVICE_DUE`).
  - `targetId`: identificador del préstamo o servicio.
  - `referencePeriod`: periodo o fecha objetivo del recordatorio (por ejemplo, `2026-12` para servicios o `2026-12-15` para cuotas/intereses).

- El repositorio ejecutará una creación atómica (`create` / transacción que falle si el documento ya existe) antes de invocar la Meta Graph API. Si la llave ya existe en estado enviado o en curso, el caso de uso omite el envío duplicado.
- El documento almacenará `wamid` (ID de mensaje devuelto por Meta), estado actual (`QUEUED`, `SENT`, `DELIVERED`, `READ`, `FAILED`), nombre de plantilla, destinatario, timestamps de transición y detalle de error si falla.
- `firestore.rules` mantendrá `notification_logs` como colección solo-servidor (o lectura restringida al dueño `userId`, sin escritura desde cliente).

## Consecuencias

### Positivas

- **Cero riesgo de baneo por clientes no oficiales:** uso 100% respaldado por la API oficial de Meta con plantillas `UTILITY`.
- **Protección contra envíos duplicados:** la llave determinística `${userId}_${targetType}_${targetId}_${referencePeriod}` impide molestar a un contacto dos veces por el mismo vencimiento ante reintentos del scheduler.
- **Observabilidad completa de entregas:** los estados `sent`, `delivered`, `read` y `failed` permiten auditar desde la UI si un recordatorio llegó o falló (por ejemplo, número sin WhatsApp) y recurrir al canal manual.
- **Activación incremental sin impacto actual:** mientras el estado sea `Proposed`, el proyecto mantiene `$0` de costo operativo y toda la arquitectura base ya está lista para incorporar el slice `features/notifications/`.

### Negativas y compromisos

- **Costo operativo variable al activar:** aunque Meta ofrece cupos gratuitos limitados según política vigente, el envío de plantillas `UTILITY` y el mantenimiento de una línea SIM/eSIM dedicada introducen un costo recurrente bajo pero distinto de `$0`.
- **Dependencia de aprobación de Meta:** cada cambio en la redacción o variables de una plantilla automatizada requiere revisión y aprobación previa en Meta Business Manager.
- **Superficie de configuración adicional:** al activar se deberán gestionar secretos adicionales (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `CRON_SECRET`) y actualizar `firestore.rules` e índices para `notification_logs`.

## Alternativas Descartadas

- **Librerías no oficiales basadas en WhatsApp Web (`whatsapp-web.js`, `Baileys`):** descartadas porque violan los términos de servicio de WhatsApp, conllevan alto riesgo de suspensión permanente del número y requieren un proceso Node.js con sesión persistente incompatible con funciones serverless de Vercel.
- **Reutilizar el número personal de WhatsApp en Cloud API:** descartada porque registrar el número en Cloud API desactiva el uso convencional en la aplicación móvil personal.
- **Enviar recordatorios sin tabla de idempotencia (solo verificando bandera en el préstamo/servicio):** descartada porque no soporta múltiples ciclos/periodos con historial auditable ni trazabilidad por `wamid` para conciliar eventos del webhook.
- **Usar proveedores intermediarios pagos (Twilio, MessageBird) sobre Meta:** descartados en esta fase porque añaden margen adicional sobre las tarifas base de Meta Cloud API cuando el volumen personal puede integrarse directamente contra la Graph API oficial.
