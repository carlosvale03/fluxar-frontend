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

interface ModalDeDetalhesProps {
  aberto: boolean
  onFechar: () => void
  titulo: string
  descricao?: string
  icone?: React.ComponentType<{ className?: string }>
  selo?: React.ReactNode
  tamanho?: DialogSize
  acoes: React.ReactNode
  children: React.ReactNode
  className?: string
}

export function ModalDeDetalhes({
  aberto,
  onFechar,
  titulo,
  descricao,
  icone: Icone,
  selo,
  tamanho = "lg",
  acoes,
  children,
  className,
}: ModalDeDetalhesProps) {
  const tituloRef = React.useRef<HTMLHeadingElement>(null)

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

            {selo ? <div className="shrink-0 pt-0.5">{selo}</div> : null}
          </div>
        </DialogHeader>

        <div className="min-w-0 space-y-6 p-6">{children}</div>

        <DialogFooter className="gap-2 border-t border-border bg-elevated/40 px-6 py-4 sm:rounded-b-2xl">
          {acoes}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function SecaoDeDetalhes({
  titulo,
  children,
  colunas = 2,
  className,
}: {
  titulo: string
  children: React.ReactNode
  colunas?: 1 | 2
  className?: string
}) {
  const id = React.useId()

  return (
    <section aria-labelledby={id} className={cn("@container min-w-0 space-y-3", className)}>
      <div className="border-b border-border-subtle pb-2">
        <h3
          id={id}
          className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {titulo}
        </h3>
      </div>
      <dl
        className={cn(
          "grid gap-x-6 gap-y-4",
          colunas === 2 && "@min-[480px]:grid-cols-2"
        )}
      >
        {children}
      </dl>
    </section>
  )
}

export function BlocoDeDetalhes({
  titulo,
  children,
  className,
}: {
  titulo: string
  children: React.ReactNode
  className?: string
}) {
  const id = React.useId()

  return (
    <section aria-labelledby={id} className={cn("@container min-w-0 space-y-3", className)}>
      <div className="border-b border-border-subtle pb-2">
        <h3
          id={id}
          className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
        >
          {titulo}
        </h3>
      </div>
      {children}
    </section>
  )
}

export function Detalhe({
  rotulo,
  valor,
  icone: Icone,
  quandoVazio,
  larguraCheia,
  rotuloOculto,
}: {
  rotulo: string
  valor?: React.ReactNode
  icone?: React.ComponentType<{ className?: string }>
  quandoVazio?: string
  larguraCheia?: boolean
  rotuloOculto?: boolean
}) {
  const vazio = valor === null || valor === undefined || valor === ""
  if (vazio && !quandoVazio) return null

  return (
    <div
      className={cn(
        "relative min-w-0 space-y-1",
        larguraCheia && "@min-[480px]:col-span-2"
      )}
    >
      <dt
        className={cn(
          rotuloOculto
            ? "sr-only"
            : "text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
        )}
      >
        {rotulo}
      </dt>
      <dd
        className={cn(
          "flex items-start gap-2 text-sm text-foreground",
          vazio && "italic text-fg-muted"
        )}
      >
        {Icone && !vazio ? (
          <Icone className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        ) : null}
        <span className="min-w-0 break-words">{vazio ? quandoVazio : valor}</span>
      </dd>
    </div>
  )
}
