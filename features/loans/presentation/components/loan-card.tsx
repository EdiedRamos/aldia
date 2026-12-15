'use client'

import { useState, useTransition } from 'react'
import {
  AlertTriangleIcon,
  ArchiveIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  EyeIcon,
  GitBranchIcon,
  HandCoinsIcon,
  InfinityIcon,
  ListChecksIcon,
  MessageCircleIcon,
  MoreVerticalIcon,
  RefreshCwIcon,
  UploadIcon,
  UserCheckIcon,
} from 'lucide-react'
import { toast } from 'sonner'

import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { getContactInitials } from '@/features/contacts/domain/contact.entity'
import type { EnrichedLoan } from '@/features/loans/application/get-loans-board.use-case'
import {
  formatCurrency,
  getOpenEndedInterestBreakdown,
  INTEREST_MODEL_LABELS,
  isOpenEndedWithInterest,
  roundCurrency,
} from '@/features/loans/domain/loan.entity'
import { formatIsoDateDisplay } from '@/features/loans/domain/loan-schedule.calculator'
import {
  buildTemplatedLoanWhatsAppUrl,
  type WhatsAppMessageTemplates,
} from '@/features/loans/domain/loan-whatsapp-template'
import { archiveLoanAction } from '@/features/loans/presentation/actions/loan.actions'
import type { LoanReceiptAttachTarget } from '@/features/loans/presentation/components/attach-loan-receipt-dialog'

interface LoanCardProps {
  loan: EnrichedLoan
  whatsAppTemplates: WhatsAppMessageTemplates
  onRegisterPayment: (loan: EnrichedLoan) => void
  onViewDetail: (loan: EnrichedLoan) => void
  onRefinance: (loan: EnrichedLoan) => void
  onPreviewReceipt: (params: {
    receiptPath: string
    title: string
    subtitle?: string
  }) => void
  onAttachReceipt: (target: LoanReceiptAttachTarget) => void
}

