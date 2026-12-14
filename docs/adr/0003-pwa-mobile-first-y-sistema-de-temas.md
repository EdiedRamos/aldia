# ADR-0003: PWA Mobile-First, soporte iOS standalone y sistema de temas

- **Estado:** `Aceptado`
- **Fecha:** 2026-12-14

## Contexto y Problema

El uso principal de **aldia** ocurre desde teléfonos móviles en movimiento: registrar un abono inmediatamente después de recibir una transferencia, adjuntar una captura o foto `.heic` desde iPhone, revisar el radar de vencimientos o compartir un estado de cuenta por WhatsApp.

Construir y mantener aplicaciones nativas separadas (iOS/Android) introduce costos recurrentes de licencias de desarrollador, tiempos de revisión en App Store/Google Play y duplicación de código incompatibles con el objetivo de iteración rápida a `$0` de costo operativo. Sin embargo, ofrecer una experiencia comparable a una app nativa como **Progressive Web App (PWA)** exige resolver problemas muy concretos:

1. **Integración en iOS Safari _standalone_:** al instalarse en la pantalla de inicio, las barras fijas, drawers y botones de cierre pueden solaparse con el _notch_ / _Dynamic Island_ y el _Home Indicator_.
2. **Interacción táctil móvil:** los modales centrados tradicionales resultan incómodos con una mano para formularios extensos de préstamos o historiales de pagos.
3. **Comodidad visual en cualquier condición de luz:** los usuarios consultan finanzas de día y de noche, por lo que una paleta fija clara fatiga la vista y rompe la coherencia con el sistema operativo.
4. **Hidratación segura en React 19 / Next.js 16:** alternar temas o consultar el modo de pantalla sin provocar errores de hidratación ni infringir la regla `react-hooks/set-state-in-effect`.

## Decisión Tomada

Distribuir **aldia** como una **Progressive Web App (PWA) Mobile-First** optimizada para iOS Safari _standalone_ y Android, combinada con drawers/sheets responsivos sobre `@base-ui/react` y un **sistema de temas Claro / Oscuro / Sistema** implementado con `next-themes` y tokens semánticos CSS en Tailwind CSS v4.

### 1. Configuración PWA e identidad visual

- **Manifiesto tipado (`app/manifest.ts`):** declara `name: 'aldia'`, `short_name: 'aldia'`, `start_url: '/'`, `display: 'standalone'`, `background_color: '#059669'`, `theme_color: '#059669'`, `lang: 'es'` e íconos dedicados en `public/icons/icon-192x192.png` y `public/icons/icon-512x512.png` con variantes `purpose: 'any'` y `purpose: 'maskable'`.
- **Íconos y metadatos Apple (`app/layout.tsx`, `app/icon.svg`, `app/apple-icon.png`):**
  - `metadata.appleWebApp` configura `{ capable: true, title: 'aldia', statusBarStyle: 'default' }`.
  - `proxy.ts` excluye explícitamente `icon.svg`, `apple-icon.png`, `manifest.webmanifest`, `sw.js` y `icons/` del guard de sesión para que los navegadores y el SO puedan resolver el manifiesto e íconos sin redirecciones a `/login`.
- **Soporte multimedia móvil en cliente:** las imágenes seleccionadas se convierten y redimensionan a WebP en `<canvas>` (`shared/utils/image-to-webp.ts`, con decodificación bajo demanda de `.heic`/`.heif` vía `heic-to/next`) y los PDFs se renderizan con `pdfjs-dist` en `<canvas>` (`shared/components/PdfCanvasViewer.tsx`) evitando `<iframe>`/`<object>` por sus fallos en iOS Safari.

### 2. Áreas seguras iOS (`viewport-fit=cover`) y drawers responsivos

- **Viewport adaptativo (`app/layout.tsx`):** `export const viewport` define `viewportFit: 'cover'` y `themeColor` dinámico según esquema de color del SO (`#ffffff` para claro y `#09090b` para oscuro).
- **Respeto sistemático a `env(safe-area-inset-*)`:**
  - `app/(app)/layout.tsx`: aplica `pb-[env(safe-area-inset-bottom)]` en `SidebarInset`.
  - `components/site-header.tsx`: aplica `pt-[env(safe-area-inset-top)]` en el encabezado sticky con `backdrop-blur-sm`.
  - `components/ui/drawer.tsx`: construido sobre `@base-ui/react/drawer` con soporte de gestos (`swipeDirection`), `snapPoints`, altura dinámica `100dvh` y rellenos `pt-[env(safe-area-inset-top)]` / `pb-[env(safe-area-inset-bottom)]` según eje de deslizamiento.
  - `components/ui/sheet.tsx`: construido sobre `@base-ui/react/dialog`, ocupando `w-full` en móvil (`sm:max-w-lg` en escritorio), con `pt-[env(safe-area-inset-top)]`, `pb-[env(safe-area-inset-bottom)]` y botón de cierre posicionado en `top-[calc(0.75rem+env(safe-area-inset-top))]`.
  - `components/ui/sidebar.tsx`: menú lateral colapsable que se adapta a panel deslizable en móvil usando `hooks/use-mobile.ts`.

### 3. Sistema de temas Claro / Oscuro / Sistema (`next-themes` + tokens semánticos)

