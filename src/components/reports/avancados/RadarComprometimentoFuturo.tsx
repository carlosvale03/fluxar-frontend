"use client"

import { useMemo } from "react"
import Link from "next/link"
import { ArrowRight, CreditCard } from "lucide-react"

import { Zimi } from "@/components/brand/zimi"
import { ChartEmptyState } from "@/components/dashboard/ChartEmptyState"
import { Granularidade, ItemDaLegenda } from "@/components/dashboard/partes-do-grafico"
import {
  AzimuteChart,
  type AzimuteChartOption,
  tooltipBase,
  useChartPalette,
} from "@/components/ui/azimute-chart"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HelpInfo } from "@/components/ui/help-info"
import { Skeleton } from "@/components/ui/skeleton"
import { formatarMoeda, formatarMoedaDoEixo, paraCentavos } from "@/lib/dinheiro"
import { COR_DE_SAIDA, COR_DO_PREVISTO, corDaSerie } from "@/lib/graficos"
import type { AdvancedChartsReport } from "@/types/reports"

const num = (v: string | undefined) => paraCentavos(v) / 100

interface RadarComprometimentoFuturoProps {
  radar?: AdvancedChartsReport["future_commitment_radar"]
  isLoading: boolean
}

export function RadarComprometimentoFuturo({ radar, isLoading }: RadarComprometimentoFuturoProps) {
  const palette = useChartPalette()
  const dados = radar ?? []
  const vazio = dados.length === 0 || dados.every((m) => paraCentavos(m.total_committed) === 0)

  const mesMaisPesado = useMemo(() => {
    if (dados.length === 0) return null
    return [...dados].sort((a, b) => paraCentavos(b.total_committed) - paraCentavos(a.total_committed))[0]
  }, [dados])

  const mesCritico = useMemo(() => dados.find((m) => m.commitment_pct >= 70) ?? null, [dados])

  const corFaturas = corDaSerie(0)
  const corRecorrencias = corDaSerie(2)
  const corPendentes = corDaSerie(3)

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 450,
      grid: { top: 18, right: 12, left: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(palette),
        trigger: "axis",
        axisPointer: {
          type: "shadow",
          shadowStyle: {
            color: palette.isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.04)",
          },
        },
        formatter: (params: unknown) => {
          const itens = Array.isArray(params) ? params : []
          if (!itens.length) return ""
          const idx = (itens[0] as { dataIndex?: number }).dataIndex ?? 0
          const row = dados[idx]
          if (!row) return ""
          const linhas = itens
            .map((it) => {
              const p = it as { seriesName?: string; color?: string; value?: number }
              return `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:4px;">
                <span style="display:inline-flex;align-items:center;gap:6px;color:${palette.textSecondary};">
                  <span style="width:8px;height:8px;border-radius:999px;background:${p.color};"></span>
                  ${p.seriesName ?? ""}
                </span>
                <span style="font-family:${palette.fontMono};font-weight:600;color:${palette.textPrimary};">
                  ${formatarMoeda(Number(p.value ?? 0))}
                </span>
              </div>`
            })
            .join("")
          return `<div style="font-weight:600;margin-bottom:4px;">${row.label} · ${row.commitment_pct.toFixed(1).replace(".", ",")}% da renda base</div>${linhas}`
        },
      },
      xAxis: {
        type: "category",
        data: dados.map((d) => d.label),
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
          name: "Faturas e parcelas",
          type: "bar",
          stack: "comprometido",
          barMaxWidth: 28,
          data: dados.map((d) => num(d.invoices)),
          itemStyle: { color: corFaturas },
        },
        {
          name: "Recorrências previstas",
          type: "bar",
          stack: "comprometido",
          barMaxWidth: 28,
          data: dados.map((d) => num(d.recurring)),
          itemStyle: { color: corRecorrencias },
        },
        {
          name: "Pendências",
          type: "bar",
          stack: "comprometido",
          barMaxWidth: 28,
          data: dados.map((d) => num(d.pending)),
          itemStyle: { color: corPendentes, borderRadius: [5, 5, 0, 0] },
        },
        {
          name: "Receita base",
          type: "line",
          smooth: false,
          symbol: "none",
          data: dados.map((d) => num(d.expected_income)),
          lineStyle: { color: palette.info, width: 1.8, type: "dashed" },
          itemStyle: { color: palette.info },
        },
      ],
    }),
    [dados, palette, corFaturas, corRecorrencias, corPendentes],
  )

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <CardTitle>
              <h3>Radar de comprometimento futuro</h3>
            </CardTitle>
            <Granularidade>próximos 6 meses</Granularidade>
            <HelpInfo topic="FUTURE_COMMITMENT" />
          </div>
          <CardDescription>
            Faturas, parcelas, recorrências e contas já contratadas frente à receita base
          </CardDescription>
        </div>
        {!vazio && (
          <div className="flex flex-wrap items-center gap-3">
            <ItemDaLegenda cor={corFaturas} rotulo="Faturas" />
            <ItemDaLegenda cor={corRecorrencias} rotulo="Recorrências" />
            <ItemDaLegenda cor={corPendentes} rotulo="Pendências" />
            <ItemDaLegenda cor={COR_DO_PREVISTO} rotulo="Receita base" tracejado />
          </div>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-2">
        {isLoading ? (
          <Skeleton className="h-[260px] w-full" />
        ) : vazio ? (
          <div className="h-[240px]">
            <ChartEmptyState
              type="bar"
              height="100%"
              icon={CreditCard}
              title="Sem compromissos futuros mapeados."
              description="Parcelas de cartão, recorrências e despesas agendadas aparecem aqui."
              acao={
                <Button variant="outline" size="sm" asChild>
                  <Link href="/cartoes">Abrir Cartões</Link>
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
                ariaLabel="Gráfico de barras empilhadas do comprometimento futuro nos próximos 6 meses."
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-elevated/40 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Zimi estado={mesCritico ? "desvio" : "analisando"} tamanho={38} pousado ignorarPreferencia />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {mesCritico
                        ? `${mesCritico.label} já compromete ${mesCritico.commitment_pct.toFixed(0)}% da renda base`
                        : mesMaisPesado
                          ? `Maior peso futuro em ${mesMaisPesado.label}: ${formatarMoeda(mesMaisPesado.total_committed)}`
                          : "Compromissos futuros dentro da folga"}
                    </span>
                    {mesCritico && <Badge variant="destructive">Acima de 70%</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {mesCritico
                      ? "Evite novos parcelamentos para não comprimir os gastos essenciais desse mês."
                      : "Acompanhe novas compras parceladas para manter essa margem livre."}
                  </p>
                </div>
              </div>

              <Button variant="outline" size="sm" asChild>
                <Link href="/cartoes">
                  Gerenciar cartões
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
