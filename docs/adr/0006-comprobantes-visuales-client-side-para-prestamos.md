# ADR-0006: Comprobantes visuales de estado de cuenta client-side para préstamos

- **Estado:** `Aceptado`
- **Fecha:** 2026-12-14

## Contexto y Problema

Al gestionar préstamos personales, una necesidad recurrente es enviar al deudor (o a su codeudor/intermediario) un resumen claro y confiable del estado actual de su deuda: saldo pendiente, progreso o desglose de capital vivo e intereses, próxima fecha de cobro y últimos abonos registrados.

Enviar únicamente texto plano por WhatsApp resulta difícil de escanear en conversaciones largas y carece de estructura visual profesional. Por el contrario, generar imágenes o PDFs en el servidor mediante navegadores headless (**Puppeteer** o **Playwright**) o servicios de renderizado presenta desventajas graves para **aldia**:

1. **Límites serverless de Vercel:** los binarios de Chromium superan los límites de tamaño y memoria de las funciones serverless en el plan Hobby, añaden _cold starts_ de varios segundos y requieren dependencias especiales (`@sparticuz/chromium`) o un microservicio externo de pago.
2. **Latencia y complejidad de seguridad:** renderizar en servidor obliga a crear un endpoint protegido adicional que reciba o recargue datos financieros sensibles en memoria y transfiera imágenes PNG pesadas de vuelta por red móvil.
3. **Inconsistencia visual con modo oscuro y dispositivos:** una captura improvisada del DOM visible varía según el ancho de pantalla del usuario y puede exportarse ilegible si la aplicación está en modo oscuro ([ADR-0003](./0003-pwa-mobile-first-y-sistema-de-temas.md)).

## Decisión Tomada

Generar las **tarjetas visuales de estado de cuenta de préstamos 100% en el navegador del cliente** combinando una proyección pura de dominio (`buildLoanStatementData`), un componente React autocontenido de ancho fijo (`LoanStatementCard`), captura a PNG de alta densidad con **`html-to-image` (`^1.11.13`)** y entrega progresiva mediante **Web Share API**, **Clipboard API** y **descarga PNG segura como fallback**.

### 1. Proyección pura de dominio (`features/loans/domain/loan-statement.ts`)

- `buildLoanStatementData(loan, generatedAt)` transforma un `EnrichedLoan` en un `LoanStatementViewModel` determinístico y testeable sin montar React:
  - **Fecha/hora de corte en Colombia:** `formatStatementCutoffDateTime` formatea el corte estrictamente en `STATEMENT_TIMEZONE = 'America/Bogota'`.
  - **Adaptación según modalidad del préstamo:** genera variante `OPEN_ENDED_INTEREST` (destacando _Saldo pendiente total_, _Capital vivo_, _Intereses pendientes_, _Ganancia cobrada_ y próximo interés) o variante `STANDARD` (con _Monto inicial_, _Total abonado_, barra de progreso porcentual y próxima cuota).
  - **Historial limpio:** filtra pagos anulados (`status !== 'VOIDED'`), ordena de más reciente a más antiguo y expone hasta `MAX_STATEMENT_RECENT_MOVEMENTS = 5` movimientos más el contador `hiddenMovementsCount`.
  - **Nombre de archivo seguro:** `buildLoanStatementFileName` normaliza diacríticos y genera nombres ASCII limpios con formato `estado-cuenta-[deudor]-[YYYY-MM-DD].png`.

### 2. Tarjeta visual autocontenida (`LoanStatementCard`)

Ubicada en `features/loans/presentation/components/loan-statement-card.tsx`:

- **Diseño consistente independiente del tema:** usa estilos inline con colores hexadecimales explícitos (`#FFFFFF`, `#059669`, `#0F172A`, `#F8FAFC`, etc.) para garantizar que la imagen PNG exportada sea siempre clara, de alto contraste y fiel a la identidad visual de **aldia**, incluso cuando el usuario opera la app en modo oscuro.
- **Doble modo de renderizado (vista previa fluida vs. nodo de captura fijo):**
  - En el modal (`LoanStatementModal`) se renderiza `<LoanStatementCard fluid />` para adaptarse cómodamente al viewport del teléfono.
  - En paralelo, solo mientras el modal está abierto, se monta un nodo oculto fuera de pantalla (`position: fixed`, `left: -9999px`, `aria-hidden="true"`) con ancho estrictamente fijo de `390px` (`ref={cardRef}`), garantizando que la imagen exportada tenga exactamente las mismas proporciones y saltos de línea en cualquier dispositivo (iPhone SE, Android o monitor 4K).

### 3. Captura en navegador y entrega progresiva (`ShareStatementButton` y `LoanStatementModal`)

Ubicados en `features/loans/presentation/components/share-statement-button.tsx` e integrados en `features/loans/presentation/components/loan-detail-sheet.tsx`:

- **Captura de alta resolución (`html-to-image`):**
  - Al pulsar _Compartir_ o _Copiar imagen_, actualiza `generatedAt` de forma síncrona mediante `flushSync` para que la hora de corte impresa en la tarjeta corresponda exactamente al instante de la captura.
  - Invoca `toBlob(node, { pixelRatio: 3, backgroundColor: '#ffffff', cacheBust: false, width: 390 })`, generando un PNG nítido de `1170 px` de ancho efectivo listo para compartir sin pixelación en WhatsApp.
