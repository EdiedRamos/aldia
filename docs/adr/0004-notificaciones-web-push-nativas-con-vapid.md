# ADR-0004: Notificaciones Web Push nativas con protocolo VAPID y Service Worker propio

- **Estado:** `Aceptado`
- **Fecha:** 2026-12-14

## Contexto y Problema

El usuario de **aldia** necesita recibir alertas proactivas en su teléfono y escritorio cuando un servicio mensual está próximo a vencer o acaba de vencerse, sin tener que abrir manualmente la aplicación cada día y manteniendo el principio de **`$0` de costo operativo**.

Originalmente se consideró automatizar recordatorios mediante **WhatsApp Cloud API**, pero dicha alternativa quedó pausada por un prerrequisito operativo y financiero: exige adquirir y mantener una línea SIM/eSIM dedicada (para no desactivar el WhatsApp personal), aprobar plantillas `UTILITY` en Meta Business Manager y asumir costos variables por conversación. Por otro lado, adoptar **Firebase Cloud Messaging (FCM)** para notificaciones web introduce SDKs adicionales en el cliente, configuración propietaria del proyecto y acoplamiento innecesario al proveedor cuando los navegadores modernos —incluyendo Safari en iOS 16.4+ para PWAs instaladas en pantalla de inicio— soportan de forma nativa el estándar abierto Web Push.

Además, un sistema de notificaciones push en producción debe soportar múltiples dispositivos por usuario (teléfono, portátil, tableta), proteger los endpoints registrados frente a ataques SSRF/IDOR y purgar automáticamente suscripciones obsoletas o revocadas por el usuario.

## Decisión Tomada

Implementar notificaciones push nativas basadas en los estándares abiertos **Web Push (RFC 8030, cifrado de carga útil RFC 8291 y autenticación VAPID RFC 8292)** utilizando la librería `web-push@^4.0.0` en el servidor, un **Service Worker propio (`public/sw.js`)** y persistencia multi-dispositivo en la colección `push_subscriptions` de Firestore dentro del slice `features/notifications/`.

### 1. Identidad VAPID y adaptador Web Push en servidor

