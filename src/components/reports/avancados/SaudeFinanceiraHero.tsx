"use client"

import { useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Activity, ArrowRight, ChevronDown, ShieldCheck, Sparkles, Wallet } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HelpInfo } from "@/components/ui/help-info"
import { Skeleton } from "@/components/ui/skeleton"
import { ErroDoBloco } from "@/components/reports/erro-do-bloco"
import { formatarTaxa } from "@/lib/comparacoes"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { seloDaReserva, seloDoPoderDeAporte } from "@/lib/saude-financeira"
import { cn } from "@/lib/utils"
import type { DashboardReport } from "@/types/reports"

interface SaudeFinanceiraHeroProps {
  summary: DashboardReport["summary"] | null | undefined
  budgets?: DashboardReport["budgets"]
  isLoading: boolean
  hasError?: boolean
  onRetry?: () => void
}

export function SaudeFinanceiraHero({
  summary,
  budgets,
  isLoading,
  hasError,
  onRetry,
}: SaudeFinanceiraHeroProps) {
  const reduced = useReducedMotion()
  const [mostrarMemoria, setMostrarMemoria] = useState(false)

  if (hasError) {
    return <ErroDoBloco titulo="Saúde financeira" onTentarDeNovo={onRetry ?? (() => {})} />
  }

  const score = Math.max(0, Math.min(100, summary?.financial_score ?? 0))
  const breakdown = summary?.score_breakdown
  const confiancaCompleta = summary?.health_confidence === "full"

  const raio = 72
  const comprimento = Math.PI * raio
  const offset = comprimento - (score / 100) * comprimento
  const corArco =
    score >= 75 ? "var(--az-inflow)" : score >= 45 ? "var(--az-gold-line)" : "var(--az-outflow)"
  const situacaoScore =
    score >= 75 ? { rotulo: "Estável", variante: "success" as const } :
    score >= 45 ? { rotulo: "Em atenção", variante: "warning" as const } :
    { rotulo: "Vulnerável", variante: "destructive" as const }

  const seloAporte = seloDoPoderDeAporte(summary?.savings_rate)
  const seloReserva = seloDaReserva(summary?.liquidity_ratio)
  const liquidezMeses = summary?.liquidity_ratio ?? 0
  const guardadoCentavos = paraCentavos(summary?.saved_this_month ?? "0")

  // Identifica o pilar com maior perda de pontos para sugerir uma ação prática
  const pilarMaisFraco = (() => {
    if (!breakdown) {
      return { rotulo: "Definir rotas do mês", href: "/orcamentos" }
    }
    if (breakdown.budget_status === "unconfigured") {
      return { rotulo: "Definir Rotas de gasto", href: "/orcamentos" }
    }
    const perdas = [
      { perda: breakdown.liquidity_max - breakdown.liquidity_points, rotulo: "Reforçar reserva em Destinos", href: "/metas" },
      { perda: breakdown.savings_max - breakdown.savings_points, rotulo: "Revisar gastos no Diário", href: "/transacoes" },
      { perda: breakdown.budget_max - breakdown.budget_points, rotulo: "Ajustar Rotas estouradas", href: "/orcamentos" },
    ].sort((a, b) => b.perda - a.perda)
    return perdas[0].perda > 0 ? perdas[0] : { rotulo: "Aportar em um Destino", href: "/metas" }
  })()

  return (
    <section aria-label="Saúde financeira" className="space-y-4">
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-gold-line" aria-hidden="true" />
              <CardTitle>
                <h3>Saúde financeira</h3>
              </CardTitle>
              <HelpInfo topic="FINANCIAL_SCORE" />
            </div>
            <CardDescription>
              Pontuação auditável entre sobra mensal, reserva de liquidez e disciplina nas Rotas
            </CardDescription>
          </div>
          {!isLoading && summary && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={situacaoScore.variante}>{situacaoScore.rotulo}</Badge>
              {summary.health_confidence && (
                <Badge variant={confiancaCompleta ? "secondary" : "warning"}>
                  {confiancaCompleta ? "Base completa" : "Confiança parcial"}
                </Badge>
              )}
            </div>
          )}
        </CardHeader>

        <CardContent className="space-y-5 pt-2">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            {/* Gauge central auditável */}
            <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-elevated/40 p-5 lg:col-span-4">
              {isLoading ? (
                <Skeleton className="h-[140px] w-full max-w-[200px]" />
              ) : (
                <>
                  <svg viewBox="0 0 180 105" className="w-full max-w-[210px] overflow-visible" role="img" aria-label={`Índice de Rumo: ${score} de 100`}>
                    <path
                      d="M 18 92 A 72 72 0 0 1 162 92"
                      fill="none"
                      stroke="var(--az-border-strong)"
                      strokeWidth="12"
                      strokeLinecap="round"
                    />
                    <motion.path
                      d="M 18 92 A 72 72 0 0 1 162 92"
                      fill="none"
                      stroke={corArco}
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={comprimento}
                      initial={reduced ? false : { strokeDashoffset: comprimento }}
                      animate={{ strokeDashoffset: offset }}
                      transition={{ duration: reduced ? 0 : 0.7, ease: "easeOut" }}
                    />
                  </svg>
                  <div className="-mt-8 text-center">
                    <p className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-foreground">
                      {`${score}/100`}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">Índice de Rumo</p>
                  </div>
                </>
              )}
            </div>

            {/* Sobra Operacional e Liquidez (sem duplicações) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
              <div className="flex min-w-0 flex-col justify-between gap-3 rounded-lg border border-border p-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="label text-muted-foreground">Poder de aporte</span>
                      <HelpInfo topic="SAVINGS_RATE" />
                    </div>
                    {!isLoading && seloAporte && (
                      <Badge variant={seloAporte.variante} className="shrink-0 whitespace-nowrap">
                        {seloAporte.rotulo}
                      </Badge>
                    )}
                  </div>
                  {isLoading ? (
                    <Skeleton className="h-8 w-28" />
                  ) : (
                    <p className="value-l whitespace-nowrap">{formatarTaxa(summary?.savings_rate)}</p>
                  )}
                </div>
                <div className="space-y-1.5 border-t border-border pt-2.5 text-xs text-muted-foreground">
                  {summary?.operational_surplus !== undefined && (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span>Sobra operacional</span>
                      <span className="whitespace-nowrap font-mono font-medium text-foreground">
                        {formatarMoeda(summary.operational_surplus)}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <span>Guardado em reservas</span>
                    <span className={cn("whitespace-nowrap font-mono font-medium", guardadoCentavos > 0 ? "text-inflow" : "text-foreground")}>
                      {formatarMoeda(summary?.saved_this_month ?? "0")}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex min-w-0 flex-col justify-between gap-3 rounded-lg border border-border p-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="label text-muted-foreground">Reserva de emergência</span>
                      <HelpInfo topic="LIQUIDITY_RATIO" />
                    </div>
                    {!isLoading && seloReserva && (
                      <Badge variant={seloReserva.variante} className="shrink-0 whitespace-nowrap">
                        {seloReserva.rotulo}
                      </Badge>
                    )}
                  </div>
                  {isLoading ? (
                    <Skeleton className="h-8 w-32" />
                  ) : (
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <p className="value-l whitespace-nowrap">
                        {liquidezMeses.toFixed(1).replace(".", ",")} {liquidezMeses === 1 ? "mês" : "meses"}
                      </p>
                      <span className="whitespace-nowrap text-xs text-muted-foreground">
                        ({formatarMoeda(summary?.total_liquid_balance)})
                      </span>
                    </div>
                  )}
                </div>
                <div className="space-y-2 border-t border-border pt-2.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                    <motion.div
                      className="h-full rounded-full bg-info"
                      initial={reduced ? false : { width: 0 }}
                      animate={{ width: `${Math.min((liquidezMeses / 6) * 100, 100)}%` }}
                      transition={{ duration: reduced ? 0 : 0.6, ease: "easeOut" }}
                    />
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="whitespace-nowrap">Meta: 6,0 meses</span>
                    <span className="whitespace-nowrap">
                      {breakdown?.liquidity_basis === "3m_avg"
                        ? `Média 3m: ${formatarMoeda(breakdown.avg_monthly_expense)}/mês`
                        : "Base: mês atual"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Barra de transparência: abre memória de cálculo */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <button
              type="button"
              onClick={() => setMostrarMemoria((prev) => !prev)}
              aria-expanded={mostrarMemoria}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:text-foreground"
            >
              <span>Como chegamos nessa nota</span>
              <ChevronDown
                className={cn("h-3.5 w-3.5 transition-transform duration-fast", mostrarMemoria && "rotate-180")}
                aria-hidden="true"
              />
            </button>

            <Button variant="outline" size="sm" asChild>
              <Link href={pilarMaisFraco.href}>
                {pilarMaisFraco.rotulo}
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <AnimatePresence initial={false}>
            {mostrarMemoria && (
              <motion.div
                initial={reduced ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={reduced ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-elevated/40 p-4 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">1. Poder de aporte</span>
                      <span className="font-mono text-foreground">
                        {breakdown ? `${breakdown.savings_points.toFixed(1)}/${breakdown.savings_max}` : "—"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Sobra operacional acima de 20% das entradas fecha os 40 pontos.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">2. Reserva de liquidez</span>
                      <span className="font-mono text-foreground">
                        {breakdown ? `${breakdown.liquidity_points.toFixed(1)}/${breakdown.liquidity_max}` : "—"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Contas líquidas + cofrinhos divididos pela despesa média ({breakdown?.liquidity_basis === "3m_avg" ? "3 meses completos" : "mês atual"}).
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium">3. Rotas no limite</span>
                      <span className="font-mono text-foreground">
                        {breakdown ? `${breakdown.budget_points.toFixed(1)}/${breakdown.budget_max}` : "—"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {breakdown?.budget_status === "unconfigured"
                        ? "Nenhuma rota definida neste mês (pilar não pontua até você criar limites)."
                        : `${budgets?.over_limit_count ?? breakdown?.over_limit_budgets ?? 0} rota(s) acima do teto neste mês (-5 pts por estouro).`}
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>
    </section>
  )
}