- **Proveedor raíz (`shared/ui/theme-provider.tsx` y `app/layout.tsx`):**
  - Monta `ThemeProvider` envolviendo la aplicación y `<Toaster />` con `attribute="class"`, `defaultTheme="system"`, `enableSystem` y `disableTransitionOnChange`.
  - La etiqueta `<html lang="es" suppressHydrationWarning>` evita advertencias de hidratación cuando `next-themes` inyecta la clase `.dark` antes del primer pintado para prevenir _FOUC_ (destello de tema incorrecto).
- **Selector de tema seguro ante SSR (`shared/ui/theme-toggle.tsx`):**
  - Integrado en la cabecera global (`components/site-header.tsx`), ofrece un menú de opciones de radio: `Claro`, `Oscuro` y `Sistema`.
  - Detecta el montaje en cliente mediante `useSyncExternalStore` (`useIsMounted`), evitando tanto discrepancias de hidratación como llamadas síncronas a `setState` dentro de `useEffect` (cumpliendo `react-hooks/set-state-in-effect`).
- **Tokens semánticos en espacio `oklch` (`app/globals.css`):**
  - Configura `@custom-variant dark (&:where(.dark, .dark *));` y mapea tokens semánticos en `@theme inline` (`--color-background`, `--color-foreground`, `--color-card`, `--color-popover`, `--color-primary`, `--color-secondary`, `--color-muted`, `--color-accent`, `--color-destructive`, `--color-border`, `--color-input`, `--color-ring`, `--color-sidebar-*`, `--color-chart-*`).
  - Define paletas calibradas en `:root` (identidad verde esmeralda `#059669`) y `.dark` (`oklch(0.141 0.005 285.823)` en fondo, `oklch(0.21 0.006 285.885)` en superficies y acento primario `oklch(0.696 0.17 162.48)` para mantener contraste WCAG AA).

## Alternativas Descartadas

- **Aplicaciones nativas con React Native / Expo o Flutter:** descartadas por el costo de cuentas de tiendas (Apple Developer Program), fricción de compilación/aprobación y duplicación de mantenimiento frente a una PWA con despliegue continuo inmediato en Vercel.
- **Modo oscuro exclusivamente por `@media (prefers-color-scheme: dark)` sin control manual:** descartado porque impide al usuario cambiar el tema dentro de **aldia** independientemente de la configuración global del teléfono o escritorio.
- **Implementación casera de tema con `localStorage` + `useEffect`:** descartada porque introduce destello blanco (_FOUC_) al recargar en modo oscuro y obliga a replicar lógica de sincronización entre pestañas y `matchMedia` que `next-themes` ya resuelve con un script inline liviano.
- **Colores hardcodeados por componente (`bg-white`, `text-gray-900`) en lugar de tokens semánticos:** descartados porque obligan a duplicar utilidades `dark:*` en toda la UI y dificultan mantener consistencia visual; únicamente las piezas de exportación como `LoanStatementCard` usan hex explícitos por diseño ([ADR-0006](./0006-comprobantes-visuales-client-side-para-prestamos.md)).

## Consecuencias Positivas/Negativas

### Positivas

- **Experiencia móvil cercana a app nativa a `$0`:** instalación en pantalla de inicio en iOS y Android, navegación sin barras del navegador, transiciones fluidas con drawers y sin solapamientos en _notch_ ni barra de gestos.
- **Entrega instantánea de mejoras:** cada despliegue en Vercel actualiza inmediatamente a todos los usuarios sin esperar aprobaciones de tiendas.
- **Soporte nativo de Web Push en iOS 16.4+:** estar correctamente configurada como PWA `standalone` habilita las notificaciones push nativas en iPhone/iPad ([ADR-0004](./0004-notificaciones-web-push-nativas-con-vapid.md)).
- **Coherencia visual sin FOUC:** los componentes de `components/ui/*` y todos los slices heredan automáticamente los cambios entre modo claro y oscuro mediante variables CSS semánticas.

### Negativas y compromisos

- **Instalación manual en iOS:** Safari no ofrece un prompt automático de instalación como Chrome en Android; el usuario debe usar _Compartir → Agregar a pantalla de inicio_ (mitigado con guía contextual en `PushNotificationToggle`).
- **Sin caché offline completa en el Service Worker actual:** `public/sw.js` prioriza el ciclo de vida de notificaciones push y no implementa aún precaching offline de rutas o datos financieros, ya que la app depende de sesión autenticada y lecturas frescas de Firestore.
- **Dependencia de `suppressHydrationWarning` en `<html>`:** necesaria para `next-themes`, acotada estrictamente al elemento raíz.

## Notas de Escalabilidad

- **Capacidades offline progresivas:** si en el futuro se requiere consulta de saldos sin conexión, puede añadirse una estrategia selectiva de caché de activos estáticos y sincronización en segundo plano sin cambiar la arquitectura de la app.
- **Extensibilidad del sistema de diseño:** los tokens semánticos en `app/globals.css` permiten añadir temas adicionales (por ejemplo, alto contraste para accesibilidad o perfiles visuales alternativos) sin modificar componentes React.
- **Empaquetado opcional en tiendas:** si el producto escala a distribución masiva en App Store / Play Store, la base Mobile-First actual facilita envolver la PWA con Trusted Web Activity (Android) o Capacitor sin rehacer la interfaz.
