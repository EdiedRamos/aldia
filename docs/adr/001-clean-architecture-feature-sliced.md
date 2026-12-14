# ADR-001: Clean Architecture con organización vertical por dominios

- **Estado:** `Accepted`
- **Fecha:** 2026-12-03

## Contexto

**aldia** es una aplicación personal de gestión financiera construida sobre Next.js 16 (`App Router`, React 19, Turbopack, `cacheComponents: true`) y Firebase (Firestore, Auth y Storage). El sistema agrupa dominios con reglas contables y operativas exigentes: autenticación restringida por lista blanca, contactos/codeudores con invariantes de canal de comunicación, préstamos con cinco modelos de interés, servicios recurrentes con comprobantes inmutables y un dashboard consolidado de solo lectura.

En proyectos Next.js convencionales suele mezclarse lógica financiera, llamadas a Firestore/Storage, validación de formularios y componentes React dentro de `app/` o carpetas técnicas planas (`actions/`, `services/`, `utils/`). Ese acoplamiento dificulta las pruebas unitarias determinísticas, complica el reemplazo de adaptadores de infraestructura (por ejemplo, añadir una integración externa como Meta Graph API) y vuelve frágil la evolución de las reglas de negocio.

## Decisión

Adoptar **Clean Architecture** combinada con **organización vertical por dominios (_feature-sliced_)** bajo el directorio `features/`, complementada por capas transversales bien delimitadas.

### 1. Organización vertical por dominios

- **Slices activos en `features/`:**
  - `features/auth/`: verificación de identidad, autorización por whitelist, perfil de usuario, auditoría de accesos y manejo de sesión.
  - `features/contacts/`: agenda de contactos, normalización E.164, invariante de intermediario/codeudor y fotos privadas.
  - `features/loans/`: gestión de préstamos (5 modelos de interés), cronogramas, abonos, refinanciación, anulación auditada, comprobantes y plantillas de WhatsApp manual.
  - `features/services/`: servicios mensuales recurrentes, códigos de referencia dinámicos, cobertura multipago, comprobantes inmutables y anulación auditada.
  - `features/dashboard/`: módulo de solo lectura que consolida información de `services`, `loans` y `contacts` para KPIs, calendario unificado y radar de vencimientos.
- **Slice planificado:**
  - `features/notifications/`: reservado para la automatización de recordatorios vía Meta WhatsApp Cloud API (ver [ADR-005](./005-whatsapp-cloud-api-automation.md)).
- **Capas transversales:**
  - `core/domain/`: utilidades puras de dominio compartidas entre slices (por ejemplo, `core/domain/period.ts` para periodos `YYYY-MM`).
  - `shared/`: componentes y utilidades agnósticas del dominio reutilizadas entre features (`shared/components/PdfCanvasViewer.tsx`, `shared/components/aldia-logo.tsx`, `shared/utils/image-to-webp.ts`).
  - `lib/`: infraestructura y helpers base (`lib/firebase.ts`, `lib/firebase-admin.ts`, `lib/session.ts`, `lib/auth.ts`, `lib/proxy/`, `lib/utils/`).
  - `components/`: shell de la aplicación (`app-sidebar.tsx`, `login-form.tsx`, `user-avatar.tsx`) y primitivos UI (`components/ui/*` basados en `shadcn` sobre `@base-ui/react`).
  - `app/`: enrutamiento de Next.js App Router, layouts y Route Handlers que delegan toda la lógica a los slices.

### 2. Regla estricta de dependencias (4 capas por slice)

Cada módulo en `features/<slice>/` se divide en cuatro capas con dependencias estrictamente unidireccionales hacia el centro:

