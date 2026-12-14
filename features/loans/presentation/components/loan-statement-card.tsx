import type { Ref } from 'react'

import {
  buildLoanStatementData,
  type LoanStatementLoanInput,
  type LoanStatementStatusTone,
} from '@/features/loans/domain/loan-statement'
import { AldiaLogo } from '@/shared/components/aldia-logo'

export interface LoanStatementCardProps {
  loan: LoanStatementLoanInput
  generatedAt?: Date
  fluid?: boolean
  ref?: Ref<HTMLDivElement>
}

const FONT_STACK =
  'var(--font-geist-sans), -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'

const STATUS_BADGE_STYLES: Record<
  LoanStatementStatusTone,
  { backgroundColor: string; borderColor: string; color: string }
> = {
  emerald: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    color: '#047857',
  },
  amber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    color: '#B45309',
  },
  slate: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
    color: '#475569',
  },
}

/**
 * Pure, self-contained vertical account statement card (`390px` wide) designed
 * for WhatsApp sharing via `html-to-image`. Uses explicit hex colors so the
 * exported PNG stays crisp and light-themed regardless of system dark mode.
 */
export function LoanStatementCard({
  loan,
  generatedAt,
  fluid = false,
  ref,
}: LoanStatementCardProps) {
  const statement = buildLoanStatementData(loan, generatedAt)
  const { financialSection, statusBadge } = statement
  const badgeStyle = STATUS_BADGE_STYLES[statusBadge.tone]

  return (
    <div
      ref={ref}
      data-testid="loan-statement-card"
      style={{
        width: fluid ? '100%' : '390px',
        maxWidth: '390px',
        margin: fluid ? '0 auto' : undefined,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        fontFamily: FONT_STACK,
        borderRadius: '20px',
        border: '1px solid #E2E8F0',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* Brand header */}
      <div
        style={{
          backgroundColor: '#059669',
          color: '#FFFFFF',
          padding: '18px 20px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              backgroundColor: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '2px',
              flexShrink: 0,
            }}
          >
            <AldiaLogo style={{ width: '28px', height: '28px' }} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
            <span
              style={{
                fontSize: '18px',
                fontWeight: 700,
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
              }}
            >
              aldia
            </span>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 600,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#D1FAE5',
              }}
            >
              Estado de cuenta
            </span>
          </div>
        </div>

        <div
          style={{
            textAlign: 'right',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
          }}
        >
          <span
            style={{
              fontSize: '10px',
              fontWeight: 500,
              color: '#D1FAE5',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            Corte (Colombia)
          </span>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              color: '#FFFFFF',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {statement.cutoffDateTimeFormatted}
          </span>
        </div>
      </div>

      {/* Main body */}
      <div
        style={{
          padding: '18px 20px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        {/* Debtor & Loan Metadata */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 500,
                color: '#64748B',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              Titular del préstamo
            </span>
            <span
              style={{
                fontSize: '18px',
                fontWeight: 700,
                color: '#0F172A',
                lineHeight: 1.25,
                wordBreak: 'break-word',
              }}
            >
              {statement.debtorName}
            </span>
            {statement.intermediaryName && (
              <span
                style={{
                  display: 'inline-flex',
                  alignSelf: 'flex-start',
                  marginTop: '2px',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#92400E',
                  backgroundColor: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  borderRadius: '999px',
                  padding: '2px 9px',
                }}
              >
                Intermediario: {statement.intermediaryName}
              </span>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '8px',
              paddingTop: '8px',
              borderTop: '1px solid #F1F5F9',
            }}
          >
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}
            >
              <span style={{ fontSize: '11px', color: '#64748B' }}>
                Modalidad
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#1E293B',
                }}
              >
                {statement.modalityLabel}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                textAlign: 'right',
              }}
            >
              <span style={{ fontSize: '11px', color: '#64748B' }}>
                Tasa de interés
              </span>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 600,
                  color: '#1E293B',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {statement.interestRateLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Financial summary block */}
        {financialSection.variant === 'OPEN_ENDED_INTEREST' ? (
          <div
            style={{
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '14px',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#64748B',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                Saldo pendiente total
              </span>
              <span
                style={{
                  fontSize: '26px',
                  fontWeight: 700,
                  color: '#0F172A',
                  letterSpacing: '-0.02em',
                  fontVariantNumeric: 'tabular-nums',
                  lineHeight: 1.15,
                }}
              >
                {financialSection.remainingTotalFormatted}
              </span>
            </div>

            <dl
              style={{
                margin: 0,
                paddingTop: '10px',
                borderTop: '1px solid #E2E8F0',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
                fontSize: '13px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <dt style={{ color: '#475569' }}>Capital vivo</dt>
                <dd
                  style={{
                    margin: 0,
                    fontWeight: 600,
                    color: '#0F172A',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {financialSection.capitalAliveFormatted}
                </dd>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <dt style={{ color: '#475569' }}>Intereses pendientes</dt>
                <dd
                  style={{
                    margin: 0,
                    fontWeight: 600,
                    color: financialSection.hasPendingInterest
                      ? financialSection.isOverdue
                        ? '#DC2626'
                        : '#B45309'
                      : '#64748B',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {financialSection.pendingInterestFormatted}
                </dd>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <dt style={{ color: '#475569' }}>Ganancia cobrada</dt>
                <dd
                  style={{
                    margin: 0,
                    fontWeight: 600,
                    color: '#059669',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {financialSection.collectedInterestFormatted}
                </dd>
              </div>
            </dl>

            {financialSection.nextInterestDateFormatted &&
              financialSection.nextInterestAmountFormatted && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    borderRadius: '10px',
                    padding: '9px 12px',
                    backgroundColor: financialSection.isOverdue
                      ? '#FEF2F2'
                      : '#ECFDF5',
                    border: `1px solid ${
                      financialSection.isOverdue ? '#FECACA' : '#A7F3D0'
                    }`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '11px',
                        color: financialSection.isOverdue
                          ? '#991B1B'
                          : '#065F46',
                      }}
                    >
                      {financialSection.isOverdue
                        ? 'Interés mensual vencido'
                        : 'Próximo interés'}
                    </span>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: '#0F172A',
                      }}
                    >
                      {financialSection.nextInterestDateFormatted}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '14px',
                      fontWeight: 700,
                      color: financialSection.isOverdue ? '#DC2626' : '#047857',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {financialSection.nextInterestAmountFormatted}
                  </span>
                </div>
              )}
          </div>
        ) : (
          <div
            style={{
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: '14px',
              padding: '14px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#64748B',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                Saldo pendiente
              </span>
              <span
                style={{
                  fontSize: '26px',
                  fontWeight: 700,
                  color: '#0F172A',
                  letterSpacing: '-0.02em',
                  fontVariantNumeric: 'tabular-nums',
                  lineHeight: 1.15,
                }}
              >
                {financialSection.remainingTotalFormatted}
              </span>
            </div>

            <dl
              style={{
                margin: 0,
                paddingTop: '10px',
                borderTop: '1px solid #E2E8F0',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px',
              }}
            >
              <div
                style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}
              >
                <dt style={{ fontSize: '11px', color: '#64748B' }}>
                  Monto inicial
                </dt>
                <dd
                  style={{
                    margin: 0,
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#0F172A',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {financialSection.initialAmountFormatted}
                </dd>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                  textAlign: 'right',
                }}
              >
                <dt style={{ fontSize: '11px', color: '#64748B' }}>
                  Total abonado
                </dt>
                <dd
                  style={{
                    margin: 0,
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#059669',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {financialSection.totalPaidFormatted}
                </dd>
              </div>
            </dl>

            {/* Progress bar & installment progress */}
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '11px',
                  color: '#475569',
                }}
              >
                <span style={{ fontWeight: 500 }}>
                  {financialSection.installmentsProgressLabel}
                </span>
                <span
                  style={{
                    fontWeight: 700,
                    color: financialSection.isOverdue ? '#DC2626' : '#059669',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {financialSection.progressPercent}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Progreso del préstamo"
                aria-valuenow={financialSection.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{
                  height: '8px',
                  width: '100%',
                  borderRadius: '999px',
                  backgroundColor: '#E2E8F0',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${financialSection.progressPercent}%`,
                    borderRadius: '999px',
                    backgroundColor: financialSection.isOverdue
                      ? '#DC2626'
                      : '#059669',
                  }}
                />
              </div>

              {financialSection.showTotalDue && (
                <span
                  style={{
                    fontSize: '11px',
                    color: '#64748B',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  Total pactado (capital + intereses):{' '}
                  {financialSection.totalDueFormatted}
                </span>
              )}
            </div>

            {financialSection.nextInstallmentLabel &&
              financialSection.nextInstallmentDateFormatted &&
              financialSection.nextInstallmentAmountFormatted && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    borderRadius: '10px',
                    padding: '9px 12px',
                    backgroundColor: financialSection.isOverdue
                      ? '#FEF2F2'
                      : '#FFFFFF',
                    border: `1px solid ${
                      financialSection.isOverdue ? '#FECACA' : '#E2E8F0'
                    }`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1px',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '11px',
                        color: financialSection.isOverdue
                          ? '#991B1B'
                          : '#64748B',
                      }}
                    >
                      {financialSection.nextInstallmentLabel}
                    </span>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: '#0F172A',
                      }}
                    >
                      {financialSection.nextInstallmentDateFormatted}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '14px',
                      fontWeight: 700,
                      color: financialSection.isOverdue ? '#DC2626' : '#0F172A',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {financialSection.nextInstallmentAmountFormatted}
                  </span>
                </div>
              )}
          </div>
        )}

        {/* Recent movements */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span
              style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#0F172A',
                letterSpacing: '-0.01em',
              }}
            >
              Últimos movimientos
            </span>
            <span
              style={{
                fontSize: '11px',
                color: '#64748B',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              Desembolso: {statement.disbursementDateFormatted}
            </span>
          </div>

          {statement.recentMovements.length === 0 ? (
            <div
              style={{
                border: '1px dashed #CBD5E1',
                borderRadius: '10px',
                padding: '12px',
                textAlign: 'center',
                fontSize: '12px',
                color: '#64748B',
              }}
            >
              Aún no se registran abonos en este préstamo.
            </div>
          ) : (
            <div
              style={{
                border: '1px solid #E2E8F0',
                borderRadius: '12px',
                overflow: 'hidden',
              }}
            >
              {statement.recentMovements.map((movement, index) => (
                <div
                  key={movement.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '9px 12px',
                    borderTop: index === 0 ? 'none' : '1px solid #F1F5F9',
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1px',
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: '#0F172A',
                      }}
                    >
                      {movement.typeLabel}
                    </span>
                    <span
                      style={{
                        fontSize: '11px',
                        color: '#64748B',
                      }}
                    >
                      {movement.dateFormatted}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 700,
                      color: '#059669',
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {movement.amountFormatted}
                  </span>
                </div>
              ))}

              {statement.hiddenMovementsCount > 0 && (
                <div
                  style={{
                    borderTop: '1px solid #F1F5F9',
                    backgroundColor: '#F8FAFC',
                    padding: '7px 12px',
                    textAlign: 'center',
                    fontSize: '11px',
                    fontWeight: 600,
                    color: '#475569',
                  }}
                >
                  + {statement.hiddenMovementsCount}{' '}
                  {statement.hiddenMovementsCount === 1
                    ? 'movimiento anterior'
                    : 'movimientos anteriores'}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Receipt footer */}
        <div
          style={{
            borderTop: '1px solid #E2E8F0',
            paddingTop: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '11px',
              lineHeight: 1.4,
              color: '#64748B',
              flex: 1,
            }}
          >
            {statement.footerMessage}
          </p>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              flexShrink: 0,
              borderRadius: '999px',
              border: `1px solid ${badgeStyle.borderColor}`,
              backgroundColor: badgeStyle.backgroundColor,
              color: badgeStyle.color,
              fontSize: '11px',
              fontWeight: 700,
              padding: '4px 10px',
              whiteSpace: 'nowrap',
            }}
          >
            {statusBadge.label}
          </span>
        </div>
      </div>
    </div>
  )
}
