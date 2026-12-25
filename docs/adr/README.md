# Architecture Decision Records (ADRs) — aldia

## ¿Qué es un ADR en aldia?

Un **Architecture Decision Record (ADR)** en **aldia** es un documento breve, versionado junto al código fuente, que registra una decisión arquitectónica significativa: el contexto y problema que la motivó, la solución efectivamente implementada, las alternativas descartadas, sus consecuencias positivas y negativas, y las consideraciones de escalabilidad futura. Su objetivo es preservar la memoria técnica del proyecto y alinear a desarrolladores y agentes con la arquitectura real en producción.

## Convenciones

### Nomenclatura de archivos

Todos los registros siguen el formato secuencial de 4 dígitos en minúsculas y kebab-case:

```text
NNNN-titulo-corto.md
```

Por ejemplo: `0001-clean-architecture-y-organizacion-por-features.md`.

### Estados admitidos

- **`Aceptado`**: decisión vigente y reflejada en el código de producción actual.
- **`Supersedido`**: decisión reemplazada por un ADR posterior (el documento debe enlazar explícitamente al nuevo ADR).
- **`Deprecado`**: decisión que ya no aplica porque la funcionalidad o restricción que la motivaba fue retirada.

### Estructura estándar

Cada ADR incluye obligatoriamente las siguientes secciones: **Estado**, **Fecha**, **Contexto y Problema**, **Decisión Tomada**, **Alternativas Descartadas**, **Consecuencias Positivas/Negativas** y **Notas de Escalabilidad**.

## Índice de ADRs

| ID                                                                         | Título                                                                      | Fecha      | Estado     | Resumen                                                                                                                                                                                                  |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ADR-0001](./0001-clean-architecture-y-organizacion-por-features.md)       | Clean Architecture y organización vertical por features                     | 2026-12-14 | `Aceptado` | Estructura vertical en `features/*` (`domain`, `application`, `infrastructure`, `ui`/`presentation`) y capas `core/`/`shared/` con dependencia unidireccional al dominio.                                |
| [ADR-0002](./0002-firebase-auth-firestore-y-aislamiento-por-usuario.md)    | Firebase Auth, Cloud Firestore, aislamiento por usuario y precisión         | 2026-12-25 | `Aceptado` | BaaS Firebase con Google Auth popup + fallback automático a redirect, whitelist, JWT `HttpOnly` con `firebase-admin`, aislamiento por `userId` en `firestore.rules`, `America/Bogota` y `roundCurrency`. |
| [ADR-0003](./0003-pwa-mobile-first-y-sistema-de-temas.md)                  | PWA Mobile-First, soporte iOS standalone y sistema de temas                 | 2026-12-14 | `Aceptado` | PWA instalable en Vercel con `viewport-fit=cover`, áreas seguras iOS, drawers responsivos `@base-ui/react` y tema Claro/Oscuro/Sistema con `next-themes` y tokens `oklch`.                               |
| [ADR-0004](./0004-notificaciones-web-push-nativas-con-vapid.md)            | Notificaciones Web Push nativas con protocolo VAPID y Service Worker propio | 2026-12-14 | `Aceptado` | Estándar Web Push (RFC 8291/8292) con `web-push` y `public/sw.js` frente a FCM/WhatsApp Cloud API, almacenamiento multi-dispositivo en `push_subscriptions` y limpieza `410`.                            |
| [ADR-0005](./0005-motor-de-recordatorios-idempotente-y-cron-serverless.md) | Motor diario de recordatorios idempotente y Cron serverless                 | 2026-12-14 | `Aceptado` | Evaluación diaria de servicios (`evaluateServiceReminder`), idempotencia determinística en `notification_logs`, Vercel Cron con `CRON_SECRET` y ruta de escalado Fan-out.                                |
| [ADR-0006](./0006-comprobantes-visuales-client-side-para-prestamos.md)     | Comprobantes visuales de estado de cuenta client-side para préstamos        | 2026-12-14 | `Aceptado` | Captura PNG en navegador con `html-to-image` (`390px` a `3x`), Web Share API / portapapeles y descarga segura, evitando Puppeteer/Playwright para mantener costo `$0`.                                   |
