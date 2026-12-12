"use client"

import { useMemo, type ReactNode } from "react"
import { format, getDaysInMonth } from "date-fns"
import { ptBR } from "date-fns/locale"
import { BarChart3, ChevronLeft, ChevronRight } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import {
  AzimuteChart,
  type AzimuteChartOption,
  tooltipBase,
  useChartPalette,
} from "@/components/ui/azimute-chart"
import { cn } from "@/lib/utils"
import { ChartEmptyState } from "./ChartEmptyState"
import { formatarMoeda, formatarMoedaDoEixo, paraCentavos } from "@/lib/dinheiro"
import { COR_DE_ENTRADA, COR_DE_SAIDA } from "@/lib/graficos"
import { Granularidade, ItemDaLegenda } from "./partes-do-grafico"

// CONTRATO-16: os valores chegam como texto ("1234.56")
interface DailyCashFlowData {
  label: string
  income: string
  expense: string
  full_date?: string
}

const paraGrafico = (d: DailyCashFlowData) => ({
  ...d,
  income: paraCentavos(d.income) / 100,
  expense: paraCentavos(d.expense) / 100,
})

interface DailyCashFlowChartProps {
  data: DailyCashFlowData[]
  selectedMonth?: number
  selectedYear?: number
  isLoading?: boolean
  className?: string
  showMonthSelector?: boolean
  availableMonths?: string[]
  onMonthChange?: (monthStr: string) => void
  activeMonthStr?: string | null
  /** Controles extras no cabeçalho (ex.: alternar entre Fluxo diário e Evolução) */
  headerExtra?: ReactNode
  /** Oculta o Zimi no estado vazio quando ele já está pousado no topo da tela */
  mostrarZimiEmpty?: boolean
}

