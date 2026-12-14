# ADR-0001: Clean Architecture y organización vertical por features

- **Estado:** `Aceptado`
- **Fecha:** 2026-12-14

## Contexto y Problema

**aldia** es una aplicación web y PWA de gestión financiera personal construida con Next.js `16.4.6` (App Router, Turbopack, React `19.3.0`, `cacheComponents: true` y `partialPrefetching: true`) sobre Firebase (Authentication, Cloud Firestore y Storage) y desplegada en Vercel. El sistema reúne varios subdominios con reglas de negocio estrictas y ciclos de vida distintos:

- Autenticación con lista blanca y auditoría de accesos (`auth`).
- Gestión de contactos y codeudores/intermediarios con invariantes de canal de comunicación (`contacts`).
- Control de préstamos con cinco modelos de interés, cronogramas, abonos, refinanciación, anulación auditada y estados de cuenta visuales (`loans`).
- Servicios recurrentes mensuales con códigos de referencia dinámicos, cobertura multi-periodo, comprobantes inmutables y anulación LIFO (`services`).
- Tablero financiero consolidado de solo lectura con KPIs, calendario mensual y radar de vencimientos (`dashboard`).
- Notificaciones Web Push nativas con llaves VAPID y motor diario de recordatorios por Cron (`notifications`).

En aplicaciones Next.js tradicionales suele agruparse el código de forma horizontal por tipo técnico (`actions/`, `components/`, `services/`, `utils/`), mezclando consultas directas a Firestore, validaciones de formularios, cálculos financieros y renderizado React dentro de `app/`. Este patrón acopla las reglas críticas de negocio a SDKs concretos, encarece las pruebas unitarias (obligando a levantar emuladores o mockear el runtime de Next.js) y vuelve frágil la evolución cuando se añaden nuevos canales de infraestructura como Web Push o jobs serverless.

## Decisión Tomada

Adoptar **Clean Architecture** estricta combinada con una **organización vertical por dominios (_feature-sliced_)** dentro de `features/`, complementada por capas transversales bien delimitadas (`core/`, `shared/`, `lib/`, `components/` y `app/`).

### 1. Organización vertical por dominios (`features/`)

Cada dominio de negocio encapsula su lógica completa en un slice vertical:

- `features/auth/`: verificación de tokens, autorización por lista blanca (`allowedEmails`), sincronización de perfil, auditoría (`loginLogs`) y gestión de sesión `HttpOnly`.
- `features/contacts/`: agenda, normalización telefónica E.164 (`+57`), invariantes de codeudor/intermediario y fotos privadas.
- `features/loans/`: cinco modelos de interés (`OPEN_ENDED`, `NO_INTEREST`, `SINGLE_PAYMENT`, `INTEREST_ONLY_BALLOON`, `DECLINING_BALANCE`), calculadoras de cronogramas, abonos, refinanciación, anulación auditada, comprobantes inmutables, plantillas manuales de WhatsApp y estado de cuenta visual (`loan-statement.ts`).
- `features/services/`: servicios recurrentes, evaluación de estados por periodo `YYYY-MM`, cobertura multi-mes, comprobantes inmutables y anulación auditada del último pago activo.
- `features/dashboard/`: slice de solo lectura que orquesta repositorios de `services`, `loans` y `contacts` para KPIs (`DashboardSummary`), calendario unificado (`calendar-aggregator.ts`) y radar a 7 días.
- `features/notifications/`: suscripciones Web Push multi-dispositivo (`push_subscriptions`), logs de idempotencia (`notification_logs`), política de evaluación de recordatorios de servicios (`service-reminder.policy.ts`), adaptador `web-push` y componente de control cliente.

### 2. Separación estricta en 4 capas y regla de dependencia

Dentro de cada feature las dependencias apuntan de forma estrictamente unidireccional hacia el núcleo de dominio:

1. **`domain/` (núcleo puro):**
   - 100% TypeScript puro: entidades (`*.entity.ts`), políticas (`*.policy.ts`), calculadoras (`loan-schedule.calculator.ts`, `calendar-aggregator.ts`, `loan-statement.ts`), puertos/interfaces de repositorios y gateways (`*.repository.ts`, `*.ports.ts`), errores de dominio tipados y esquemas Zod (`*.schemas.ts`).
   - **Restricción inviolable:** está prohibido importar React, Next.js o cualquier SDK de Firebase/infraestructura.
2. **`application/` (casos de uso):**
   - Funciones y clases de casos de uso (`*.use-case.ts`) que validan entradas con Zod, aplican reglas de `domain/` y reciben repositorios/gateways mediante inyección de dependencias.
   - Sin acoplamiento directo a SDKs concretos ni a APIs de Next.js.
3. **`infrastructure/` (adaptadores y composición):**
   - Implementaciones concretas sobre Firebase Admin (`firestore-*.repository.ts`, `firebase-*.storage.ts`, `firebase-token-verifier.ts`), manejo de cookies (`cookie-session.manager.ts`), adaptador Web Push (`node-web-push.adapter.ts`) y _composition roots_ (`*.container.ts`).
   - Todo módulo de servidor declara `import 'server-only'` para impedir filtraciones al bundle de cliente.
