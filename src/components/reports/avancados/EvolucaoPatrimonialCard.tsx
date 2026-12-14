"use client"

import { useMemo } from "react"
import Link from "next/link"
import { ArrowRight, TrendingDown, TrendingUp } from "lucide-react"

import { ChartEmptyState } from "@/components/dashboard/ChartEmptyState"
import { Granularidade } from "@/components/dashboard/partes-do-grafico"
import {
  AzimuteChart,
  type AzimuteChartOption,
  criarGradienteVertical,
  tooltipBase,
  useChartPalette,
} from "@/components/ui/azimute-chart"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HelpInfo } from "@/components/ui/help-info"
import { Skeleton } from "@/components/ui/skeleton"
import { lerData } from "@/lib/datas"
import { formatarMoeda, formatarMoedaDoEixo, paraCentavos } from "@/lib/dinheiro"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import type { AdvancedChartsReport } from "@/types/reports"

interface EvolucaoPatrimonialCardProps {
  evolution?: AdvancedChartsReport["net_worth_evolution"]
  isLoading: boolean
}

export function EvolucaoPatrimonialCard({ evolution, isLoading }: EvolucaoPatrimonialCardProps) {
  const palette = useChartPalette()
  const pontos = evolution ?? []
  const vazio = pontos.length === 0 || pontos.every((p) => paraCentavos(p.balance) === 0)

  const resumoVariacao = useMemo(() => {
    if (pontos.length < 2) return null
    const primeiro = paraCentavos(pontos[0].balance)
    const ultimo = paraCentavos(pontos[pontos.length - 1].balance)
    const delta = ultimo - primeiro
    const pct = primeiro !== 0 ? (delta / Math.abs(primeiro)) * 100 : null
    return {
      ultimo: pontos[pontos.length - 1].balance,
      delta,
      pct,
    }
  }, [pontos])

  const labels = useMemo(
    () =>
      pontos.map((p) => {
        try {
          return format(lerData(p.date), "MMM/yy", { locale: ptBR })
        } catch {
          return p.date
        }
      }),
    [pontos],
  )

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 450,
      grid: { top: 16, right: 16, left: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(palette),
        trigger: "axis",
        axisPointer: {
          type: "line",
          lineStyle: { color: palette.borderStrong, type: "dashed" },
        },
        formatter: (params: unknown) => {
          const itens = Array.isArray(params) ? params : []
          if (!itens.length) return ""
          const p = itens[0] as { axisValueLabel?: string; value?: number }
          return `<div style="font-weight:600;margin-bottom:4px;">${p.axisValueLabel ?? ""}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
              <span style="display:inline-flex;align-items:center;gap:6px;color:${palette.textSecondary};">
                <span style="width:8px;height:8px;border-radius:999px;background:${palette.gold};"></span>
                Patrimônio líquido
              </span>
              <span style="font-family:${palette.fontMono};font-weight:600;color:${palette.textPrimary};">
                ${formatarMoeda(Number(p.value ?? 0))}
              </span>
            </div>`
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: labels,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textMuted, fontFamily: palette.fontSans, fontSize: 11, margin: 10 },
      },
      yAxis: {
        type: "value",
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: palette.borderSubtle, type: "dashed" } },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: palette.fontMono,
          fontSize: 11,
          formatter: (v: number) => formatarMoedaDoEixo(v),
        },
      },
      series: [
        {
          name: "Patrimônio líquido",
          type: "line",
          smooth: 0.35,
          symbol: "circle",
          symbolSize: 6,
          showSymbol: pontos.length <= 12,
          data: pontos.map((p) => paraCentavos(p.balance) / 100),
          lineStyle: { color: palette.gold, width: 2.5 },
          itemStyle: { color: palette.gold, borderColor: palette.surface, borderWidth: 2 },
          areaStyle: {
            color: criarGradienteVertical(
              palette.isDark ? "rgba(245, 165, 36, 0.24)" : "rgba(217, 138, 24, 0.18)",
              "rgba(245, 165, 36, 0.00)",
            ),
          },
        },
      ],
    }),
    [labels, palette, pontos],
  )

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <CardTitle>
              <h3>Evolução do patrimônio líquido</h3>
            </CardTitle>
            <Granularidade>fim de cada mês</Granularidade>
            <HelpInfo topic="NET_WORTH" />
          </div>
          <CardDescription>Saldo de todas as contas ativas descontando faturas em aberto</CardDescription>
        </div>
        {!isLoading && resumoVariacao && (
          <div className="flex items-center gap-2">
            <Badge variant={resumoVariacao.delta >= 0 ? "success" : "destructive"} className="gap-1">
              {resumoVariacao.delta >= 0 ? (
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <TrendingDown className="h-3 w-3" aria-hidden="true" />
              )}
              {resumoVariacao.delta >= 0 ? "+" : "−"}
              {formatarMoeda(Math.abs(resumoVariacao.delta) / 100)}
              {resumoVariacao.pct !== null
                ? ` (${resumoVariacao.pct >= 0 ? "+" : ""}${resumoVariacao.pct.toFixed(1).replace(".", ",")}%)`
                : ""}
            </Badge>
          </div>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-2">
        {isLoading ? (
          <Skeleton className="h-[250px] w-full" />
        ) : vazio ? (
          <div className="h-[240px]">
            <ChartEmptyState
              type="area"
              height="100%"
              icon={TrendingUp}
              title="Sem histórico patrimonial no período."
              description="Cadastre suas contas e movimentações para acompanhar a evolução mês a mês."
              acao={
                <Button variant="outline" size="sm" asChild>
                  <Link href="/contas">Gerenciar contas</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <div className="h-[250px] w-full" style={{ minWidth: 0 }}>
              <AzimuteChart
                option={option}
                height="100%"
                ariaLabel={`Gráfico de evolução do patrimônio líquido em ${pontos.length} meses.`}
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
              <span>
                Patrimônio no fechamento atual:{" "}
                <strong className="font-mono text-foreground">{formatarMoeda(pontos[pontos.length - 1]?.balance)}</strong>
              </span>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/contas">
                  Ver contas
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