- **Tres mecanismos de entrega nativos (de menor a mayor fricción):**
  1. **Web Share API nativa (móvil / navegadores compatibles):** construye un `File([blob], fileName, { type: 'image/png' })`, valida con `navigator.canShare({ files: [file] })` y ejecuta `navigator.share({ files: [file] })`. Se pasa **estrictamente `{ files }`** sin `title` ni `text` para evitar un bug conocido de iOS/macOS WebKit que duplica el elemento en el menú nativo de compartir. Si el usuario cancela (`AbortError`), se cierra silenciosamente sin mostrar error.
  2. **Copiado directo al portapapeles (`ClipboardItem`):** el botón _Copiar imagen_ pasa la `Promise<Blob>` **síncronamente dentro del gesto de clic** a `navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })])`, requisito indispensable en Safari de iOS y macOS para conservar la activación de usuario y pegar la imagen directamente en WhatsApp Web o la app móvil.
  3. **Fallback seguro de descarga PNG:** cuando el navegador no soporta Web Share con archivos o lo rechaza por política (`NotAllowedError` / `TypeError`), crea un `blob:` temporal con `URL.createObjectURL(blob)`, dispara la descarga validada mediante `triggerSafeFileDownload` (`lib/utils/safe-download.ts`) y libera memoria con `URL.revokeObjectURL` tras `1000 ms`.

## Alternativas Descartadas

- **Renderizado server-side con Puppeteer / Playwright:** descartado por exceder cómodamente los límites de tamaño de bundle y RAM de Vercel Hobby, añadir latencia de arranque en frío (_cold starts_) y generar costos de infraestructura innecesarios.
- **Generación de imagen en Edge/Server con `@vercel/og` (Satori):** descartada porque Satori soporta solo un subconjunto reducido de CSS (sin `grid` completo ni ciertas propiedades tipográficas), exige mantener un endpoint autenticado separado con carga de fuentes y consume cuota de invocaciones serverless por cada vista previa/exportación.
- **Exportación a PDF como formato primario para compartir:** descartada porque WhatsApp renderiza imágenes PNG de forma inmediata inline dentro del chat (legibles sin abrir un visor externo), reduciendo drásticamente la fricción para el deudor.
- **Capturar con `html2canvas`:** descartada frente a `html-to-image` (basado en SVG `foreignObject`), que produce tipografía más nítida a `pixelRatio: 3`, menor tamaño de paquete y mejor fidelidad con flexbox/grid y estilos modernos.

## Consecuencias Positivas/Negativas

### Positivas

- **Latencia casi instantánea y costo `$0` en servidor:** toda la rasterización se ejecuta localmente en el dispositivo del usuario sin peticiones de red, sin consumo de CPU/RAM en Vercel y sin almacenar archivos temporales en Firebase Storage.
- **Flujo óptimo para WhatsApp móvil y escritorio:** compartir vía Share Sheet nativo en iOS/Android o copiar y pegar en un clic en WhatsApp Web.
- **Cero exposición de datos a servicios externos:** la información financiera nunca abandona el navegador del propietario durante la generación de la imagen.
- **Consistencia visual garantizada:** el nodo off-screen de `390px` con colores hexadecimales explícitos asegura comprobantes uniformes sin verse afectados por el tamaño de pantalla ni por el modo oscuro.

### Negativas y compromisos

- **Dependencia del motor de renderizado del navegador:** pequeñas variaciones de subpíxel en fuentes del sistema pueden ocurrir entre Safari, Chrome y Firefox (mitigadas usando `FONT_STACK` con `--font-geist-sans` ya cargada por `next/font/google` y dimensiones explícitas).
- **Límite visual de historial en la tarjeta:** para evitar imágenes excesivamente largas y difíciles de leer en WhatsApp, la tarjeta muestra únicamente los últimos 5 movimientos activos (`MAX_STATEMENT_RECENT_MOVEMENTS = 5`) e indica la cantidad de movimientos anteriores ocultos.
- **Mantenimiento de estilos inline en `LoanStatementCard`:** la tarjeta no reutiliza clases utilitarias de Tailwind con variables CSS del tema para preservar el modo claro fijo al serializar en `foreignObject`, lo que hace el JSX más verboso.

## Notas de Escalabilidad

- **Escalabilidad lineal gratuita ($O(0)$ carga en servidor):** sin importar si **aldia** pasa de 10 a 1.000.000 de usuarios generando miles de estados de cuenta diarios, el costo de cómputo en el backend permanece exactamente en cero porque el trabajo se distribuye en los dispositivos cliente.
- **Estados de cuenta históricos extensos:** si en el futuro los usuarios requieren un extracto completo con decenas de abonos o validez formal imprimible, puede añadirse una exportación complementaria a PDF multi-página client-side reutilizando exactamente el mismo módulo de dominio `features/loans/domain/loan-statement.ts`.
- **Verificación y pagos integrados:** el diseño modular de `LoanStatementCard` permite incorporar en el futuro un código QR client-side (por ejemplo, llave Bre-B/Nequi/Bancolombia del acreedor) sin modificar la arquitectura de captura ni el flujo de compartición.
