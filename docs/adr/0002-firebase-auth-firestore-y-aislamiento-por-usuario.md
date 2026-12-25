# ADR-0002: Firebase Auth, Cloud Firestore, aislamiento por usuario y precisión financiera

- **Estado:** `Aceptado`
- **Fecha:** 2026-12-14
- **Última actualización:** 2026-12-25

## Contexto y Problema

**aldia** almacena información financiera sensible (préstamos, abonos, servicios recurrentes, contactos, comprobantes bancarios y suscripciones push) y opera como una aplicación personal/privada con objetivo de `$0` de costo operativo inicial. Esto impone cuatro requisitos críticos:

1. **Autenticación segura y resiliente sin registro abierto:** ofrecer acceso sin fricción mediante Google Sign-In —incluyendo resistencia frente a extensiones o navegadores que bloquean popups (como AdBlock Plus o WebViews restrictivos)— bloqueando cuentas no autorizadas desde el servidor y manteniendo aislado el flujo de Modo Demo anónimo.
2. **Aislamiento estricto por usuario (`userId`):** garantizar en múltiples capas (aplicación, reglas de base de datos y reglas de almacenamiento) que ningún usuario pueda leer, sobrescribir ni borrar documentos o archivos pertenecientes a otro `uid`.
3. **Compatibilidad serverless en Vercel:** verificar tokens con `firebase-admin` en Next.js `16.4.6` sin errores de empaquetado ESM/CJS (`ERR_REQUIRE_ESM` provocado por la dependencia transitiva `jwks-rsa` sobre `jose@6`).
4. **Determinismo temporal y precisión financiera:** los servidores serverless de Vercel operan en UTC, mientras los usuarios operan en Colombia (`America/Bogota`, UTC-5); además, JavaScript usa punto flotante binario IEEE-754 que introduce errores de redondeo en montos monetarios y saldos acumulados.

## Decisión Tomada

Adoptar **Firebase Authentication + Cloud Firestore + Firebase Storage** como BaaS principal, protegido por verificación de tokens en servidor con `firebase-admin`, sesiones `HttpOnly` firmadas con `jose@6`, reglas de seguridad fail-closed y utilidades puras de dominio para zona horaria `America/Bogota` y precisión monetaria.

### 1. Autenticación Google (popup con fallback automático a redirect) + lista blanca y sesión `HttpOnly`

1. **Login cliente (`features/auth/ui/login-form.tsx`, `features/landing/ui/landing-hero.tsx`, `features/auth/ui/use-auth-actions.ts` y `features/auth/infrastructure/firebase-google-auth.service.ts`):**
   - `signInWithGoogle()` mantiene `signInWithPopup(auth, googleProvider)` como método principal para conservar una experiencia fluida sin recargar la pestaña cuando no existen bloqueos.
   - Si el navegador, una extensión como AdBlock Plus o un entorno restringido rechaza el popup con `auth/popup-blocked`, `auth/cancelled-popup-request` o `auth/operation-not-supported-in-this-environment`, marca una bandera de redirección pendiente en `sessionStorage` y dispara automáticamente `signInWithRedirect(auth, googleProvider)`, retornando `null` mientras la pestaña navega hacia Google (evitando mostrar el error de ventana emergente bloqueada). Los demás errores (por ejemplo, `auth/popup-closed-by-user`) preservan su manejo actual.
   - Al montar las vistas de acceso, `useAuthActions` invoca `getGoogleRedirectResult()` (wrapper deduplicado de `getRedirectResult(auth)` resistente a montajes dobles de React StrictMode) dentro de un `useEffect` de montaje único: si retorna `result.user`, ejecuta exactamente el mismo intercambio de `idToken` contra `POST /api/auth/session` y redirige a `/dashboard`, capturando y mostrando de forma limpia cualquier error devuelto por `getRedirectResult`.
   - El estado de redirección pendiente se observa mediante `useSyncExternalStore` (`subscribeGoogleRedirectPending` / `hasGoogleRedirectPending`) para mantener el indicador de carga y los botones deshabilitados desde el primer render tras el retorno de Google —evitando parpadeos, dobles clics, errores de hidratación y `setState` síncrono en `useEffect`— sin interferir con el flujo de **Modo Demo** (`StartDemoSessionUseCase` / `signInAnonymously`).
