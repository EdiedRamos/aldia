# ADR-004: PWA Mobile-First, áreas seguras iOS y compresión multimedia en cliente

- **Estado:** `Accepted`
- **Fecha:** 2026-12-03

## Contexto

El uso principal de **aldia** ocurre desde el teléfono móvil: registrar un abono justo después de recibir una transferencia, tomar foto o subir una captura de un comprobante de pago (frecuentemente en formato `.heic` en iPhone) o abrir un recordatorio de WhatsApp en movimiento.

Desarrollar y distribuir aplicaciones nativas en App Store y Google Play implica costos recurrentes de licencias (por ejemplo, Apple Developer Program), procesos de revisión por cada cambio y duplicación de código en una etapa temprana donde la prioridad es iterar rápido con `$0` de costo operativo. Al mismo tiempo, ejecutar una aplicación web instalada en la pantalla de inicio de iOS (_standalone PWA_) exige resolver particularidades concretas: zonas recortadas por la _Dynamic Island_/_notch_ y el _Home Indicator_, bloqueos intermitentes de Google CDN al cargar fotos de perfil OAuth y tamaños elevados de fotografías móviles al subirlas a Firebase Storage.

## Decisión

### 1. Distribución como Progressive Web App (PWA) desplegada en Vercel

- Exponer un manifiesto tipado en `app/manifest.ts` (`display: 'standalone'`, `start_url: '/'`, `theme_color` y `background_color: '#059669'`, `lang: 'es'`) con íconos dedicados (`192x192` y `512x512` en variantes `any` y `maskable` bajo `public/icons/`).
- Estandarizar la identidad visual con `app/icon.svg`, `app/apple-icon.png` y metadatos `appleWebApp` (`capable: true`, `title: 'aldia'`, `statusBarStyle: 'default'`) en `app/layout.tsx`, excluyendo dichos recursos del guard de sesión en `proxy.ts`.
- Desplegar continuamente en Vercel para entregar actualizaciones inmediatas sin pasar por tiendas nativas ni incurrir en tarifas anuales.

### 2. Manejo explícito de áreas seguras en iOS standalone

- Declarar `viewportFit: 'cover'` en `export const viewport` (`app/layout.tsx`) para permitir que la interfaz ocupe toda la pantalla en dispositivos con _notch_ / _Dynamic Island_ y barra de gestos inferior.
- Aplicar explícitamente `env(safe-area-inset-top)` y `env(safe-area-inset-bottom)` en las superficies fijas y contenedores de borde:
  - `app/(app)/layout.tsx` (`SidebarInset` con `pb-[env(safe-area-inset-bottom)]`).
  - `components/site-header.tsx` (`pt-[env(safe-area-inset-top)]`).
  - `components/ui/sheet.tsx`, `components/ui/drawer.tsx` y `components/ui/sidebar.tsx` (márgenes internos y posición del botón de cierre ajustados con `env(safe-area-inset-*)`).

### 3. Resiliencia de avatares OAuth de Google

- Renderizar la foto del usuario en `components/user-avatar.tsx` mediante una etiqueta `<img>` nativa con `referrerPolicy="no-referrer"`, evitando tanto los errores `403`/`429` del CDN `googleusercontent.com` al recibir cabeceras `Referer` como fallos del proxy `/_next/image`.
- Normalizar las URLs de perfil de Google en el dominio (`normalizeGooglePhotoUrl` en `features/auth/domain/auth.entity.ts`, estandarizando a tamaño `=s256-c`), reiniciar automáticamente el estado de error al cambiar `photoUrl` y mostrar iniciales como fallback garantizado.

### 4. Compresión y normalización multimedia en navegador antes de subir

- Procesar toda imagen seleccionada en cliente mediante `convertImageFileToWebp` (`shared/utils/image-to-webp.ts`, con validación previa en `lib/utils/image-compression.ts`) antes de la previsualización local y la subida a Firebase Storage:
  - **Redimensionamiento proporcional en `<canvas>`:** máximo `1600 px` en su lado mayor para comprobantes (`DEFAULT_IMAGE_MAX_DIMENSION`) y `512 px` para avatares de contactos (`AVATAR_IMAGE_MAX_DIMENSION`), con calidad `0.85`.
  - **Codificación WebP con fallback seguro:** exporta a `image/webp` y solo recurre a `image/jpeg` si `canvas.toBlob` no soporta WebP.
  - **Soporte HEIC/HEIF (iOS):** intenta decodificación nativa del navegador primero y, si falla, decodifica en WebAssembly mediante `heic-to/next` cargado de forma perezosa (`import('heic-to/next')`).
  - **PDFs intactos y visor sin `<iframe>`:** los archivos `application/pdf` pasan sin alteración y se visualizan mediante `shared/components/PdfCanvasViewer.tsx` (`pdfjs-dist` sobre `<canvas>`), evitando las incompatibilidades de `<iframe>`/`<embed>` en iOS Safari y Android.
- Todos los archivos en Firebase Storage permanecen privados (`storage.rules`) y se consumen únicamente mediante URLs firmadas temporales (15 min para comprobantes, 60 min para fotos de contactos) validadas con `parseSafeDownloadUrl` (`lib/utils/safe-download.ts`).

## Consecuencias

### Positivas

- **Costo operativo `$0` y despliegue continuo:** cualquier corrección o nueva función llega al dispositivo inmediatamente tras desplegar en Vercel.
- **Experiencia nativa en iPhone/Android:** sin solapamientos con la barra de estado ni con el indicador inferior al usar la app en modo `standalone`.
- **Menor consumo de datos y cuota de Storage:** fotografías móviles de 4–10 MB (incluyendo `.heic`) se reducen drásticamente a WebP optimizado antes de salir del dispositivo, reduciendo fallos de subida en redes móviles y tiempo de respuesta de Server Actions.
- **Cero carga de CPU de imagen en servidor:** el backend no ejecuta `sharp` ni procesa decodificación de imágenes en funciones serverless de Vercel.

### Negativas y compromisos

- **Limitaciones inherentes de PWA en iOS:** menor integración con capacidades nativas avanzadas (por ejemplo, background sync o notificaciones push sin instalación previa en pantalla de inicio).
- **Dependencia del navegador para decodificación HEIC:** cuando el navegador no soporta HEIC de forma nativa, la carga dinámica de `heic-to/next` (WASM) añade una descarga puntual bajo demanda en el cliente.
- **Bypass deliberado de `next/image` para avatares Google:** requiere mantener la supresión puntual de `@next/next/no-img-element` en `components/user-avatar.tsx`, documentada como decisión consciente.

## Alternativas Descartadas

- **Aplicación nativa con React Native / Expo o Capacitor desde el inicio:** descartada por costos de cuentas de tiendas, fricción de compilación/revisión y duplicación de mantenimiento frente al alcance actual de **aldia**.
- **Procesar y convertir imágenes en servidor (Sharp en Vercel Functions):** descartada porque obliga a subir archivos crudos pesados desde el celular (superando límites de payload de Server Actions) y consume memoria/CPU de funciones serverless.
- **Usar `next/image` (`/_next/image`) para fotos de perfil de Google:** descartada tras observar respuestas `403`/`429` intermitentes desde `googleusercontent.com` y consumo innecesario de cuota de optimización de imágenes en Vercel.
- **Renderizar PDFs en `<iframe>` o `<object>`:** descartada por fallos conocidos de scroll y renderizado multipágina en Safari de iOS y navegadores móviles.
