# ADR-003: Libro mayor financiero inmutable y anulación auditada

- **Estado:** `Accepted`
- **Fecha:** 2026-12-03

## Contexto

En una aplicación de control de préstamos y servicios recurrentes, los errores de captura humana ocurren (monto equivocado, pago registrado al servicio incorrecto o comprobante erróneo). Sin embargo, borrar físicamente documentos de pago o sobrescribir comprobantes destruye la trazabilidad histórica, produce discrepancias entre el archivo bancario y el sistema, y corrompe los cálculos derivados de vencimientos o saldos.

Al mismo tiempo, los préstamos de **aldia** cubren cinco modalidades financieras distintas (`OPEN_ENDED`, `NO_INTEREST`, `SINGLE_PAYMENT`, `INTEREST_ONLY_BALLOON`, `DECLINING_BALANCE`). Tratar un préstamo abierto rotativo con interés mensual (`OPEN_ENDED` con `interestRate > 0`) con la misma métrica visual de progreso porcentual que un préstamo a plazo fijo induce a error financiero: mientras el deudor pague solo intereses mes a mes, el capital prestado no disminuye y el total de intereses a cobrar en la vida del préstamo no está acotado de antemano.

## Decisión

Modelar los movimientos financieros de **aldia** bajo principios de **libro mayor auditable** (inmutabilidad de soportes y corrección mediante anulación registrada `VOIDED`) y diferenciar estrictamente la semántica de saldos según la naturaleza del préstamo.

### 1. Préstamos (`features/loans/`): diferenciación de modalidades y anulación auditada

- **Modalidades cerradas y `OPEN_ENDED` al `0%`:**
  Los modelos con cronograma definido (`NO_INTEREST`, `SINGLE_PAYMENT`, `INTEREST_ONLY_BALLOON`, `DECLINING_BALANCE`) y los préstamos abiertos sin interés (`OPEN_ENDED` con `interestRate === 0`) tienen un total acotado (`totalDue`). Su tarjeta (`LoanCard`) muestra **Saldo pendiente** junto a una **barra de progreso porcentual** (`progressPercent` = `totalPaid / totalDue`).
- **Préstamos `OPEN_ENDED` con interés activo (`interestRate > 0`):**
  Detectados de forma pura mediante `isOpenEndedWithInterest(loan)` (`features/loans/domain/loan.entity.ts`). Al carecer de fecha límite de devolución de capital y devengar interés mensual sobre el capital vigente (`monthlyBillingDay`, `nextInterestDueDate`), se omite la barra porcentual engañosa y se presenta el desglose directo calculado por `getOpenEndedInterestBreakdown(loan)`:
  - **Saldo pendiente total** (`totals.remainingTotal`).
  - **Capital vivo** (`capitalAlive`): capital original aún pendiente de devolución.
  - **Intereses pendientes** (`pendingInterest`): interés devengado no cubierto en el ciclo actual (`0` cuando está al día).
  - **Ganancia cobrada** (`collectedInterest`): interés acumulado efectivamente recaudado a partir de abonos válidos (excluyendo `VOIDED`).
- **Inmutabilidad de comprobantes:** una vez adjuntado `disbursementReceiptPath` o `payment.receiptPath`, el archivo en `loans/{userId}/{loanId}/...` no puede editarse ni reemplazarse (`RECEIPT_ALREADY_EXISTS`).
- **Anulación auditada de abonos (`VOIDED`):** `voidLoanPaymentUseCase` y `voidPaymentOnLoan` preservan el registro del abono y su `receiptPath` inmutable, marcan `status: 'VOIDED'` con `voidReason` obligatorio y `voidedAt`, y recalculan de forma determinística saldos, cuotas, `nextInterestDueDate` y estado global del préstamo (incluyendo reapertura automática `PAID` → `ACTIVE`).

### 2. Servicios (`features/services/`): historial inmutable y anulación restringida al último pago `ACTIVE`