2. **Validación en servidor (`POST /api/auth/session` → `createUserSessionUseCase`):**
   - Verifica criptográficamente el `idToken` usando `firebase-admin/auth` (`features/auth/infrastructure/firebase-token-verifier.ts`, apoyado en `lib/firebase-admin.ts`).
   - Normaliza el correo a minúsculas y consulta `allowedEmails/{email}` en Firestore (`firestore-auth.repository.ts`), exigiendo existencia del documento y `active === true`.
   - Si el correo no está en la lista blanca, registra un evento `DENIED` en `loginLogs` y responde `403`.
   - Si está autorizado, sincroniza el perfil en `users/{uid}` (`upsertUserProfile`), audita el evento `SUCCESS` en `loginLogs` y emite un JWT propio.
3. **Cookie de sesión y protección de endpoints:**
   - `lib/session.ts` firma y verifica un JWT HS256 con `jose` (`^6.2.13`) y `SESSION_SECRET` por 7 días (`SESSION_DURATION_SECONDS = 604800`).
   - `features/auth/infrastructure/cookie-session.manager.ts` guarda la cookie `aldia_session` con `httpOnly: true`, `secure: process.env.NODE_ENV === 'production'`, `sameSite: 'lax'` y `path: '/'`.
   - `proxy.ts` (`lib/proxy/guard.ts` y `lib/proxy/routes.ts`) aplica un guard _fail-closed_ en todas las rutas privadas, redirigiendo a `/login` y depurando cookies inválidas.
   - Todas las Server Actions y los Route Handlers protegidos (`/api/push/subscribe`, `/api/push/test`) revalidan la sesión en servidor mediante `getCurrentUser()` (`lib/auth.ts`).
   - El cierre de sesión se centraliza en `logoutAction` (`features/auth/presentation/actions/auth.actions.ts`).
