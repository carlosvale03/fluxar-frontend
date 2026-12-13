"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowRight, LucideIcon } from "lucide-react"
import { Zimi } from "@/components/brand/zimi"
import { cn } from "@/lib/utils"

interface ChartEmptyStateProps {
  type: "bar" | "pie" | "area"
  title?: string
  description?: string
  icon?: LucideIcon
  className?: string
  height?: number | string
  // AZ-34: todo estado vazio tem uma ação. Sem ela, o link leva ao Diário de
  // Bordo, onde os lançamentos são registrados
  acao?: ReactNode
  /** Na Ponte de Comando o Zimi já fica pousado no topo; desligar evita repetição */
  mostrarZimi?: boolean
}

// Ação padrão dos gráficos vazios
export function AcaoDoDiario() {
  return (
    <Link
      href="/transacoes"
      className="inline-flex items-center gap-1 text-sm font-medium text-fg-secondary transition-colors duration-fast hover:text-foreground"
    >
      Abrir o Diário de Bordo <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  )
}

export function ChartEmptyState({
  type,
  title = "Nada registrado neste período.",
  description = "Os lançamentos do período aparecem aqui.",
  icon: Icone,
  className,
  height = 250,
  acao = <AcaoDoDiario />,
  mostrarZimi = true,
}: ChartEmptyStateProps) {
  return (
    <div
      className={cn(
        "relative flex w-full flex-col items-center justify-center overflow-hidden rounded-lg p-6 text-center",
        className,
      )}
      style={{ height: typeof height === "number" ? `${height}px` : height, minHeight: "220px" }}
    >
      {/* Silhueta leve de fundo sem biblioteca externa */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.07]"
      >
        {type === "bar" && (
          <svg viewBox="0 0 320 140" className="h-full w-full max-w-md px-6 text-foreground" fill="currentColor">
            {[42, 74, 52, 96, 38, 66, 48, 82].map((h, i) => (
              <rect key={i} x={16 + i * 38} y={130 - h} width="22" height={h} rx="4" />
            ))}
          </svg>
        )}
        {type === "pie" && (
          <svg viewBox="0 0 160 160" className="h-44 w-44 text-foreground" fill="none" stroke="currentColor">
            <circle cx="80" cy="80" r="54" strokeWidth="18" strokeDasharray="110 12 80 12 65 12 45 12" />
          </svg>
        )}
        {type === "area" && (
          <svg viewBox="0 0 320 140" className="h-full w-full max-w-md text-foreground">
            <path
              d="M0 110 C50 80, 90 100, 140 60 C190 25, 240 75, 320 40 L320 140 L0 140 Z"
              fill="currentColor"
            />
          </svg>
        )}
      </div>

      <div className="relative z-10 flex max-w-xs flex-col items-center gap-2">
        {mostrarZimi ? (
          <Zimi estado="analisando" tamanho={56} />
        ) : (
          Icone && (
            <span
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-elevated text-fg-muted"
            >
              <Icone className="h-5 w-5" />
            </span>
          )
        )}
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="text-xs leading-relaxed text-fg-secondary">{description}</p>
        {acao && <div className="pt-1">{acao}</div>}
      </div>
    </div>
  )
}