export function DailyCashFlowChart({
  data,
  selectedMonth,
  selectedYear,
  isLoading = false,
  className,
  showMonthSelector = false,
  availableMonths = [],
  onMonthChange,
  activeMonthStr,
  headerExtra,
  mostrarZimiEmpty = true,
}: DailyCashFlowChartProps) {
  const palette = useChartPalette()

  const completeDailyData = useMemo(() => {
    if (isLoading || !data) return []

    let targetMonthStr = activeMonthStr

    if (!targetMonthStr) {
      if (selectedMonth && selectedYear) {
        targetMonthStr = `${selectedYear}-${selectedMonth.toString().padStart(2, "0")}`
      } else {
        const lastDate = [...data]
          .filter((d) => d.full_date)
          .map((d) => d.full_date!)
          .sort()
          .pop()
        if (lastDate) targetMonthStr = lastDate.substring(0, 7)
      }
    }

    if (!targetMonthStr) return data.map(paraGrafico)

    const [year, month] = targetMonthStr.split("-").map(Number)
    if (isNaN(year) || isNaN(month)) return data.map(paraGrafico)

    const daysInMonth = getDaysInMonth(new Date(year, month - 1))
    if (isNaN(daysInMonth)) return data.map(paraGrafico)

    const porData = new Map<string, DailyCashFlowData>()
    for (const item of data) {
      if (item.full_date) porData.set(item.full_date, item)
    }

    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1
      const dateStr = `${targetMonthStr}-${day.toString().padStart(2, "0")}`
      const existingDayData = porData.get(dateStr)
      return {
        label: day.toString(),
        income: paraCentavos(existingDayData?.income) / 100,
        expense: paraCentavos(existingDayData?.expense) / 100,
        full_date: dateStr,
      }
    })
  }, [data, isLoading, selectedMonth, selectedYear, activeMonthStr])

  const somaEmCentavos = (chave: "income" | "expense") =>
    completeDailyData.reduce((soma, d) => soma + paraCentavos(d[chave]), 0)
  const resumo = `Gráfico de barras das entradas e saídas por dia. Entradas no mês: ${formatarMoeda(somaEmCentavos("income") / 100)}. Saídas no mês: ${formatarMoeda(somaEmCentavos("expense") / 100)}.`

  const isEmpty =
    !isLoading &&
    (!completeDailyData ||
      completeDailyData.length === 0 ||
      completeDailyData.every((d) => d.income === 0 && d.expense === 0))

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 420,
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
        formatter: (params: unknown) => {
          const itens = Array.isArray(params) ? params : []
          if (itens.length === 0) return ""
          const dia = (itens[0] as { axisValueLabel?: string }).axisValueLabel ?? ""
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
          return `<div style="font-weight:600;margin-bottom:4px;color:${palette.textPrimary};">Dia ${dia}</div>${linhas}`
        },
      },
      xAxis: {
        type: "category",
        data: completeDailyData.map((d) => d.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: palette.fontMono,
          fontSize: 12,
          margin: 10,
          interval: "auto",
        },
      },
      yAxis: {
        type: "value",
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: {
          lineStyle: { color: palette.borderSubtle, type: "dashed" },
        },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: palette.fontMono,
          fontSize: 12,
          formatter: (v: number) => formatarMoedaDoEixo(v),
        },
      },
      series: [
        {
          name: "Entrada",
          type: "bar",
          data: completeDailyData.map((d) => d.income),
          barMaxWidth: 10,
          barGap: "25%",
          itemStyle: {
            color: palette.inflow,
            borderRadius: [4, 4, 0, 0],
          },
          emphasis: { focus: "series" },
        },
        {
          name: "Saída",
          type: "bar",
          data: completeDailyData.map((d) => d.expense),
          barMaxWidth: 10,
          itemStyle: {
            color: palette.outflow,
            borderRadius: [4, 4, 0, 0],
          },
          emphasis: { focus: "series" },
        },
      ],
    }),
    [completeDailyData, palette],
  )

  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
        <div className="min-w-0 space-y-1">
          <CardTitle className="flex items-center gap-2">
            <h3 className="truncate">Fluxo de caixa diário</h3>
            <Granularidade>por dia</Granularidade>
          </CardTitle>
          <CardDescription>Entradas e saídas de cada dia</CardDescription>
        </div>

        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2.5 sm:w-auto sm:justify-end sm:gap-3">
          {headerExtra}
          {showMonthSelector && availableMonths.length > 1 && activeMonthStr && (
            <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Mês anterior do fluxo diário"
                disabled={availableMonths.indexOf(activeMonthStr) === 0}
                onClick={() => {
                  const idx = availableMonths.indexOf(activeMonthStr)
                  if (idx > 0 && onMonthChange) onMonthChange(availableMonths[idx - 1])
                }}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>

              <span className="label min-w-[72px] px-1 text-center text-foreground">
                {format(new Date(activeMonthStr + "-01T00:00:00"), "MMM/yy", { locale: ptBR })}
              </span>

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Próximo mês do fluxo diário"
                disabled={availableMonths.indexOf(activeMonthStr) === availableMonths.length - 1}
                onClick={() => {
                  const idx = availableMonths.indexOf(activeMonthStr)
                  if (idx < availableMonths.length - 1 && onMonthChange) onMonthChange(availableMonths[idx + 1])
                }}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          )}

          <div className="flex items-center gap-3">
            <ItemDaLegenda cor={COR_DE_ENTRADA} rotulo="Entradas" />
            <ItemDaLegenda cor={COR_DE_SAIDA} rotulo="Saídas" />
          </div>
        </div>
      </CardHeader>

      <CardContent className="h-[300px] px-2 pt-4 sm:h-[400px] sm:px-6">
        {isLoading ? (
          <Skeleton className="h-full w-full" />
        ) : isEmpty ? (
          <ChartEmptyState
            type="bar"
            height="100%"
            title="Nada registrado neste mês."
            description="As entradas e saídas de cada dia aparecem aqui."
            icon={BarChart3}
            mostrarZimi={mostrarZimiEmpty}
          />
        ) : (
          <div className="h-full w-full">
            <AzimuteChart option={option} height="100%" ariaLabel={resumo} />
          </div>
        )}
      </CardContent>
    </Card>
  )
}