1. **`domain/`:** 100% TypeScript puro. Contiene entidades, tipos, errores de dominio tipados, políticas, calculadoras, esquemas Zod de dominio (`*.schemas.ts`) e interfaces/puertos de repositorios y almacenamiento (`*.repository.ts`). **Está prohibido importar React, Next.js o cualquier SDK de Firebase.**
2. **`application/`:** casos de uso (`*.use-case.ts`) que validan entradas con Zod y orquestan reglas de `domain/` recibiendo puertos por inyección de dependencias. Sin dependencias directas a SDKs concretos ni a APIs de Next.js.
3. **`infrastructure/`:** implementaciones concretas de los puertos de `domain/` (repositorios Firestore `firestore-*.repository.ts`, almacenamiento privado `firebase-*.storage.ts`, `cookie-session.manager.ts`, `firebase-token-verifier.ts`, y futuros adaptadores como Meta Graph API) más _composition roots_ (`*.container.ts`). Todo archivo de infraestructura del servidor declara `import 'server-only'`.
4. **`presentation/` (capa UI y acciones):** Server/Client Components (`presentation/components/`) y Server Actions (`presentation/actions/*.actions.ts` con `'use server'`). Las Server Actions validan la sesión autenticada (`getCurrentUser()`), invocan el container correspondiente, revalidan rutas afectadas (`revalidatePath`) y devuelven respuestas tipadas en español.

```text
app/ ──▶ features/<slice>/presentation/ ──▶ features/<slice>/infrastructure/ (*.container.ts)
                                                     │
                                                     ▼
                                     features/<slice>/application/ (*.use-case.ts)
                                                     │
                                                     ▼
                                       features/<slice>/domain/ (100% TS puro)
```

Adicionalmente, en Next.js 16 con `cacheComponents: true` (`next.config.ts`), las lecturas dinámicas de `cookies()` y `headers()` se aíslan detrás de límites `<Suspense>` en `app/` y `presentation/` (por ejemplo, `app/(app)/layout.tsx`).

## Consecuencias

### Positivas

- **Testabilidad rápida y determinística:** toda la lógica crítica de negocio (calculadoras de préstamos, evaluación de periodos, políticas de anulación, normalización de teléfonos y URLs) se prueba en Vitest (`node`) sin levantar emuladores de Firebase ni montar el DOM.
- **Aislamiento de infraestructura:** los cambios de SDK o nuevos proveedores externos (como Firebase Admin o la futura integración con Meta Graph API) quedan confinados en `infrastructure/` detrás de interfaces definidas en `domain/`.
- **Cohesión por dominio:** al trabajar en una funcionalidad de préstamos o servicios, el código relacionado convive dentro de su propio slice vertical, reduciendo el impacto colateral entre módulos.
- **Frontera clara cliente/servidor:** `import 'server-only'` en `infrastructure/` impide filtraciones accidentales de credenciales o SDKs de servidor hacia bundles de cliente.

### Negativas y compromisos

- **Mayor boilerplate inicial:** crear una operación simple requiere definir o actualizar tipos en `domain/`, caso de uso en `application/`, método en `infrastructure/` y Server Action en `presentation/`.
- **Disciplina de revisión:** requiere mantener estricta vigilancia (en revisiones de PR y `AGENTS.md`) para evitar atajos como importar `firebase-admin` desde `presentation/` o acoplar un slice a detalles internos de otro fuera de puertos compartidos.

## Alternativas Descartadas

- **Arquitectura horizontal por tipo de archivo (`components/`, `services/`, `actions/`, `models/`):** descartada porque dispersa la lógica de un mismo dominio en múltiples carpetas y tiende a acoplar directamente Firestore con la UI.
- **Lógica de negocio dentro de Server Actions y Route Handlers de `app/`:** descartada porque impide reutilizar reglas entre Server Actions, Dashboard y futuros jobs/webhooks (como el Cron de WhatsApp), y obliga a mockear todo el runtime de Next.js para probar cálculos financieros.
- **Monorepo con paquetes separados por dominio:** descartado por sobreingeniería para el tamaño y equipo actual de **aldia**; los límites internos en `features/` con alias `@/*` ofrecen aislamiento suficiente sin fricción de tooling.
