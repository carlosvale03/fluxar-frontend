"use client"

import * as React from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  type DialogSize,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

interface ModalDeFormularioProps {
  aberto: boolean
  onFechar: () => void
  titulo: string
  descricao?: string
  icone?: React.ComponentType<{ className?: string }>
  tamanho?: DialogSize
  onSubmit?: (evento: React.FormEvent<HTMLFormElement>) => void
  semValidacaoNativa?: boolean
  acoes: React.ReactNode
  acaoNoCabecalho?: React.ReactNode
  dispensavel?: boolean
  children: React.ReactNode
  className?: string
}

export function ModalDeFormulario({
  aberto,
  onFechar,
  titulo,
  descricao,
  icone: Icone,
  tamanho = "lg",
  onSubmit,
  semValidacaoNativa = false,
  acoes,
  acaoNoCabecalho,
  dispensavel = false,
  children,
  className,
}: ModalDeFormularioProps) {
  const tituloRef = React.useRef<HTMLHeadingElement>(null)

  const miolo = (
    <>
      <div className="min-w-0 space-y-6 p-6">{children}</div>

      <DialogFooter className="gap-2 border-t border-border bg-elevated/40 px-6 py-4 sm:rounded-b-2xl">
        {acoes}
      </DialogFooter>
    </>
  )

  return (
    <Dialog open={aberto} onOpenChange={(estaAberto) => !estaAberto && onFechar()}>
      <DialogContent
        size={tamanho}
        layout="formulario"
        className={cn("bg-card p-0 text-card-foreground", className)}
        onOpenAutoFocus={(evento) => {
          evento.preventDefault()
          tituloRef.current?.focus()
        }}
        onInteractOutside={dispensavel ? undefined : (evento) => evento.preventDefault()}
      >
        <DialogHeader className="space-y-0 rounded-t-none border-b border-border bg-gradient-to-b from-elevated/70 to-card pb-5 pl-6 pr-14 pt-6 sm:rounded-t-2xl">
          <div className="flex items-start gap-3.5">
            {Icone ? (
              <span
                aria-hidden="true"
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold-line ring-1 ring-inset ring-gold/20"
              >
                <Icone className="size-5" />
              </span>
            ) : null}

            <div className="min-w-0 flex-1 space-y-1 pt-0.5">
              <DialogTitle
                ref={tituloRef}
                tabIndex={-1}
                className="display-m leading-tight text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {titulo}
              </DialogTitle>
              {descricao ? (
                <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
                  {descricao}
                </DialogDescription>
              ) : null}
            </div>

            {acaoNoCabecalho ? <div className="shrink-0">{acaoNoCabecalho}</div> : null}
          </div>
        </DialogHeader>

        {onSubmit ? (
          <form className="min-w-0" onSubmit={onSubmit} noValidate={semValidacaoNativa}>
            {miolo}
          </form>
        ) : (
          miolo
        )}
      </DialogContent>
    </Dialog>
  )
}

export function SecaoDoFormulario({
  titulo,
  descricao,
  children,
  className,
}: {
  titulo: string
  descricao?: string
  children: React.ReactNode
  className?: string
}) {
  const id = React.useId()

  return (
    <section aria-labelledby={id} className={cn("space-y-3", className)}>
      <div className="space-y-1 border-b border-border-subtle pb-2">
        <h3
          id={id}
          className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {titulo}
        </h3>
        {descricao ? <p className="text-[13px] text-muted-foreground">{descricao}</p> : null}
      </div>
      {children}
    </section>
  )
}
