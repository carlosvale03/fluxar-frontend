"use client"

import { useMemo, type ReactNode } from "react"
import { BarChart3, TrendingUp } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Valor } from "@/components/ui/valor"
import {
  AzimuteChart,
  type AzimuteChartOption,
  criarGradienteVertical,
  tooltipBase,
  useChartPalette,
} from "@/components/ui/azimute-chart"
import { MonthlyComparisonData } from "@/types/reports"
import { cn } from "@/lib/utils"
import { formatarMoeda, formatarMoedaDoEixo, paraCentavos } from "@/lib/dinheiro"
import { COR_DE_ENTRADA, COR_DE_SAIDA, COR_DO_REAL } from "@/lib/graficos"

import { ChartEmptyState } from "./ChartEmptyState"
import { Granularidade, ItemDaLegenda } from "./partes-do-grafico"

interface MonthlyComparisonChartProps {
  data: MonthlyComparisonData[]
  title?: string
  description?: string
  variant?: "bars" | "line"
  showNumericalLabels?: boolean
  height?: number | string
  granularidade?: string
  className?: string
  acaoVazia?: ReactNode
  headerExtra?: ReactNode
  mostrarZimiEmpty?: boolean
}

export function MonthlyComparisonChart({
  data,
  title,
  description,
  variant = "bars",
  showNumericalLabels = false,
  height = 300,
  granularidade = "por mês",
  className,
  acaoVazia,
  headerExtra,
  mostrarZimiEmpty = true,
}: MonthlyComparisonChartProps) {
  const palette = useChartPalette()
  const isEmpty =
    !data ||
    data.length === 0 ||
    data.every((d) => paraCentavos(d.income) === 0 && paraCentavos(d.expense) === 0)

  const dadosDoGrafico = useMemo(
    () =>
      (data ?? []).map((d) => ({
        ...d,
        income: paraCentavos(d.income) / 100,
        expense: paraCentavos(d.expense) / 100,
        balance: paraCentavos(d.balance) / 100,
      })),
    [data],
  )

  const option = useMemo<AzimuteChartOption>(() => {
    const baseAxisX = {
      type: "category" as const,
      data: dadosDoGrafico.map((d) => d.month),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: palette.textMuted,
        fontFamily: palette.fontSans,
        fontSize: 12,
        margin: 10,
      },
    }

    const baseAxisY = {
      type: "value" as const,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: palette.borderSubtle, type: "dashed" as const } },
      axisLabel: {
        color: palette.textMuted,
        fontFamily: palette.fontMono,
        fontSize: 12,
        formatter: (v: number) => formatarMoedaDoEixo(v),
      },
    }

    const tooltipFormatter = (params: unknown) => {
      const itens = Array.isArray(params) ? params : []
      if (itens.length === 0) return ""
      const mes = (itens[0] as { axisValueLabel?: string }).axisValueLabel ?? ""
      const linhas = itens
        .map((item) => {
          const p = item as { seriesName?: string; color?: string; value?: number }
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
      return `<div style="font-weight:600;margin-bottom:4px;color:${palette.textPrimary};">${mes}</div>${linhas}`
    }

    if (variant === "bars") {
      return {
        animationDuration: 450,
        animationEasing: "cubicOut",
        grid: { top: 14, right: 12, left: 8, bottom: 8, containLabel: true },
        tooltip: {
          ...tooltipBase(palette),
          trigger: "axis",
          axisPointer: {
            type: "shadow",
            shadowStyle: {
              color: palette.isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.04)",
            },
          },
          formatter: tooltipFormatter,
        },
        xAxis: baseAxisX,
        yAxis: baseAxisY,
        series: [
          {
            name: "Entradas",
            type: "bar",
            data: dadosDoGrafico.map((d) => d.income),
            barMaxWidth: 26,
            barGap: "20%",
            itemStyle: { color: palette.inflow, borderRadius: [6, 6, 0, 0] },
            emphasis: { focus: "series" },
          },
          {
            name: "Saídas",
            type: "bar",
            data: dadosDoGrafico.map((d) => d.expense),
            barMaxWidth: 26,
            itemStyle: { color: palette.outflow, borderRadius: [6, 6, 0, 0] },
            emphasis: { focus: "series" },
          },
        ],
      }
    }

    return {
      animationDuration: 450,
      animationEasing: "cubicOut",
      grid: { top: 14, right: 16, left: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(palette),
        trigger: "axis",
        axisPointer: {
          type: "line",
          lineStyle: { color: palette.borderStrong, width: 1, type: "dashed" },
        },
        formatter: tooltipFormatter,
      },
      xAxis: { ...baseAxisX, boundaryGap: false },
      yAxis: baseAxisY,
      series: [
        {
          name: "Saldo do mês",
          type: "line",
          smooth: 0.35,
          symbol: "circle",
          symbolSize: 7,
          showSymbol: dadosDoGrafico.length <= 12,
          data: dadosDoGrafico.map((d) => d.balance),
          lineStyle: { color: palette.gold, width: 2.5 },
          itemStyle: {
            color: palette.gold,
            borderColor: palette.surface,
            borderWidth: 2,
          },
          areaStyle: {
            color: criarGradienteVertical(
              palette.isDark ? "rgba(245, 165, 36, 0.24)" : "rgba(217, 138, 24, 0.20)",
              "rgba(245, 165, 36, 0.00)",
            ),
          },
        },
      ],
    }
  }, [dadosDoGrafico, palette, variant])

  const cabecalho = (
    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
      <div className="min-w-0 space-y-1">
        {title && (
          <CardTitle className="flex items-center gap-2">
            <h3 className="truncate">{title}</h3>
            <Granularidade>{granularidade}</Granularidade>
          </CardTitle>
        )}
        {description && <CardDescription>{description}</CardDescription>}
      </div>
      <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2.5 sm:w-auto sm:justify-end sm:gap-3">
        {headerExtra}
        {!isEmpty && (
          <div className="flex items-center gap-3">
            {variant === "bars" ? (
              <>
                <ItemDaLegenda cor={COR_DE_ENTRADA} rotulo="Entradas" />
                <ItemDaLegenda cor={COR_DE_SAIDA} rotulo="Saídas" />
              </>
            ) : (
              <ItemDaLegenda cor={COR_DO_REAL} rotulo="Saldo do mês" />
            )}
          </div>
        )}
      </div>
    </CardHeader>
  )

  if (isEmpty) {
    return (
      <Card className={cn("flex h-full flex-col", className)}>
        {cabecalho}
        <CardContent className="flex-1">
          <ChartEmptyState
            type={variant === "bars" ? "bar" : "area"}
            height="100%"
            icon={variant === "bars" ? BarChart3 : TrendingUp}
            title="Nada registrado neste período."
            description={
              variant === "bars"
                ? "As entradas e saídas de cada mês aparecem aqui."
                : "O saldo de cada mês aparece aqui."
            }
            mostrarZimi={mostrarZimiEmpty}
            {...(acaoVazia !== undefined && { acao: acaoVazia })}
          />
        </CardContent>
      </Card>
    )
  }

  const currentEntry = data[data.length - 1]

  const resumo =
    variant === "bars"
      ? `Gráfico de barras das entradas e saídas ${granularidade}. ${currentEntry.month}: entradas de ${formatarMoeda(currentEntry.income)}, saídas de ${formatarMoeda(currentEntry.expense)}.`
      : `Gráfico de linha do saldo ${granularidade}, em ${data.length} ${data.length === 1 ? "mês" : "meses"}. ${currentEntry.month}: ${formatarMoeda(currentEntry.balance)}.`

  return (
    <Card className={cn("flex h-full w-full flex-col", className)}>
      {cabecalho}
      <CardContent className="flex flex-1 flex-col">
        <div
          className={cn(
            "flex flex-1 flex-col gap-4",
            showNumericalLabels ? "lg:flex-row lg:items-center lg:gap-8" : "",
          )}
        >
          {showNumericalLabels && (
            <dl className="grid shrink-0 grid-cols-1 gap-3 border-b border-border pb-4 sm:grid-cols-3 lg:flex lg:min-w-[170px] lg:flex-col lg:justify-start lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
              <div className="min-w-0 space-y-1">
                <dt className="label text-muted-foreground">Entradas</dt>
                <dd className="truncate">
                  <Valor valor={currentEntry.income} direcao="entrada" tamanho="l" className="text-lg sm:text-xl" />
                </dd>
              </div>
              <div className="min-w-0 space-y-1">
                <dt className="label text-muted-foreground">Saídas</dt>
                <dd className="truncate">
                  <Valor valor={currentEntry.expense} direcao="saida" tamanho="l" className="text-lg sm:text-xl" />
                </dd>
              </div>
              <div className="min-w-0 space-y-1 sm:block lg:border-t lg:border-border lg:pt-3">
                <dt className="label text-muted-foreground">Resultado</dt>
                <dd className="truncate">
                  <Valor valor={currentEntry.balance} tamanho="l" className="text-lg sm:text-xl" />
                </dd>
              </div>
            </dl>
          )}

          <div
            className="w-full flex-1"
            style={{
              height: typeof height === "number" ? `${height}px` : height,
              minHeight: "250px",
              minWidth: 0,
            }}
          >
            <AzimuteChart option={option} height="100%" ariaLabel={resumo} />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
