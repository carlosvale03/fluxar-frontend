"use client"

import type { ReactNode } from "react"
import { CreditCard, PiggyBank, TrendingUp, Wallet } from "lucide-react"

import { HelpInfo } from "@/components/ui/help-info"
import { Valor } from "@/components/ui/valor"
import { formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import type { NetWorthBreakdown } from "@/types/reports"

interface PosicaoHeaderProps {
  saldoDisponivel: string
  resultadoDoMes: string
  patrimonioTotal?: string
  patrimonioPartes?: NetWorthBreakdown
  taxaEconomia?: number | null
  economizadoNoMes?: string
  /** Slot à direita reservado ao Zimi pousado sobre a faixa de indicadores */
  slotDireita?: ReactNode
}

function separarCentavos(valorFormatado: string): { inteiro: string; centavos: string } {
  const idx = valorFormatado.lastIndexOf(",")
  if (idx === -1) return { inteiro: valorFormatado, centavos: "" }
  return {
    inteiro: valorFormatado.slice(0, idx),
    centavos: valorFormatado.slice(idx),
  }
}

/**
 * Faixa 1 da Ponte de Comando: unifica Posição (saldo disponível), resultado
 * do mês, taxa de economia e composição do patrimônio numa única leitura limpa,
 * sem cards aninhados e sem repetir o mesmo número em dois blocos separados.
 */
export function PosicaoHeader({
  saldoDisponivel,
  resultadoDoMes,
  patrimonioTotal,
  patrimonioPartes,
  taxaEconomia,
  slotDireita,
}: PosicaoHeaderProps) {
  const formatado = formatarMoeda(saldoDisponivel || "0.00")
  const { inteiro, centavos } = separarCentavos(formatado)

  const patrimonioDiferente =
    patrimonioTotal !== undefined &&
    paraCentavos(patrimonioTotal) !== paraCentavos(saldoDisponivel)

  const partes = [
    {
      rotulo: "Disponível",
      icone: Wallet,
      valor: formatarMoeda(patrimonioPartes?.available ?? saldoDisponivel ?? "0.00"),
      saida: false,
    },
    {
      rotulo: "Reservas",
      icone: PiggyBank,
      valor: formatarMoeda(patrimonioPartes?.reserves ?? "0.00"),
      saida: false,
    },
    {
      rotulo: "Investimentos",
      icone: TrendingUp,
      valor: formatarMoeda(patrimonioPartes?.investments ?? "0.00"),
      saida: false,
    },
    {
      rotulo: "Faturas em aberto",
      icone: CreditCard,
      valor: patrimonioPartes?.open_invoices ?? "0.00",
      saida: true,
    },
  ]

  return (
    <section
      aria-labelledby="titulo-posicao"
      className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-8"
    >
      <div className="min-w-0 flex-1 space-y-4 lg:max-w-[54%] xl:max-w-[58%]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <h2 id="titulo-posicao" className="label text-fg-muted">
              Posição
            </h2>
            <HelpInfo topic="TOTAL_BALANCE" />
          </div>

          <p className="display-xl text-foreground">
            {inteiro}
            {centavos && <span className="text-fg-muted">{centavos}</span>}
          </p>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-fg-secondary">
            <span>Resultado do mês</span>
            <Valor valor={resultadoDoMes || "0.00"} />
            <HelpInfo topic="NET_RESULT" />

            {typeof taxaEconomia === "number" && Number.isFinite(taxaEconomia) && (
              <>
                <span aria-hidden="true" className="text-border-strong">
                  ·
                </span>
                <span>
                  Economia de{" "}
                  <strong className="font-mono font-medium text-foreground">
                    {formatarPercentual(taxaEconomia)}
                  </strong>
                </span>
              </>
            )}

            {patrimonioDiferente && patrimonioTotal && (
              <>
                <span aria-hidden="true" className="text-border-strong">
                  ·
                </span>
                <span>
                  Patrimônio{" "}
                  <strong className="font-mono font-medium text-foreground">
                    {formatarMoeda(patrimonioTotal)}
                  </strong>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Composição do patrimônio em faixa horizontal limpa, sem cards aninhados */}
        <section
          aria-labelledby="titulo-patrimonio"
          className="space-y-2.5 border-t border-border-subtle pt-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 id="titulo-patrimonio" className="text-xs font-medium text-fg-muted">
              Patrimônio
            </h3>
            <p className="value-m text-fg-secondary">
              {formatarMoeda(patrimonioTotal ?? saldoDisponivel ?? "0.00")}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {partes.map(({ rotulo, icone: Icone, valor, saida }) => (
              <div
                key={rotulo}
                role="group"
                aria-label={rotulo}
                className="flex min-w-0 items-center gap-2.5"
              >
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-elevated text-fg-muted"
                >
                  <Icone className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <dt className="truncate text-xs text-fg-muted">{rotulo}</dt>
                  <dd className="value-m truncate text-foreground">
                    {saida ? <Valor valor={valor} direcao="saida" /> : valor}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {slotDireita && (
        <div className="flex shrink-0 items-end justify-end lg:self-end">
          {slotDireita}
        </div>
      )}
    </section>
  )
}
