"use client"

import type { ReactNode } from "react"
import { ArrowDownRight, ArrowUpRight, Clock, CreditCard } from "lucide-react"

import { HelpInfo } from "@/components/ui/help-info"
import { Valor } from "@/components/ui/valor"
import { HelpTopic } from "@/constants/help-texts"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"

interface MicroBarraProps {
  percentual: number
  cor: "inflow" | "outflow" | "warn" | "gold"
}

function MicroBarra({ percentual, cor }: MicroBarraProps) {
  const clamped = Math.max(0, Math.min(100, percentual))
  const corClasse = {
    inflow: "bg-inflow",
    outflow: "bg-outflow",
    warn: "bg-warn",
    gold: "bg-gold",
  }[cor]

  return (
    <div
      aria-hidden="true"
      className="h-1.5 w-full overflow-hidden rounded-full bg-elevated"
    >
      <div
        className={cn("h-full rounded-full transition-transform duration-base ease-az-out origin-left", corClasse)}
        style={{ transform: `scaleX(${clamped / 100})` }}
      />
    </div>
  )
}

interface IndicadorProps {
  titulo: string
  icone: ReactNode
  children: ReactNode
  apoio?: string
  ajuda?: HelpTopic
  barra?: {
    percentual: number
    cor: "inflow" | "outflow" | "warn" | "gold"
  }
}

/**
 * Indicador estático da Faixa 2 (DESIGN.md §7): sem hover nem seta,
 * com micro-barra contextual quando há base real para comparar.
 */
function Indicador({ titulo, icone, children, apoio, ajuda, barra }: IndicadorProps) {
  return (
    <div
      role="group"
      aria-label={titulo}
      className="flex min-w-0 flex-col justify-between gap-3 bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[13px] font-medium text-fg-secondary">{titulo}</span>
          {ajuda && <HelpInfo topic={ajuda} />}
        </div>
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-elevated text-fg-muted"
        >
          {icone}
        </span>
      </div>

      <p className="value-l truncate text-foreground">{children}</p>

      <div className="space-y-1.5">
        {barra && <MicroBarra percentual={barra.percentual} cor={barra.cor} />}
        {apoio && <p className="truncate text-[13px] text-fg-muted">{apoio}</p>}
      </div>
    </div>
  )
}

interface DashboardKPIsProps {
  data: {
    // CONTRATO-16: valores em texto ("1234.56")
    monthly_income: string
    monthly_expense: string
    total_current_invoices: string
    payable?: string
    total_credit_limit?: string
  }
}

/**
 * Faixa 2 da Ponte de Comando: os 4 indicadores principais do mês.
 * A borda superior direita serve de poleiro natural para o Zimi.
 */
export function DashboardKPIs({ data }: DashboardKPIsProps) {
  const entradas = paraCentavos(data?.monthly_income ?? "0.00")
  const saidas = paraCentavos(data?.monthly_expense ?? "0.00")
  const aPagar = paraCentavos(data?.payable ?? "0.00")
  const faturas = paraCentavos(data?.total_current_invoices ?? "0.00")
  const limiteTotal = paraCentavos(data?.total_credit_limit ?? "0.00")

  const totalFluxo = entradas + saidas
  const proporcaoEntradas = totalFluxo > 0 ? Math.round((entradas / totalFluxo) * 100) : 0
  const comprometido = entradas > 0 ? Math.round((saidas / entradas) * 100) : 0
  const usoLimite = limiteTotal > 0 ? Math.round((faturas / limiteTotal) * 100) : 0

  const corSaida: "outflow" | "warn" | "inflow" =
    comprometido >= 90 ? "outflow" : comprometido >= 70 ? "warn" : "inflow"

  const corFatura: "outflow" | "warn" | "gold" =
    usoLimite >= 85 ? "outflow" : usoLimite >= 60 ? "warn" : "gold"

  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border-subtle bg-border-subtle bg-[image:linear-gradient(90deg,transparent,var(--az-sheen),transparent)] bg-[length:100%_1px] bg-no-repeat sm:grid-cols-2 lg:grid-cols-4">
      <Indicador
        titulo="Entradas do mês"
        icone={<ArrowUpRight className="h-4 w-4 text-inflow" />}
        apoio={entradas > 0 ? `${proporcaoEntradas}% do fluxo do mês` : "Recebido no período"}
        barra={totalFluxo > 0 ? { percentual: proporcaoEntradas, cor: "inflow" } : undefined}
      >
        <Valor valor={data?.monthly_income ?? "0.00"} direcao="entrada" tamanho="l" />
      </Indicador>

      <Indicador
        titulo="Saídas do mês"
        icone={<ArrowDownRight className="h-4 w-4 text-outflow" />}
        apoio={
          entradas > 0
            ? `${comprometido}% das entradas comprometidas`
            : "Saídas registradas no mês"
        }
        barra={entradas > 0 ? { percentual: Math.min(comprometido, 100), cor: corSaida } : undefined}
      >
        <Valor valor={data?.monthly_expense ?? "0.00"} direcao="saida" tamanho="l" />
      </Indicador>

      {/* REL-04: saídas pendentes, à parte das saídas do mês */}
      <Indicador
        titulo="A pagar"
        icone={<Clock className="h-4 w-4 text-fg-muted" />}
        apoio={aPagar > 0 ? "Saídas pendentes no período" : "Nenhuma pendência no mês"}
      >
        {formatarMoeda(data?.payable ?? "0.00")}
      </Indicador>

      {/* REL-18: valor em aberto das faturas que vencem no mês */}
      <Indicador
        titulo="Faturas do mês"
        icone={<CreditCard className="h-4 w-4 text-fg-muted" />}
        apoio={
          limiteTotal > 0
            ? `${usoLimite}% do limite de ${formatarMoeda(data?.total_credit_limit ?? "0.00")}`
            : "Em aberto, com vencimento no mês"
        }
        barra={limiteTotal > 0 ? { percentual: Math.min(usoLimite, 100), cor: corFatura } : undefined}
      >
        {formatarMoeda(data?.total_current_invoices ?? "0.00")}
      </Indicador>
    </div>
  )
}