- **Prohibición de borrado físico e inmutabilidad de comprobantes:** los documentos en `service_payments` nunca se eliminan ni se sobrescriben sus archivos en `receipts/{userId}/{serviceId}/{period}.{ext}` (`RECEIPT_ALREADY_EXISTS`).
- **Regla de anulación LIFO (`isPaymentEligibleForVoid`):** un pago de servicio solo puede anularse si:
  1. El servicio no está `ARCHIVED` (`SERVICE_ARCHIVED`).
  2. El pago no fue anulado previamente (`PAYMENT_ALREADY_VOIDED`).
  3. El pago es cronológicamente el **último pago `ACTIVE`** del servicio (`getLatestActiveServicePayment`, ordenando por periodo `YYYY-MM` descendente y desempatando por `paidAt`). En caso contrario se rechaza con `PAYMENT_NOT_LATEST_ACTIVE`.
- **Justificación de integridad cronológica:** `evaluateServiceStatus` calcula `coveredUntilPeriod` y `nextPendingPeriod` recorriendo periodos contiguos a partir de `startPeriod`. Permitir anular un mes intermedio dejaría un hueco entre periodos pagados y desalinearía vencimientos, calendario del dashboard y códigos de referencia dinámicos (`{YYYY}`, `{YY}`, `{MM}`). Restringir la anulación al último pago activo garantiza reversión ordenada sin estados intermedios corruptos.
- **Persistencia atómica y re-pago versionado:** `firestoreServiceRepository.voidPayment` actualiza `status: 'VOIDED'`, `voidedAt` y `voidReason` dentro de una transacción de Firestore preservando el comprobante original. Al registrar posteriormente un nuevo pago para el periodo revertido, `registerPaymentUseCase` asigna un identificador y nombre de archivo versionado (`${serviceId}_${period}_v2` y `${period}_v2`), manteniendo intacto el rastro de auditoría.

## Consecuencias

### Positivas

- **Trazabilidad financiera completa:** cada error corregido deja evidencia de qué se registró, cuándo se anuló, por qué motivo y cuál era el comprobante original.
- **Integridad determinística del estado:** tanto préstamos como servicios recalculan sus estados, vencimientos y métricas del dashboard exclusivamente a partir de pagos activos (`APPLIED` / `ACTIVE`), ignorando `VOIDED`.
- **Claridad real en créditos rotativos:** el prestamista distingue de un vistazo cuánto capital sigue expuesto (`Capital vivo`), cuánto interés está pendiente de cobro y cuánta rentabilidad real ya cobró (`Ganancia cobrada`).

### Negativas y compromisos

- **Corrección escalonada en servicios:** si el usuario necesita corregir un pago de dos periodos atrás, debe anular primero el último pago activo y luego el anterior en orden inverso, volviendo a registrar los periodos correctos.
- **Crecimiento histórico de documentos y archivos:** mantener pagos `VOIDED` y sus comprobantes en Storage incrementa ligeramente el almacenamiento acumulado, un costo marginal frente a la garantía de auditoría en uso personal.

## Alternativas Descartadas

- **Borrado físico (`DELETE`) de pagos y eliminación del comprobante en Storage:** descartada porque elimina evidencia contable ante reclamos o revisiones y hace irreversible un error operativo.
- **Permitir editar montos/comprobantes in-place:** descartada porque rompe la correspondencia entre el comprobante adjunto y los datos registrados sin dejar historial de cambios.
- **Permitir anular cualquier periodo intermedio en servicios:** descartada porque rompe la invariante de cobertura contigua (`startPeriod` → `coveredUntilPeriod`) y requeriría modelar "huecos" de facturación que no reflejan la operación mensual secuencial de servicios/arriendos.
- **Mostrar barra de progreso porcentual en préstamos `OPEN_ENDED` con interés:** descartada porque el denominador (`totalDue`) crece con cada ciclo mensual de intereses y daba una falsa sensación de avance o retroceso del capital.
