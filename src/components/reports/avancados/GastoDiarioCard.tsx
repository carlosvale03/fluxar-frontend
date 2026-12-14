"use client"

import Link from "next/link"
import { ArrowRight, CalendarClock } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HelpInfo } from "@/components/ui/help-info"
import { Skeleton } from "@/components/ui/skeleton"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { AdvancedChartsReport } from "@/types/reports"

interface GastoDiarioCardProps {
  report?: AdvancedChartsReport["daily_spending_report"]
  isLoading: boolean
}

export function GastoDiarioCard({ report, isLoading }: GastoDiarioCardProps) {
  const dias = report?.remaining_days ?? 0
  const folgaCentavos = paraCentavos(report?.available_for_month ?? "0")
  const gastoDiarioCentavos = paraCentavos(report?.safe_daily_spend ?? "0")
  const comprometidoCentavos = paraCentavos(report?.committed_this_month ?? "0")
  const apertado = !isLoading && (gastoDiarioCentavos <= 0 || folgaCentavos <= 0)

  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-gold-line" aria-hidden="true" />
            <CardTitle>
              <h3>Gasto diário seguro</h3>
            </CardTitle>
            <HelpInfo topic="SAFE_DAILY_SPEND" />
          </div>
          <CardDescription>Ritmo máximo por dia até fechar o mês corrente</CardDescription>
        </div>
        {!isLoading && (
          <Badge variant={apertado ? "warning" : "secondary"}>
            {dias} {dias === 1 ? "dia restante" : "dias restantes"}
          </Badge>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-2">
        {isLoading ? (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-10 w-36" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : (
          <>
            <div className="space-y-1">
              <p className={cn("font-mono text-3xl font-semibold tabular-nums tracking-tight", apertado ? "text-warn" : "text-foreground")}>
                {formatarMoeda(report?.safe_daily_spend)}
                <span className="text-sm font-normal text-muted-foreground"> / dia</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Folga disponível no mês: <strong className="font-mono text-foreground">{formatarMoeda(report?.available_for_month)}</strong>
              </p>
            </div>

            {report?.expected_income !== undefined && (
              <dl className="space-y-2 rounded-lg border border-border bg-elevated/40 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Receita base do mês</dt>
                  <dd className="font-mono font-medium text-inflow">{formatarMoeda(report.expected_income)}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Já gasto no mês</dt>
                  <dd className="font-mono font-medium text-outflow">− {formatarMoeda(report.spent_this_month)}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Pendentes e faturas do mês</dt>
                  <dd className="font-mono font-medium text-foreground">− {formatarMoeda(report.committed_this_month)}</dd>
                </div>
              </dl>
            )}

            {(apertado || comprometidoCentavos > 0) && (
              <Button variant="outline" size="sm" className="w-full justify-between" asChild>
                <Link href="/transacoes?status=PENDING">
                  <span>Ver contas pendentes do mês</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
