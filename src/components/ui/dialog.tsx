"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-[var(--az-scrim)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DIALOG_SIZES = {
  sm: "max-w-lg",
  md: "max-w-2xl",
  lg: "max-w-4xl",
  xl: "max-w-6xl",
  "2xl": "max-w-[1440px]",
  full: "max-w-[95vw]",
} as const

export type DialogSize = keyof typeof DIALOG_SIZES

export type DialogLayout = "auto" | "formulario"

const DIALOG_LAYOUTS: Record<DialogLayout, string> = {
  auto: "grid grid-cols-1 gap-4 overflow-y-auto overflow-x-hidden",
  formulario: "grid grid-cols-1 gap-0 overflow-x-clip max-sm:min-h-dvh max-sm:w-full max-sm:max-w-none max-sm:rounded-none",
}

const DIALOG_POSICOES: Record<DialogLayout, string> = {
  auto: "fixed left-[50%] top-[50%] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]",
  formulario: "relative w-full",
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    size?: DialogSize
    layout?: DialogLayout
    semFechar?: boolean
  }
>(({ className, children, size = "sm", layout = "auto", semFechar = false, onPointerDownOutside, ...props }, ref) => {
  const overlayRef = React.useRef<HTMLDivElement>(null)

  const painel = (
    <DialogPrimitive.Content
      ref={ref}
      onPointerDownOutside={(evento) => {
        const overlay = overlayRef.current
        if (overlay && evento.detail.originalEvent.clientX > overlay.clientWidth) {
          evento.preventDefault()
          return
        }
        onPointerDownOutside?.(evento)
      }}
      className={cn(
        "z-50 min-w-0 border border-border-strong bg-popover p-6 text-popover-foreground shadow-[var(--shadow-card)] duration-slow data-[state=closed]:duration-exit data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:rounded-2xl",
        DIALOG_POSICOES[layout],
        DIALOG_LAYOUTS[layout],
        DIALOG_SIZES[size],
        className
      )}
      {...props}
    >
      {children}
      {semFechar ? null : (
        <DialogPrimitive.Close className="absolute right-4 top-4 flex size-8 cursor-pointer items-center justify-center rounded-md border border-outflow/30 text-outflow/85 transition-colors duration-fast hover:border-outflow/55 hover:bg-outflow/15 hover:text-outflow focus:outline-none focus-visible:ring-2 focus-visible:ring-outflow/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none">
          <X className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Fechar</span>
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  )

  if (layout !== "formulario") {
    return (
      <DialogPortal>
        <DialogOverlay />
        {painel}
      </DialogPortal>
    )
  }

  return (
    <DialogPortal>
      <DialogOverlay ref={overlayRef} className="overflow-y-auto">
        <div className="flex min-h-full w-full items-start justify-center px-4 py-6 sm:items-center sm:py-10 max-sm:p-0">
          {painel}
        </div>
      </DialogOverlay>
    </DialogPortal>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex min-w-0 flex-col space-y-1.5 pr-10 text-center sm:text-left",
      className
    )}
    {...props}
  />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex min-w-0 flex-col-reverse gap-2 sm:flex-row sm:justify-end",
      className
    )}
    {...props}
  />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("display-m", className)}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
