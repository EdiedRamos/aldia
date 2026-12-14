# Architecture Decision Records (ADRs) — aldia

Este directorio documenta de forma formal las decisiones arquitectónicas clave de **aldia**. Cada ADR registra el contexto que motivó la decisión, la solución adoptada, sus consecuencias técnicas/operativas y las alternativas evaluadas y descartadas.

## Índice de ADRs

| ID                                                     | Título                                                                   | Estado     | Fecha      | Resumen                                                                                                                                                                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------------ | ---------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ADR-001](./001-clean-architecture-feature-sliced.md)  | Clean Architecture con organización vertical por dominios                | `Accepted` | 2026-12-03 | Organización feature-sliced (`features/*`, `core/`, `shared/`) con 4 capas estrictas (`domain`, `application`, `infrastructure`, `presentation`) y dependencia unidireccional hacia el dominio puro.          |
| [ADR-002](./002-auth-session-and-vercel-bundling.md)   | Autenticación Google + whitelist, sesión `HttpOnly` y bundling en Vercel | `Accepted` | 2026-12-03 | Flujo Google Sign-In → `firebase-admin/auth` → `allowedEmails` → cookie JWT `HttpOnly` con `jose@6`, más override `jwks-rsa>jose: 4.15.9` y `serverExternalPackages` para evitar `ERR_REQUIRE_ESM` en Vercel. |
| [ADR-003](./003-financial-ledger-and-audit-voiding.md) | Libro mayor financiero inmutable y anulación auditada                    | `Accepted` | 2026-12-03 | Desglose directo de capital vivo e intereses en préstamos `OPEN_ENDED` con interés activo, inmutabilidad de comprobantes y anulación auditada (`VOIDED`) restringida al último pago `ACTIVE` en servicios.    |
| [ADR-004](./004-pwa-mobile-first-and-client-media.md)  | PWA Mobile-First, áreas seguras iOS y compresión multimedia en cliente   | `Accepted` | 2026-12-03 | Distribución PWA en Vercel a `$0`, soporte explícito de `viewportFit: 'cover'` y `env(safe-area-inset-*)`, avatares Google con `referrerPolicy="no-referrer"` y conversión a WebP/HEIC en navegador.          |
| [ADR-005](./005-whatsapp-cloud-api-automation.md)      | Automatización de recordatorios con WhatsApp Cloud API                   | `Proposed` | 2026-12-03 | Arquitectura lista para activar con SIM/eSIM dedicada, plantillas `UTILITY`, Vercel Cron con `CRON_SECRET`, webhook validado con `X-Hub-Signature-256` e idempotencia determinística en `notification_logs`.  |

## Convenciones

- **Formato estándar:** cada documento sigue la estructura **Contexto**, **Decisión**, **Consecuencias** y **Alternativas Descartadas**.
- **Estados admitidos:**
  - `Proposed`: decisión diseñada y consensuada, pendiente de activación o prerrequisito operativo.
  - `Accepted`: decisión vigente y reflejada en el código de producción.
  - `Superseded`: decisión reemplazada por un ADR posterior (enlazado explícitamente).
- **Idioma:** la documentación arquitectónica y las reglas de dominio se redactan en español, manteniendo los identificadores técnicos, rutas de archivos y símbolos de código exactamente como aparecen en el repositorio.
