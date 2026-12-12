"use client"

import { useMemo } from "react"
import {
  AzimuteChart,
  type AzimuteChartOption,
  criarGradienteVertical,
  tooltipBase,
  useChartPalette,
} from "@/components/ui/azimute-chart"
import { formatarMoeda } from "@/lib/dinheiro"

export function GraficoEvolucaoDestino({
  dados,
  alvo,
  ariaLabel,
}: {
  dados: { date: string; balance: number }[]
  alvo?: number | null
  ariaLabel: string
}) {
  const palette = useChartPalette()

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 420,
      grid: { top: 20, right: 12, left: 12, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(palette),
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: palette.borderStrong, type: "dashed" } },
        formatter: (params: unknown) => {
          const itens = Array.isArray(params) ? params : []
          if (!itens.length) return ""
          const p = itens[0] as { axisValueLabel?: string; value?: number }
          return `<div style="font-weight:600;margin-bottom:4px;">${p.axisValueLabel ?? ""}</div>
            <div style="font-family:${palette.fontMono};font-weight:600;color:${palette.textPrimary};">
              ${formatarMoeda(Number(p.value ?? 0))}
            </div>`
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: dados.map((d) => d.date),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textMuted, fontFamily: palette.fontSans, fontSize: 11, margin: 8 },
      },
      yAxis: {
        type: "value",
        show: false,
      },
      series: [
        {
          name: "Saldo",
          type: "line",
          smooth: 0.35,
          showSymbol: false,
          data: dados.map((d) => d.balance),
          lineStyle: { color: palette.gold, width: 2.5 },
          itemStyle: { color: palette.gold },
          areaStyle: {
            color: criarGradienteVertical(
              palette.isDark ? "rgba(245, 165, 36, 0.24)" : "rgba(217, 138, 24, 0.18)",
              "rgba(245, 165, 36, 0.00)",
            ),
          },
          markLine:
            typeof alvo === "number" && alvo > 0
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: { color: palette.info, type: "dashed", width: 1.5 },
                  label: {
                    formatter: "Alvo",
                    position: "insideEndTop",
                    color: palette.info,
                    fontSize: 11,
                    fontFamily: palette.fontSans,
                  },
                  data: [{ yAxis: alvo }],
                }
              : undefined,
        },
      ],
    }),
    [alvo, dados, palette],
  )

  return <AzimuteChart option={option} height="100%" ariaLabel={ariaLabel} />
}

export function GraficoSimuladorDestino({
  dados,
  alvo,
  ariaLabel,
}: {
  dados: { name: string; atual: number; simulado: number }[]
  alvo: number
  ariaLabel: string
}) {
  const palette = useChartPalette()

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 350,
      grid: { top: 20, right: 12, left: 12, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(palette),
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: palette.borderStrong, type: "dashed" } },
        formatter: (params: unknown) => {
          const itens = Array.isArray(params) ? params : []
          if (!itens.length) return ""
          const label = (itens[0] as { axisValueLabel?: string }).axisValueLabel ?? ""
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
          return `<div style="font-weight:600;margin-bottom:4px;">${label}</div>${linhas}`
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: dados.map((d) => d.name),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textMuted, fontFamily: palette.fontSans, fontSize: 11, margin: 8 },
      },
      yAxis: {
        type: "value",
        show: false,
        min: 0,
        max: alvo > 0 ? alvo : undefined,
      },
      series: [
        {
          name: "Atual",
          type: "line",
          smooth: 0.35,
          showSymbol: false,
          data: dados.map((d) => d.atual),
          lineStyle: { color: palette.info, width: 2, type: "dashed" },
          itemStyle: { color: palette.info },
        },
        {
          name: "Simulado",
          type: "line",
          smooth: 0.35,
          showSymbol: false,
          data: dados.map((d) => d.simulado),
          lineStyle: { color: palette.gold, width: 2.5 },
          itemStyle: { color: palette.gold },
          areaStyle: {
            color: criarGradienteVertical(
              palette.isDark ? "rgba(245, 165, 36, 0.24)" : "rgba(217, 138, 24, 0.18)",
              "rgba(245, 165, 36, 0.00)",
            ),
          },
          markLine:
            alvo > 0
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: { color: palette.info, type: "dashed", width: 1.5 },
                  label: {
                    formatter: "Alvo",
                    position: "insideEndTop",
                    color: palette.info,
                    fontSize: 11,
                    fontFamily: palette.fontSans,
                  },
                  data: [{ yAxis: alvo }],
                }
              : undefined,
        },
      ],
    }),
    [alvo, dados, palette],
  )

  return <AzimuteChart option={option} height="100%" ariaLabel={ariaLabel} />
}
