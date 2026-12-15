'use client'

import * as React from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'

function ResponsiveModal({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="responsive-modal" {...props} />
}

function ResponsiveModalTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return (
    <DialogPrimitive.Trigger data-slot="responsive-modal-trigger" {...props} />
  )
}

function ResponsiveModalClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="responsive-modal-close" {...props} />
}

function ResponsiveModalOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="responsive-modal-overlay"
      className={cn(
        'fixed inset-0 z-50 bg-black/50 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs',
        className
      )}
      {...props}
    />
  )
}

function ResponsiveModalContent({
  className,
  children,
  desktopVariant = 'dialog',
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  desktopVariant?: 'dialog' | 'sheet'
  showCloseButton?: boolean
}) {
  return (
    <DialogPrimitive.Portal>
      <ResponsiveModalOverlay />
      <DialogPrimitive.Popup
        data-slot="responsive-modal-content"
        data-desktop-variant={desktopVariant}
        className={cn(
          // Mobile (< md): Bottom Sheet anchored to bottom edge with safe area inset
          'fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t bg-popover pb-[env(safe-area-inset-bottom)] text-sm text-popover-foreground shadow-xl transition duration-200 ease-out data-ending-style:translate-y-8 data-ending-style:opacity-0 data-starting-style:translate-y-8 data-starting-style:opacity-0',
          // Desktop (md+): Centered dialog by default, or right-side sheet when requested
          desktopVariant === 'dialog' &&
            'md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:max-h-[90vh] md:w-[calc(100%-2rem)] md:max-w-lg md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:border md:pb-0 md:data-ending-style:translate-y-0 md:data-ending-style:scale-95 md:data-starting-style:translate-y-0 md:data-starting-style:scale-95',
          desktopVariant === 'sheet' &&
            'md:inset-y-0 md:right-0 md:bottom-0 md:left-auto md:h-full md:max-h-none md:w-full md:max-w-lg md:rounded-none md:border-t-0 md:border-l md:pb-0 md:data-ending-style:translate-x-10 md:data-ending-style:translate-y-0 md:data-starting-style:translate-x-10 md:data-starting-style:translate-y-0',
          className
        )}
        {...props}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-3 mb-1 h-1.5 w-12 shrink-0 rounded-full bg-muted md:hidden"
        />
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="responsive-modal-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 right-2 md:top-3 md:right-3"
                size="icon-sm"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Cerrar</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

function ResponsiveModalHeader({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="responsive-modal-header"
      className={cn(
        'flex shrink-0 flex-col gap-1 px-4 pt-2 pb-3 pr-12 sm:px-5 md:px-6 md:pt-5 md:pb-3 md:pr-10',
        className
      )}
      {...props}
    />
  )
}

function ResponsiveModalBody({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="responsive-modal-body"
      className={cn(
        'min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pb-4 sm:px-5 md:px-6 md:pb-5',
        className
      )}
      {...props}
    />
  )
}

function ResponsiveModalFooter({
  className,
  ...props
}: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="responsive-modal-footer"
      className={cn(
        'mt-auto flex shrink-0 flex-col-reverse gap-2 border-t bg-popover/95 px-4 py-3 sm:flex-row sm:justify-end sm:px-5 md:px-6 md:py-4',
        className
      )}
      {...props}
    />
  )
}

function ResponsiveModalTitle({
  className,
  ...props
}: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="responsive-modal-title"
      className={cn(
        'font-heading text-lg font-semibold text-foreground md:text-base',
        className
      )}
      {...props}
    />
  )
}

function ResponsiveModalDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="responsive-modal-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  ResponsiveModal,
  ResponsiveModalTrigger,
  ResponsiveModalClose,
  ResponsiveModalOverlay,
  ResponsiveModalContent,
  ResponsiveModalHeader,
  ResponsiveModalBody,
  ResponsiveModalFooter,
  ResponsiveModalTitle,
  ResponsiveModalDescription,
}
