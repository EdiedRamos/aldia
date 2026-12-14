'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { toBlob } from 'html-to-image'
import { CopyIcon, LoaderCircleIcon, Share2Icon } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { EnrichedLoan } from '@/features/loans/application/get-loans-board.use-case'
import { buildLoanStatementFileName } from '@/features/loans/domain/loan-statement'
import { LoanStatementCard } from '@/features/loans/presentation/components/loan-statement-card'
import { triggerSafeFileDownload } from '@/lib/utils/safe-download'

export type StatementShareMethod = 'share' | 'copy' | 'download'

export interface LoanStatementModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  loan: EnrichedLoan | null
  onShared?: (method: StatementShareMethod) => void
}

export interface ShareStatementButtonProps {
  loan: EnrichedLoan
  label?: string
  variant?: React.ComponentProps<typeof Button>['variant']
  size?: React.ComponentProps<typeof Button>['size']
  className?: string
  onShared?: (method: StatementShareMethod) => void
}

function getErrorName(error: unknown): string {
  if (error instanceof DOMException || error instanceof Error) {
    return error.name
  }
  return ''
}

function isAbortError(error: unknown): boolean {
  return getErrorName(error) === 'AbortError'
}

function isShareUnsupportedError(error: unknown): boolean {
  const name = getErrorName(error)
  return name === 'NotAllowedError' || name === 'TypeError'
}

export function LoanStatementModal({
  open,
  onOpenChange,
  loan,
  onShared,
}: LoanStatementModalProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const busyRef = useRef(false)
  const [generatedAt, setGeneratedAt] = useState<Date>(() => new Date())
  const [activeAction, setActiveAction] = useState<'share' | 'copy' | null>(
    null
  )

  const isBusy = activeAction !== null

  function handleOpenChange(nextOpen: boolean) {
    if (isBusy) {
      return
    }
    if (nextOpen) {
      setGeneratedAt(new Date())
    }
    onOpenChange(nextOpen)
  }

  function captureStatementBlob(): Promise<Blob> {
    const node = cardRef.current
    if (!node) {
      return Promise.reject(new Error('Statement card node is not mounted'))
    }

    return toBlob(node, {
      pixelRatio: 3,
      backgroundColor: '#ffffff',
      cacheBust: false,
      width: 390,
    }).then((blob) => {
      if (!blob) {
        throw new Error('Empty PNG blob returned by html-to-image')
      }
      return blob
    })
  }

  async function handleShareStatement() {
    if (!loan || busyRef.current) {
      return
    }

    busyRef.current = true
    const captureTime = new Date()
    flushSync(() => {
      setGeneratedAt(captureTime)
      setActiveAction('share')
    })

    try {
      const blob = await captureStatementBlob()
      const fileName = buildLoanStatementFileName(
        loan.contact.name,
        captureTime
      )
      const file = new File([blob], fileName, { type: 'image/png' })
      // Pass strictly `{ files }` (no `title` or `text`) so iOS/macOS WebKit
      // sends a single PNG item to the native Share Sheet instead of duplicating it.
      const shareData: ShareData = { files: [file] }

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare(shareData)
      ) {
        try {
          await navigator.share(shareData)
          onShared?.('share')
          return
        } catch (error) {
          if (isAbortError(error)) {
            return
          }
          if (!isShareUnsupportedError(error)) {
            throw error
          }
          // Fall through to safe PNG download fallback only when Web Share is rejected by browser policy
        }
      }

      const objectUrl = URL.createObjectURL(blob)
      try {
        triggerSafeFileDownload(objectUrl, fileName)
        toast.success('Estado de cuenta descargado como imagen PNG.')
        onShared?.('download')
      } finally {
        window.setTimeout(() => {
          URL.revokeObjectURL(objectUrl)
        }, 1000)
      }
    } catch (error) {
      console.error('[LoanStatementModal] Failed to export statement:', error)
      toast.error(
        'No se pudo generar la imagen del estado de cuenta. Intenta de nuevo.'
      )
    } finally {
      busyRef.current = false
      setActiveAction(null)
    }
  }

  async function handleCopyStatement() {
    if (!loan || busyRef.current) {
      return
    }

    if (
      typeof navigator === 'undefined' ||
      typeof navigator.clipboard?.write !== 'function' ||
      typeof ClipboardItem === 'undefined'
    ) {
      toast.error(
        'Tu navegador no permite copiar imágenes directamente. Usa "Compartir" para enviarla o descargarla.'
      )
      return
    }

    busyRef.current = true
    const captureTime = new Date()
    flushSync(() => {
      setGeneratedAt(captureTime)
      setActiveAction('copy')
    })

    try {
      // Pass a Promise<Blob> synchronously inside the click gesture so iOS/macOS
      // Safari writes a single crisp `image/png` representation to the pasteboard.
      const blobPromise = captureStatementBlob()
      await navigator.clipboard.write([
        new ClipboardItem({
          'image/png': blobPromise,
        }),
      ])
      toast.success('Estado de cuenta copiado. Ya puedes pegarlo en WhatsApp.')
      onShared?.('copy')
    } catch (error) {
      console.error('[LoanStatementModal] Failed to copy statement:', error)
      toast.error(
        'No se pudo copiar la imagen al portapapeles. Intenta usar "Compartir".'
      )
    } finally {
      busyRef.current = false
      setActiveAction(null)
    }
  }

  if (!loan) {
    return null
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-h-[90dvh] sm:max-w-md"
        showCloseButton={!isBusy}
      >
        <DialogHeader>
          <DialogTitle>Estado de cuenta</DialogTitle>
          <DialogDescription>
            Vista previa para {loan.contact.name}. Compártelo desde el menú
            nativo o copia la imagen directamente.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl bg-muted/40 p-2.5">
          <LoanStatementCard loan={loan} generatedAt={generatedAt} fluid />
        </div>

        <DialogFooter className="grid grid-cols-2 gap-2 sm:flex sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={handleCopyStatement}
          >
            {activeAction === 'copy' ? (
              <LoaderCircleIcon className="size-3.5 animate-spin" />
            ) : (
              <CopyIcon className="size-3.5" />
            )}
            <span>
              {activeAction === 'copy' ? 'Copiando...' : 'Copiar imagen'}
            </span>
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={isBusy}
            onClick={handleShareStatement}
          >
            {activeAction === 'share' ? (
              <LoaderCircleIcon className="size-3.5 animate-spin" />
            ) : (
              <Share2Icon className="size-3.5" />
            )}
            <span>
              {activeAction === 'share' ? 'Generando...' : 'Compartir'}
            </span>
          </Button>
        </DialogFooter>

        {/* Off-screen fixed-width capture node (mounted only while modal is open) */}
        {open && (
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              top: 0,
              left: '-9999px',
              width: 0,
              height: 0,
              overflow: 'hidden',
              pointerEvents: 'none',
            }}
          >
            <LoanStatementCard
              ref={cardRef}
              loan={loan}
              generatedAt={generatedAt}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function ShareStatementButton({
  loan,
  label = 'Estado de cuenta',
  variant = 'outline',
  size = 'sm',
  className,
  onShared,
}: ShareStatementButtonProps) {
  const [modalOpen, setModalOpen] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        onClick={() => setModalOpen(true)}
      >
        <Share2Icon className="size-3.5" />
        <span>{label}</span>
      </Button>

      {modalOpen && (
        <LoanStatementModal
          open={modalOpen}
          onOpenChange={setModalOpen}
          loan={loan}
          onShared={onShared}
        />
      )}
    </>
  )
}