export function LoanCard({
  loan,
  whatsAppTemplates,
  onRegisterPayment,
  onViewDetail,
  onRefinance,
  onPreviewReceipt,
  onAttachReceipt,
}: LoanCardProps) {
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false)
  const [isArchiving, startArchiveTransition] = useTransition()

  const appliedPaymentsCount = loan.payments.filter(
    (payment) => payment.status !== 'VOIDED'
  ).length

  const nextInstallmentRemaining = loan.nextInstallment
    ? roundCurrency(
        Math.max(
          0,
          loan.nextInstallment.principalDue +
            loan.nextInstallment.interestDue +
            loan.nextInstallment.lateFeeDue -
            loan.nextInstallment.paidAmount
        )
      )
    : null

  const openEndedWithInterest = isOpenEndedWithInterest(loan)
  const openEndedBreakdown = openEndedWithInterest
    ? (loan.openEndedBreakdown ?? getOpenEndedInterestBreakdown(loan))
    : null

  const openEndedMonthlyInterestDue = openEndedBreakdown
    ? openEndedBreakdown.pendingInterest > 0
      ? openEndedBreakdown.pendingInterest
      : loan.currentCycleInterestDue
    : null

  const dueAmountForTemplate = openEndedWithInterest
    ? (openEndedMonthlyInterestDue ?? loan.totals.remainingTotal)
    : loan.nextInstallment
      ? (nextInstallmentRemaining ?? loan.totals.remainingTotal)
      : loan.totals.remainingTotal

  const dueDateForTemplate =
    openEndedWithInterest && loan.nextInterestDueDate
      ? formatIsoDateDisplay(loan.nextInterestDueDate)
      : loan.nextInstallment
        ? formatIsoDateDisplay(loan.nextInstallment.dueDate)
        : 'la fecha acordada'

  const remainingBalanceForTemplate =
    loan.totals.remainingPrincipal > 0
      ? loan.totals.remainingPrincipal
      : loan.totals.remainingTotal

  const whatsappUrl = loan.effectivePhone
    ? buildTemplatedLoanWhatsAppUrl({
        phone: loan.effectivePhone,
        templates: whatsAppTemplates,
        isViaIntermediary: loan.isViaIntermediary,
        contactName: loan.contact.name,
        guarantorName: loan.guarantorContact?.name ?? null,
        amountFormatted: formatCurrency(dueAmountForTemplate),
        dueDateFormatted: dueDateForTemplate,
        remainingPrincipalFormatted: formatCurrency(
          remainingBalanceForTemplate
        ),
      })
    : null

  function handleConfirmArchive() {
    startArchiveTransition(async () => {
      const result = await archiveLoanAction(loan.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setConfirmArchiveOpen(false)
      toast.success(`Préstamo de ${loan.contact.name} archivado.`)
    })
  }

  function renderStatusBadge() {
    switch (loan.effectiveStatus) {
      case 'OVERDUE':
        return (
          <Badge
            variant="outline"
            className="gap-1 border-red-500/30 bg-red-500/15 text-red-700 dark:border-red-500/30 dark:bg-red-950/60 dark:text-red-300"
          >
            <AlertTriangleIcon className="size-3" />
            <span>
              Vencido · {loan.overdueDays}{' '}
              {loan.overdueDays === 1 ? 'día' : 'días'}
            </span>
          </Badge>
        )
      case 'OPEN_ENDED':
        return (
          <Badge
            variant="outline"
            className="gap-1 border-sky-500/30 bg-sky-500/15 text-sky-700 dark:border-sky-500/30 dark:bg-sky-950/60 dark:text-sky-300"
          >
            <InfinityIcon className="size-3" />
            <span>Sin plazo fijo</span>
          </Badge>
        )
      case 'ACTIVE':
        return (
          <Badge
            variant="outline"
            className="gap-1 border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            <CheckCircle2Icon className="size-3" />
            <span>Al día</span>
          </Badge>
        )
      case 'PAID':
        return (
          <Badge
            variant="outline"
            className="gap-1 border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            <CheckCircle2Icon className="size-3" />
            <span>Pagado</span>
          </Badge>
        )
      case 'REFINANCED':
        return (
          <Badge variant="secondary" className="gap-1">
            <RefreshCwIcon className="size-3" />
            <span>Refinanciado</span>
          </Badge>
        )
      case 'ARCHIVED':
        return (
          <Badge variant="outline" className="text-muted-foreground">
            Archivado
          </Badge>
        )
    }
  }

  return (
    <>
      <Card className="flex flex-col justify-between">
        <div>
          <CardHeader>
            <div className="flex items-center gap-3 overflow-hidden">
              <Avatar className="size-10 shrink-0">
                <AvatarFallback className="text-xs font-medium">
                  {getContactInitials(loan.contact.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <CardTitle className="truncate text-lg font-semibold md:text-base md:font-medium">
                  {loan.contact.name}
                </CardTitle>
                <p className="mt-0.5 truncate text-sm text-muted-foreground md:text-xs">
                  {INTEREST_MODEL_LABELS[loan.interestModel]}
                </p>
              </div>
            </div>

            <CardAction>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Opciones del préstamo"
                    />
                  }
                >
                  <MoreVerticalIcon className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => onViewDetail(loan)}>
                    <ListChecksIcon />
                    Ver detalle y cuotas
                  </DropdownMenuItem>
                  {loan.disbursementReceiptPath ? (
                    <DropdownMenuItem
                      onClick={() =>
                        onPreviewReceipt({
                          receiptPath: loan.disbursementReceiptPath!,
                          title: `Desembolso — ${loan.contact.name}`,
                          subtitle: `Desembolsado el ${formatIsoDateDisplay(loan.disbursementDate)}`,
                        })
                      }
                    >
                      <EyeIcon />
                      Comprobante de desembolso
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      onClick={() =>
                        onAttachReceipt({
                          kind: 'disbursement',
                          loanId: loan.id,
                          title: `Desembolso — ${loan.contact.name}`,
                          subtitle: `Desembolsado el ${formatIsoDateDisplay(loan.disbursementDate)}`,
                        })
                      }
                    >
                      <UploadIcon />
                      Adjuntar soporte de desembolso
                    </DropdownMenuItem>
                  )}
                  {loan.status === 'ACTIVE' && (
                    <>
                      <DropdownMenuItem onClick={() => onRegisterPayment(loan)}>
                        <HandCoinsIcon />
                        Registrar abono
                      </DropdownMenuItem>
                      {loan.interestModel !== 'OPEN_ENDED' && (
                        <DropdownMenuItem onClick={() => onViewDetail(loan)}>
                          <CalendarClockIcon />
                          Reprogramar cuota / mora
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={() => onRefinance(loan)}>
                        <RefreshCwIcon />
                        Refinanciar
                      </DropdownMenuItem>
                    </>
                  )}
                  {loan.status !== 'ARCHIVED' && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => setConfirmArchiveOpen(true)}
                        disabled={isArchiving}
                      >
                        <ArchiveIcon />
                        Archivar préstamo
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </CardAction>
          </CardHeader>

          <CardContent className="flex flex-col gap-3.5 pt-2 md:gap-3">
            {/* Status & intermediary badges */}
            <div className="flex flex-wrap gap-1.5">
              {renderStatusBadge()}

              {loan.isViaIntermediary && loan.guarantorContact && (
                <Badge
                  variant="outline"
                  className="max-w-full border-amber-500/30 bg-amber-500/15 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300"
                >
                  <UserCheckIcon className="size-3 shrink-0" />
                  <span className="truncate">
                    Vía intermediario: {loan.guarantorContact.name}
                  </span>
                </Badge>
              )}

              {loan.parentLoanId && (
                <Badge variant="outline" className="text-muted-foreground">
                  <GitBranchIcon className="size-3 shrink-0" />
                  <span>Refinanciación</span>
                </Badge>
              )}
            </div>

            {/* Balances & progress bar (or open-ended interest breakdown) */}
            <div className="flex flex-col gap-2.5 rounded-xl border bg-muted/20 p-4 sm:p-5 md:gap-2 md:p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-muted-foreground md:text-xs">
                  {openEndedBreakdown
                    ? 'Saldo pendiente total'
                    : 'Saldo pendiente'}
                </span>
                <span className="text-2xl font-bold tabular-nums md:text-lg md:font-semibold">
                  {formatCurrency(loan.totals.remainingTotal)}
                </span>
              </div>

              {openEndedBreakdown ? (
                <dl className="grid grid-cols-1 gap-2 border-t border-border/60 pt-2.5 text-sm md:gap-1.5 md:pt-2 md:text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Capital vivo</dt>
                    <dd className="font-medium text-foreground tabular-nums">
                      {formatCurrency(openEndedBreakdown.capitalAlive)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">
                      Intereses pendientes
                    </dt>
                    <dd
                      className={`font-medium tabular-nums ${
                        openEndedBreakdown.pendingInterest > 0
                          ? loan.isOverdue
                            ? 'text-destructive'
                            : 'text-amber-700 dark:text-amber-400'
                          : 'text-muted-foreground'
                      }`}
                    >
                      {formatCurrency(openEndedBreakdown.pendingInterest)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Ganancia cobrada</dt>
                    <dd className="font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                      {formatCurrency(openEndedBreakdown.collectedInterest)}
                    </dd>
                  </div>
                </dl>
              ) : (
                <>
                  <div
                    role="progressbar"
                    aria-label="Progreso de recuperación del préstamo"
                    aria-valuenow={loan.totals.progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className={`h-full rounded-full transition-all ${
                        loan.effectiveStatus === 'OVERDUE'
                          ? 'bg-destructive'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${loan.totals.progressPercent}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm text-muted-foreground tabular-nums md:text-[11px]">
                    <span>
                      Recuperado: {formatCurrency(loan.totals.totalPaid)} (
                      {loan.totals.progressPercent}%)
                    </span>
                    <span>Total: {formatCurrency(loan.totals.totalDue)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Next installment or Open-ended strip */}
            {loan.status === 'ACTIVE' &&
              (loan.interestModel === 'OPEN_ENDED' ? (
                openEndedWithInterest ? (
                  <div
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-3 text-sm md:px-3 md:py-2 md:text-xs ${
                      loan.isOverdue
                        ? 'border-red-500/30 bg-red-500/5 dark:bg-red-950/35'
                        : 'border-amber-500/25 bg-amber-500/5 dark:bg-amber-950/30'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="text-xs text-muted-foreground md:text-[11px]">
                        {loan.isOverdue
                          ? `Interés mensual (${loan.interestRate}%) vencido`
                          : `Próximo interés (${loan.interestRate}% / mes)`}
                      </span>
                      <span className="font-medium">
                        {loan.nextInterestDueDate
                          ? formatIsoDateDisplay(loan.nextInterestDueDate)
                          : 'Sin fecha'}
                      </span>
                    </div>
                    <span
                      className={`text-base font-semibold tabular-nums md:text-xs ${
                        loan.isOverdue ? 'text-destructive' : ''
                      }`}
                    >
                      {formatCurrency(openEndedMonthlyInterestDue ?? 0)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-lg border border-sky-500/20 bg-sky-500/5 px-3.5 py-3 text-sm md:px-3 md:py-2 md:text-xs dark:bg-sky-950/30">
                    <span className="flex items-center gap-1.5 font-medium text-sky-700 dark:text-sky-300">
                      <InfinityIcon className="size-4 md:size-3.5" />
                      Sin plazo fijo · 0% interés
                    </span>
                    <span className="text-muted-foreground">
                      {appliedPaymentsCount}{' '}
                      {appliedPaymentsCount === 1 ? 'abono' : 'abonos'}
                    </span>
                  </div>
                )
              ) : (
                loan.nextInstallment && (
                  <div
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-3 text-sm md:px-3 md:py-2 md:text-xs ${
                      loan.isOverdue
                        ? 'border-destructive/30 bg-destructive/5'
                        : 'bg-muted/30'
                    }`}
                  >
                    <div className="flex flex-col">
                      <span className="text-xs text-muted-foreground md:text-[11px]">
                        {loan.isOverdue
                          ? `Cuota #${loan.nextInstallment.installmentNumber} vencida`
                          : `Próxima cuota #${loan.nextInstallment.installmentNumber}`}
                      </span>
                      <span className="font-medium">
                        {formatIsoDateDisplay(loan.nextInstallment.dueDate)}
                      </span>
                    </div>
                    <span
                      className={`text-base font-semibold tabular-nums md:text-xs ${
                        loan.isOverdue ? 'text-destructive' : ''
                      }`}
                    >
                      {formatCurrency(nextInstallmentRemaining ?? 0)}
                    </span>
                  </div>
                )
              ))}
          </CardContent>
        </div>

        <CardFooter className="mt-4 flex flex-wrap items-center gap-2">
          {loan.status === 'ACTIVE' ? (
            <Button
              type="button"
              size="sm"
              className="flex-1"
              onClick={() => onRegisterPayment(loan)}
            >
              <HandCoinsIcon className="size-3.5" />
              <span>Abonar</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="flex-1"
              onClick={() => onViewDetail(loan)}
            >
              <ListChecksIcon className="size-3.5" />
              <span>Ver historial</span>
            </Button>
          )}

          {whatsappUrl && loan.status === 'ACTIVE' && (
            <Button
              variant="outline"
              size="sm"
              className="border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300"
              nativeButton={false}
              render={
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
              title={
                loan.isViaIntermediary
                  ? `Enviar recordatorio por WhatsApp a ${loan.guarantorContact?.name}`
                  : `Enviar recordatorio por WhatsApp a ${loan.contact.name}`
              }
            >
              <MessageCircleIcon className="size-3.5" />
              <span>WhatsApp</span>
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onViewDetail(loan)}
          >
            Detalle
          </Button>
        </CardFooter>
      </Card>

      <ConfirmDialog
        open={confirmArchiveOpen}
        onOpenChange={setConfirmArchiveOpen}
        title={`¿Archivar préstamo de ${loan.contact.name}?`}
        description="El préstamo dejará de contar en tus saldos activos, pero su cronograma, historial de abonos y comprobantes se conservarán intactos."
        confirmLabel={isArchiving ? 'Archivando...' : 'Archivar préstamo'}
        cancelLabel="Cancelar"
        variant="destructive"
        isLoading={isArchiving}
        onConfirm={handleConfirmArchive}
      />
    </>
  )
}
