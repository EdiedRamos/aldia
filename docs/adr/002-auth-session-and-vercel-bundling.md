# ADR-002: Autenticación Google + whitelist, sesión `HttpOnly` y bundling en Vercel

- **Estado:** `Accepted`
- **Fecha:** 2026-12-03

## Contexto

**aldia** es una herramienta financiera de uso personal/privado. Aunque utiliza Google Sign-In a través de Firebase Authentication para ofrecer un acceso sin contraseñas ni mantenimiento de credenciales propias, **no debe permitir el registro abierto**: únicamente los correos previamente autorizados pueden iniciar sesión y acceder a datos privados.

Además, al desplegar Next.js `16.4.6` con Turbopack y `firebase-admin@^14.5.0` sobre funciones serverless de Vercel, surgió un fallo crítico en tiempo de ejecución (`ERR_REQUIRE_ESM`): la dependencia transitiva `jwks-rsa` (CommonJS) utilizada por `firebase-admin` resolvía `jose@6.x` (paquete estrictamente ESM), rompiendo la verificación de tokens al cargar el módulo vía `require()`.

## Decisión

### 1. Flujo de autenticación y autorización fail-closed

1. **Autenticación en cliente (`components/login-form.tsx`):** el usuario inicia sesión con Google mediante el SDK cliente de Firebase (`lib/firebase.ts`) y obtiene un `idToken` de corta duración.
2. **Intercambio en servidor (`POST /api/auth/session` → `createUserSessionUseCase`):**
   - Valida el payload con Zod y verifica criptográficamente el `idToken` en servidor mediante `firebase-admin/auth` (`features/auth/infrastructure/firebase-token-verifier.ts`).
   - Normaliza el correo a minúsculas (`normalizeEmail`) y consulta la colección `allowedEmails/{email}` en Firestore (`firestore-auth.repository.ts`), exigiendo existencia del documento y `active === true`.
   - Si el correo no está autorizado, registra un intento `DENIED` en `loginLogs` y responde `403`.
   - Si está autorizado, sincroniza el perfil en `users/{uid}` (`upsertUserProfile`, normalizando la foto de perfil), registra un evento `SUCCESS` en `loginLogs` (retención de 90 días, inaccesible desde cliente según `firestore.rules`) y genera un token de sesión propio.
3. **Cookie de sesión `HttpOnly` con `jose@6`:**
   - `lib/session.ts` firma y verifica el JWT de sesión (HS256, expiración de 7 días) con `jose` (`^6.2.13`) usando `SESSION_SECRET`.
   - `features/auth/infrastructure/cookie-session.manager.ts` emite la cookie `aldia_session` con atributos `httpOnly: true`, `secure: process.env.NODE_ENV === 'production'`, `sameSite: 'lax'`, `path: '/'` y `maxAge: 604800`.
4. **Protección de rutas y cierre de sesión:**
   - `proxy.ts` delega en `lib/proxy/guard.ts` y `lib/proxy/routes.ts` una verificación _fail-closed_ para todas las rutas privadas, redirigiendo a `/login` si la cookie falta o es inválida (y eliminando cookies caducadas/corruptas).
   - Toda Server Action vuelve a validar la sesión en servidor con `getCurrentUser()` (`lib/auth.ts`).
   - El cierre de sesión se centraliza en `logoutAction` (`features/auth/presentation/actions/auth.actions.ts`).

### 2. Resolución de `ERR_REQUIRE_ESM` en producción sobre Vercel

Para compatibilizar `firebase-admin` con `jose@6` en Vercel sin renunciar a la última versión mayor de `jose` para las sesiones de la aplicación:

1. **Override dirigido de dependencia transitiva (`pnpm-workspace.yaml`):**
   Se declara `overrides: { 'jwks-rsa>jose': '4.15.9' }` (en `pnpm@10`, el mecanismo oficial equivalente a `pnpm.overrides` de `package.json`). Esto fija `jose@4.15.9` —que expone entrada CommonJS— exclusivamente para `jwks-rsa`, manteniendo `jose@6.2.13` intacto como dependencia directa de **aldia** en `package.json`.
2. **Paquetes externos en servidor (`next.config.ts`):**
   Se declara `serverExternalPackages: ['firebase-admin', 'jwks-rsa']` para que Next.js/Turbopack mantenga ambos módulos como dependencias externas de Node.js en los Server Bundles en lugar de re-empaquetarlos y alterar su resolución CJS/ESM.

## Consecuencias

### Positivas

- **Autorización estricta en servidor:** ningún cliente puede evadir la whitelist ni manipular `allowedEmails` o `loginLogs`; la cookie `HttpOnly` no es accesible vía JavaScript (`document.cookie`), mitigando robo de sesión por XSS.
- **Verificación ligera en cada request:** `proxy.ts` y `getCurrentUser()` validan el JWT HS256 localmente sin realizar llamadas de red a Firebase Auth en cada navegación.
- **Estabilidad en Vercel sin deuda de downgrade global:** `lib/session.ts` continúa usando `jose@6.2.13` con APIs modernas, mientras `firebase-admin` verifica tokens sin errores `ERR_REQUIRE_ESM`.

### Negativas y compromisos

- **Sesión stateless de 7 días:** revocar acceso a un correo en `allowedEmails` bloquea nuevos logins inmediatamente, pero una cookie ya emitida permanece válida hasta su expiración o rotación de `SESSION_SECRET`.
- **Mantenimiento del override:** al actualizar `firebase-admin` o `jwks-rsa` a versiones futuras que soporten nativamente ESM/CJS con `jose@6`, habrá que revisar y retirar el override de `pnpm-workspace.yaml`.

## Alternativas Descartadas

- **Degradar la dependencia directa `jose` a `4.x` en `package.json`:** descartada porque congela todo el manejo de sesiones de la aplicación en una rama mayor anterior solo por una incompatibilidad transitiva de `jwks-rsa`.
- **Usar Firebase Session Cookies (`createSessionCookie`) en lugar de JWT propio con `jose`:** descartada porque requiere llamadas de red/verificación con Firebase Admin en el borde de cada petición y complica el funcionamiento rápido de `proxy.ts`.
- **Autorizar únicamente con reglas de cliente o en `onAuthStateChanged`:** descartada por insegura; el control de acceso debe ejecutarse en el servidor antes de emitir sesión y antes de ejecutar cualquier Server Action.