4. **Resolución de bundling y cabeceras HTTP en Vercel:**
   - `pnpm-workspace.yaml` fija el override `'jwks-rsa>jose': '4.15.9'` para que `jwks-rsa` resuelva una entrada CommonJS mientras `aldia` mantiene `jose@6.2.13`.
   - `next.config.ts` declara `serverExternalPackages: ['firebase-admin', 'jwks-rsa', 'web-push']` y cabeceras HTTP defensivas (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` para compatibilidad con popups OAuth de Firebase Auth, `Referrer-Policy`, `Permissions-Policy`).

### 2. Aislamiento estricto por `userId` en Firestore y Storage

- **Reglas de Cloud Firestore (`firestore.rules`):**
  - Las colecciones de negocio `services`, `servicePayments`, `contacts` y `loans` exigen `request.auth != null` y `resource.data.userId == request.auth.uid` en lectura/actualización, y `request.resource.data.userId == request.auth.uid` en creación/actualización (impidiendo transferir propiedad de un documento).
  - `servicePayments` y `loans` prohíben el borrado físico (`allow delete: if false`) para preservar la integridad del libro mayor financiero.
  - `users/{userId}` y `users/{userId}/settings/{settingId}` (plantillas de WhatsApp) restringen el acceso exclusivamente al propietario (`isOwner(userId)`), bloqueando escalación de `role` y borrado.
  - `allowedEmails/{email}` solo permite `get` del correo propio autenticado y bloquea `list` y `write`.
  - Las colecciones operativas y de seguridad **`loginLogs`**, **`push_subscriptions`** y **`notification_logs`** tienen `allow read, write: if false` para clientes; solo el servidor con `firebase-admin` puede operar sobre ellas.
  - Una regla final `match /{document=**} { allow read, write: if false; }` asegura postura _deny-by-default_.
- **Defensa en profundidad en repositorios:** cada repositorio en `infrastructure/` (`FirestoreLoanRepository`, `FirestoreServiceRepository`, `FirestoreContactRepository`, `FirestorePushSubscriptionRepository`) filtra siempre por `userId` y verifica propiedad antes de devolver o mutar documentos. Los índices compuestos están versionados en `firestore.indexes.json`.
- **Almacenamiento privado (`storage.rules`):** los archivos viven particionados por `/{coleccion}/{userId}/...` (`receipts/`, `loans/` hasta 5 MB e inmutables con `allow update, delete: if false`; `contacts/` hasta 2 MB). Toda vista previa/descarga usa URLs firmadas temporales emitidas en servidor (15 min para comprobantes, 60 min para avatares) y validadas con `parseSafeDownloadUrl` (`lib/utils/safe-download.ts`).

### 3. Consistencia en zona horaria `America/Bogota` y precisión financiera

- **Zona horaria de negocio única (`America/Bogota`):**
  - `core/domain/period.ts` define `BUSINESS_TIMEZONE = 'America/Bogota'` y `getBogotaDateParts(date)` usando `Intl.DateTimeFormat(..., { timeZone: 'America/Bogota' }).formatToParts(date)` para extraer de forma determinística `year`, `month`, `day`, `isoDate` (`YYYY-MM-DD`) y `period` (`YYYY-MM`).
  - Todas las evaluaciones de vencimiento y periodos —`evaluateServiceStatus` (`features/services/domain/service.entity.ts`), `formatReferenceDateToIsoDate` (`features/loans/domain/loan-schedule.calculator.ts`), `getBogotaCalendarDate` (`features/notifications/domain/service-reminder.policy.ts`) y `formatStatementCutoffDateTime` (`features/loans/domain/loan-statement.ts`)— operan estrictamente en `America/Bogota`, evitando que a las 19:00–23:59 hora Colombia el backend en UTC adelante el día o dispare moras/alertas prematuras.
- **Precisión monetaria y libro mayor auditable:**
  - `roundCurrency(value)` en `features/loans/domain/loan.entity.ts` redondea a 2 decimales aplicando una corrección épsilon escalada por magnitud (`Number.EPSILON * Math.max(1, Math.abs(value)) * 4`) para neutralizar derivas de punto medio en binario IEEE-754 (por ejemplo, `35.855`) y normalizar `-0` a `0`.
  - Se utiliza de forma sistemática en los cinco modelos de interés (`calculateLoanSchedule`), imputación de pagos (`applyPaymentToLoan` con prioridad `lateFee -> interest -> principal` y `BALANCE_EPSILON = 0.001`), recálculo tras anulación (`voidPaymentOnLoan`) y agregaciones del dashboard (`calendar-aggregator.ts`).
  - Los pagos erróneos nunca se eliminan físicamente: tanto abonos de préstamos como pagos de servicios se revierten mediante anulación auditada (`status: 'VOIDED'`, `voidedAt`, `voidReason` obligatorio y comprobante preservado intacto).

## Alternativas Descartadas

- **Usar únicamente `signInWithPopup` o únicamente `signInWithRedirect` para Google Sign-In:** depender solo de `signInWithPopup` impide el acceso cuando bloqueadores de anuncios (AdBlock Plus) o navegadores bloquean ventanas emergentes; forzar `signInWithRedirect` en todos los casos empeora la UX en escritorio con una navegación completa y es más sensible a bloqueos de cookies de terceros (Safari ITP/Firefox ETP). El esquema híbrido popup-primero con fallback automático a redirect combina fluidez y resiliencia.
- **PostgreSQL gestionado (Supabase/Neon) + ORM (Prisma/Drizzle):** descartado en esta fase porque implicaba gestionar migraciones de esquema, pool de conexiones en serverless, proveedor de autenticación separado y bucket S3/R2 externo frente a la integración unificada y nivel gratuito de Firebase (Auth + Firestore + Storage).
- **Usar Firebase Session Cookies (`createSessionCookie`) en lugar de JWT HS256 con `jose`:** descartado porque exige validar sesiones contra Firebase Admin en cada navegación o mantener verificación remota costosa en el guard de rutas `proxy.ts`.
- **Degradar `jose` a `4.x` directamente en `package.json`:** descartado para no congelar la dependencia directa de sesiones en una rama mayor obsoleta solo por una incompatibilidad transitiva de `jwks-rsa`.
- **Operar en UTC nativo o depender de la zona horaria del navegador del cliente:** descartado porque genera inconsistencias entre lo que muestra el cliente en Colombia, el dashboard SSR y el Cron diario ejecutado en Vercel.
- **Librerías de aritmética arbitraria (`decimal.js` / `big.js`) en todo el grafo:** descartadas por el momento para mantener un bundle mínimo; los montos en pesos colombianos (`COP`) con 2 decimales quedan suficientemente protegidos con `roundCurrency` + validación de invariantes y tests exhaustivos.

## Consecuencias Positivas/Negativas

### Positivas

- **Acceso resiliente sin degradar la experiencia:** Google Sign-In mantiene la fluidez del popup cuando el navegador lo permite y cae automáticamente a redirect ante bloqueadores (`auth/popup-blocked`, `auth/cancelled-popup-request`), sin parpadeos en el retorno ni impacto sobre el Modo Demo.
- **Defensa en profundidad real:** incluso ante un error en la capa de aplicación, `firestore.rules` y `storage.rules` bloquean accesos cruzados entre usuarios y protegen colecciones sensibles (`loginLogs`, `push_subscriptions`, `notification_logs`).
- **Autenticación rápida por petición:** `proxy.ts` y `getCurrentUser()` verifican el JWT HS256 localmente sin round-trips de red hacia Firebase Auth en cada request.
- **Cero desfases de fecha ni errores silenciosos de centavos:** los vencimientos, estados de cuenta y notificaciones coinciden exactamente con el calendario colombiano y los saldos se reconcilian de forma determinística.
- **Trazabilidad financiera inmutable:** los comprobantes nunca se sobrescriben (`RECEIPT_ALREADY_EXISTS`) y toda corrección deja rastro `VOIDED`.

### Negativas y compromisos

- **Dependencia de almacenamiento/cookies de terceros en el fallback por redirect:** en navegadores con prevención estricta de rastreo (Safari ITP o Firefox ETP), `getRedirectResult` puede devolver `null` si el `authDomain` de Firebase es cross-site; se mitiga verificando `auth.currentUser` no anónimo como respaldo y mostrando un mensaje accionable cuando no se puede completar la redirección.
- **Sesiones stateless de 7 días:** desactivar un correo en `allowedEmails` bloquea nuevos inicios de sesión de inmediato, pero una cookie ya emitida sigue siendo válida hasta expirar o rotar `SESSION_SECRET`.
- **Limitaciones de consulta de Firestore:** las consultas analíticas complejas (agregaciones multi-colección o filtros dinámicos arbitrarios) requieren índices compuestos explícitos en `firestore.indexes.json` y agregación en memoria en el servidor.
- **Zona horaria fija en `America/Bogota`:** soporta con precisión el público objetivo actual (Colombia), pero requerirá parametrización por usuario si **aldia** se abre a múltiples países.
- **Mantenimiento del override de `pnpm-workspace.yaml`:** debe revisarse al actualizar `firebase-admin` o `jwks-rsa`.

## Notas de Escalabilidad

- **Auth same-origin para `signInWithRedirect`:** si aumenta el porcentaje de usuarios que activan el fallback por redirect en navegadores con ITP estricto, puede configurarse un `authDomain` en el mismo origen (o proxy inverso `/__/auth/*` hacia Firebase Auth) para hacer el retorno 100% first-party sin depender de cookies de terceros.
- **Volumen de documentos por usuario:** actualmente `findByUserId` y `findPaymentsByUserId` recuperan el historial completo del usuario en memoria para construir el tablero y evaluar vencimientos. Al superar miles de pagos por usuario, conviene introducir paginación con cursores en el historial y mantener resúmenes precalculados/materializados (por ejemplo, último periodo cubierto en cada `service` o agregados mensuales) sin romper las interfaces de `domain/`.
- **Multi-región y zonas horarias:** al internacionalizar la plataforma, `BUSINESS_TIMEZONE` puede pasar de constante global a preferencia persistida en `users/{uid}` inyectada en `getBogotaDateParts` (renombrada a `getUserDateParts(date, timeZone)`).
- **Portabilidad del almacenamiento de datos:** gracias al patrón de repositorios de [ADR-0001](./0001-clean-architecture-y-organizacion-por-features.md), migrar colecciones de alto volumen transaccional a PostgreSQL con enteros en centavos (`bigint`) solo requiere reemplazar los adaptadores en `infrastructure/`.