4. **`ui/` y `presentation/` (interfaz y puntos de entrada):**
   - Los slices fundacionales (`auth`, `contacts`, `loans`, `services`, `dashboard`) agrupan componentes React en `presentation/components/` y Server Actions (`'use server'`) en `presentation/actions/*.actions.ts`.
   - El slice `features/notifications/` adopta la convención más concisa `ui/` (`features/notifications/ui/push-notification-toggle.tsx`), dado que sus entradas de servidor son Route Handlers HTTP en `app/api/push/*` y `app/api/cron/*` en lugar de Server Actions.
   - Toda Server Action o Route Handler protegido valida la sesión (`getCurrentUser()`), delega en el container del slice, revalida rutas afectadas (`revalidatePath`) cuando aplica y devuelve errores tipados en español.

```text
app/ (App Router & API Routes)
  └──▶ features/<slice>/{ui,presentation}/
         └──▶ features/<slice>/infrastructure/ (*.container.ts, adaptadores Firebase / Web Push)
                └──▶ features/<slice>/application/ (*.use-case.ts)
                       └──▶ features/<slice>/domain/ (100% TypeScript puro: entidades, puertos, reglas)
```

### 3. Capas transversales y compatibilidad con Next.js 16

- **`core/domain/`:** utilidades puras de dominio compartidas entre varios slices (`core/domain/period.ts` con `BUSINESS_TIMEZONE = 'America/Bogota'` y aritmética de periodos `YYYY-MM`).
- **`shared/`:** componentes y utilidades reutilizables agnósticas de un dominio particular (`shared/components/aldia-logo.tsx`, `shared/components/PdfCanvasViewer.tsx`, `shared/ui/theme-provider.tsx`, `shared/ui/theme-toggle.tsx`, `shared/utils/image-to-webp.ts`).
- **`lib/`:** inicialización base de clientes/servidores (`lib/firebase.ts`, `lib/firebase-admin.ts`), sesión JWT (`lib/session.ts`, `lib/auth.ts`), guard de rutas (`lib/proxy/guard.ts`, `lib/proxy/routes.ts`) y utilidades de seguridad (`lib/utils/safe-download.ts`, `lib/utils/image-compression.ts`).
- **`components/`:** shell de la aplicación (`app-sidebar.tsx`, `site-header.tsx`, `login-form.tsx`, `nav-user.tsx`) y primitivos UI en `components/ui/*` (`shadcn` sobre `@base-ui/react`).
- **Compatibilidad con `cacheComponents: true`:** en `next.config.ts` las lecturas dinámicas de `cookies()` y `headers()` se aíslan detrás de límites `<Suspense>` en `app/` (por ejemplo, `SidebarUserFooter` en `app/(app)/layout.tsx`).

## Alternativas Descartadas

- **Arquitectura horizontal por tipo de archivo (`components/`, `services/`, `actions/`, `models/`):** descartada porque dispersa la lógica de un mismo dominio por múltiples directorios y promueve llamadas directas a Firestore desde la capa de presentación.
- **Lógica de negocio embebida en Server Actions y Route Handlers de `app/`:** descartada porque impide reutilizar reglas puras entre la UI, el Dashboard y procesos batch como el Cron de notificaciones, además de obligar a mockear Next.js para probar cálculos financieros.
- **Monorepo con paquetes independientes por dominio desde el inicio:** descartado por sobreingeniería para el tamaño actual del proyecto; los límites internos bajo `features/` con alias `@/*` ofrecen aislamiento suficiente sin fricción de tooling.

## Consecuencias Positivas/Negativas

### Positivas

- **Pruebas unitarias rápidas y determinísticas:** políticas de dominio, calculadoras de intereses, evaluación de recordatorios y casos de uso se ejecutan en milisegundos con Vitest (`node`) usando mocks ligeros sobre puertos, sin requerir emuladores de Firebase ni navegador.
- **Sustitución controlada de proveedores:** migrar un repositorio de Firestore a SQL o añadir un nuevo canal de notificación implica implementar un puerto existente en `infrastructure/` sin alterar `domain/` ni `application/`.
- **Alta cohesión y bajo radio de impacto:** modificar reglas de préstamos, servicios o notificaciones queda contenido en su slice vertical.
- **Frontera explícita cliente/servidor:** `import 'server-only'` en `infrastructure/` y `lib/firebase-admin.ts` previene en tiempo de compilación la exposición accidental de credenciales o SDKs de servidor al cliente.

### Negativas y compromisos

- **Mayor boilerplate inicial:** añadir una operación nueva exige definir tipos/puertos en `domain/`, crear el caso de uso en `application/`, implementar el adaptador en `infrastructure/` y exponerlo en `presentation/` o `app/api/`.
- **Convivencia temporal de nombres `presentation/` y `ui/`:** mientras los slices originales usan `presentation/` y `notifications` usa `ui/`, se requiere disciplina documental y de revisión para mantener claro qué vive en la capa de interfaz y converger de forma gradual si se decide unificar el nombre.
- **Orquestación cross-slice controlada:** módulos transversales como `features/dashboard/` y `features/notifications/` consumen puertos e implementaciones de otros slices (`IServiceRepository`, `ILoanRepository`) únicamente a través de sus interfaces de dominio y containers, evitando dependencias circulares.

## Notas de Escalabilidad

- **Extracción a monorepo o servicios independientes:** si **aldia** evoluciona a múltiples equipos o aplicaciones (por ejemplo, un worker dedicado de notificaciones separado de la app web), cada carpeta `features/<slice>/{domain,application}` puede promoverse a un paquete interno (`@aldia/loans-core`, `@aldia/notifications-core`) sin reescribir la lógica de negocio.
- **Gobernanza automatizada de fronteras:** al crecer el número de contribuidores conviene incorporar reglas de lint de límites de módulos (como `eslint-plugin-boundaries`) para hacer cumplir automáticamente las reglas de importación entre capas y entre features en CI.