- **Llaves VAPID:** el par de llaves asimétricas se genera con `pnpm vapid:generate` y se inyecta mediante variables de entorno (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT`).
- **Adaptador aislado (`features/notifications/infrastructure/node-web-push.adapter.ts`):**
  - Implementa el puerto `WebPushGateway` (`features/notifications/domain/push-subscription.ports.ts`) usando `web-push` (declarado en `serverExternalPackages` en `next.config.ts`).
  - Valida la presencia de las credenciales VAPID; si faltan, lanza `NotificationDomainError('PUSH_NOT_CONFIGURED', ...)` para responder `503` en los endpoints sin exponer secretos.
  - Cifra cada payload JSON (`{ title, body, url, tag }`) con las llaves `p256dh` y `auth` de cada dispositivo y detecta respuestas HTTP `404` y `410 Gone` devolviendo `{ ok: false, expired: true }`.

### 2. Service Worker propio y endurecido (`public/sw.js`)

- **Sin dependencias externas:** `public/sw.js` es un script minimalista que ejecuta `self.skipWaiting()` en `install` y `self.clients.claim()` en `activate`.
- **Recepción y navegación segura:**
  - En el evento `push`, parsea el payload JSON (con fallback a texto plano) y muestra la notificación con ícono `/icons/icon-192x192.png` y `tag` para evitar apilamiento redundante por servicio.
  - En `notificationclick`, valida la ruta destino con `resolveSafeUrl` (exigiendo estrictamente `resolved.origin === self.location.origin` con fallback `/servicios` para prevenir _open redirects_), enfoca y navega una pestaña existente de **aldia** o abre una nueva ventana.
- **Cabeceras de seguridad en `next.config.ts`:** `/sw.js` se sirve con `Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-cache, no-store, must-revalidate` y `Content-Security-Policy: default-src 'self'; script-src 'self'`, y se excluye del guard de sesión en `proxy.ts`.

### 3. Suscripción cliente, compatibilidad iOS y endpoints protegidos

- **Componente UI (`features/notifications/ui/push-notification-toggle.tsx`):**
  - Montado en el tablero de servicios (`features/services/presentation/components/services-board-view.tsx`).
  - Detecta iOS/iPadOS fuera de modo `standalone` (`needsIOSStandalone`) y muestra instrucciones explícitas (_Compartir → Agregar a inicio_) porque Apple solo expone `PushManager` en PWAs instaladas.
  - Convierte `NEXT_PUBLIC_VAPID_PUBLIC_KEY` mediante `urlBase64ToUint8Array`, registra `/sw.js` con `updateViaCache: 'none'`, solicita permiso y crea la suscripción `PushManager` con `userVisibleOnly: true`.
  - Ofrece botones para **Activar alertas**, **Probar alerta** y **Desactivar**.
- **Endpoints HTTP autenticados (`getCurrentUser()`):**
  - `POST /api/push/subscribe` y `DELETE /api/push/subscribe` (`app/api/push/subscribe/route.ts`): invocan `subscribePushUseCase` y `unsubscribePushUseCase` vía `notificationsContainer`.
  - `POST /api/push/test` (`app/api/push/test/route.ts`): invoca `sendTestPushUseCase` para verificar la entrega en el dispositivo actual (o todos los dispositivos del usuario).

### 4. Almacenamiento multi-dispositivo en `push_subscriptions` y limpieza automática (`410 Gone`)

- **Esquema y prevención anti-SSRF (`features/notifications/domain/push-subscription.schemas.ts`):**
  - `isSafePublicHttpsEndpoint` valida que `endpoint` utilice `https:`, sin credenciales embebidas (`username`/`password`), y rechaza `localhost`, `.localhost`, `.local`, `.internal`, direcciones IPv4 literales e IPv6 entre corchetes para impedir que un atacante use el servidor como proxy SSRF hacia la red interna.
- **Prevención anti-IDOR y multi-dispositivo (`features/notifications/application/hash-endpoint.ts`):**
  - Cada suscripción se persiste en `push_subscriptions` (`FirestorePushSubscriptionRepository`) con identificador determinístico `SHA-256("${userId}:${endpoint}")`.
  - Un mismo usuario puede registrar múltiples dispositivos de forma independiente (cada navegador/dispositivo genera su propio `endpoint`), mientras el alcance por `userId` impide sobrescribir o borrar suscripciones de otro usuario incluso si se compartiera un dispositivo.
  - La colección `push_subscriptions` está bloqueada para clientes en `firestore.rules` (`allow read, write: if false`); solo el backend autenticado puede leerla o escribirla.
- **Auto-limpieza de endpoints expirados (`404` / `410 Gone`):**
  - Cuando el servicio push del navegador (Apple APNs Web Push, Mozilla Autopush, Google FCM Web Push) devuelve `404` o `410 Gone`, `NodeWebPushAdapter` retorna `{ ok: false, expired: true }`.
  - Tanto `sendTestPushUseCase` como `sendDueServicePushRemindersUseCase` eliminan inmediatamente el documento en `push_subscriptions` (`deleteById`). En el flujo de prueba, `/api/push/test` responde `410` para que el cliente desuscriba localmente el navegador (`subscription.unsubscribe()`) y pida reactivar alertas.

## Alternativas Descartadas

- **Firebase Cloud Messaging (FCM) Web SDK:** descartado porque exige incluir `firebase/messaging` en el cliente, gestionar tokens propietarios de FCM y acoplar la capa de notificaciones a Google cuando el estándar Web Push + VAPID funciona directamente contra el push service nativo de cada navegador (Apple, Mozilla, Google) sin vendor lock-in y con menor peso de bundle.
- **WhatsApp Cloud API (Meta) como canal primario inmediato:** pausado/descartado para esta fase por requerir una línea SIM/eSIM dedicada, gestión de aprobación de plantillas `UTILITY` y costo recurrente distinto de `$0`. **aldia** conserva los enlaces manuales UTF-8 (`https://api.whatsapp.com/send?phone=...&text=...`) para recordatorios manuales de cobro en préstamos.
- **Servicios gestionados de notificaciones (OneSignal, Pusher Beams):** descartados por introducir un tercero con acceso a metadatos de usuarios y límites de plan gratuito innecesarios frente a la simplicidad de `web-push`.
- **Almacenar solo una suscripción por usuario (campo único en `users/{uid}`):** descartado porque sobrescribiría la suscripción del teléfono al activar alertas en el computador de escritorio.

## Consecuencias Positivas/Negativas

### Positivas

- **Costo operativo `$0` y cero vendor lock-in:** basado en estándares IETF abiertos (RFC 8030/8291/8292) ejecutables en cualquier runtime Node.js.
- **Privacidad de extremo a extremo en tránsito:** el payload viaja cifrado con `p256dh`/`auth` y solo el dispositivo destino puede descifrarlo.
- **Soporte multi-dispositivo y base de datos auto-higienizada:** los dispositivos desinstalados o con permisos revocados se purgan automáticamente al primer error `404`/`410`, evitando acumulación de registros muertos.
- **Alta postura de seguridad:** validación anti-SSRF del endpoint, hash con ámbito de usuario anti-IDOR, colección `push_subscriptions` inaccesible desde cliente y CSP estricta en `/sw.js`.

### Negativas y compromisos

- **Requisito de instalación PWA en iOS:** los usuarios de iPhone/iPad no pueden activar alertas desde una pestaña común de Safari; deben agregar **aldia** a la pantalla de inicio primero.
- **Entrega _best-effort_ dependiente del dispositivo:** si el usuario revoca permisos a nivel de SO, activa modo ahorro extremo o no abre la PWA por meses, el servicio push puede descartar mensajes o expirar la suscripción.
- **Gestión de secretos VAPID:** requiere configurar `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` en los entornos de Vercel y mantener la llave privada segura.

## Notas de Escalabilidad

- **Rotación de llaves VAPID:** al escalar o ante una política periódica de rotación de secretos, conviene almacenar la versión de llave pública asociada a cada suscripción y renovar silenciosamente las suscripciones en `PushNotificationToggle` cuando el usuario regrese a la app.
- **Envío concurrente acotado por usuario:** actualmente los dispositivos de un mismo usuario se iteran secuencialmente (generalmente 1–3 dispositivos). Si un usuario acumula muchos dispositivos o se agregan alertas de préstamos, el envío puede paralelizarse con `Promise.allSettled` con concurrencia controlada.
- **Preferencias granulares y múltiples canales:** la separación por puertos (`WebPushGateway`) permite añadir en el futuro preferencias por tipo de evento (servicios, cuotas de préstamos, intereses mensuales) o activar un adaptador secundario (como WhatsApp Cloud API o correo electrónico) detrás de la misma capa de aplicación.
