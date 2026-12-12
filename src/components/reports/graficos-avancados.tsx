"use client"

import { useMemo } from "react"
import {
  AzimuteChart,
  type AzimuteChartOption,
  criarGradienteVertical,
  tooltipBase,
  useChartPalette,
} from "@/components/ui/azimute-chart"
import { formatarMoeda, formatarMoedaDoEixo, paraCentavos } from "@/lib/dinheiro"

const num = (v: string | number | undefined) => (typeof v === "number" ? v : paraCentavos(v) / 100)

export function GraficoAreaEntradasSaidas({
  dados,
  ariaLabel,
  height = 240,
}: {
  dados: { month: string; income: string; expense: string }[]
  ariaLabel: string
  height?: number | string
}) {
  const palette = useChartPalette()

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 420,
      grid: { top: 12, right: 12, left: 4, bottom: 6, containLabel: true },
      tooltip: {
        ...tooltipBase(palette),
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: palette.borderStrong, type: "dashed" } },
        formatter: (params: unknown) => {
          const itens = Array.isArray(params) ? params : []
          if (!itens.length) return ""
          const mes = (itens[0] as { axisValueLabel?: string }).axisValueLabel ?? ""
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
          return `<div style="font-weight:600;margin-bottom:4px;">${mes}</div>${linhas}`
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: dados.map((d) => d.month),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textMuted, fontFamily: palette.fontSans, fontSize: 11 },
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
          name: "Entradas",
          type: "line",
          smooth: 0.35,
          showSymbol: false,
          data: dados.map((d) => num(d.income)),
          lineStyle: { color: palette.inflow, width: 2 },
          itemStyle: { color: palette.inflow },
          areaStyle: {
            color: criarGradienteVertical(
              palette.isDark ? "rgba(52, 211, 153, 0.22)" : "rgba(16, 185, 129, 0.18)",
              "rgba(16, 185, 129, 0.00)",
            ),
          },
        },
        {
          name: "Saídas",
          type: "line",
          smooth: 0.35,
          showSymbol: false,
          data: dados.map((d) => num(d.expense)),
          lineStyle: { color: palette.outflow, width: 2 },
          itemStyle: { color: palette.outflow },
          areaStyle: {
            color: criarGradienteVertical(
              palette.isDark ? "rgba(251, 113, 133, 0.22)" : "rgba(225, 29, 72, 0.16)",
              "rgba(225, 29, 72, 0.00)",
            ),
          },
        },
      ],
    }),
    [dados, palette],
  )

  return <AzimuteChart option={option} height={height} ariaLabel={ariaLabel} />
}

export function GraficoAlocacaoAtivos({
  dados,
  ariaLabel,
}: {
  dados: { name: string; value: string; color: string }[]
  ariaLabel: string
}) {
  const palette = useChartPalette()

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 420,
      tooltip: {
        ...tooltipBase(palette),
        trigger: "item",
        formatter: (params: unknown) => {
          const idx = (params as { dataIndex?: number }).dataIndex
          const item = typeof idx === "number" ? dados[idx] : undefined
          if (!item) return ""
          return `<div style="display:flex;align-items:center;gap:8px;">
            <span style="width:8px;height:8px;border-radius:999px;background:${item.color};"></span>
            <span style="color:${palette.textSecondary};">${item.name}</span>
            <span style="font-family:${palette.fontMono};font-weight:600;color:${palette.textPrimary};margin-left:6px;">
              ${formatarMoeda(item.value)}
            </span>
          </div>`
        },
      },
      series: [
        {
          type: "pie",
          radius: ["68%", "88%"],
          center: ["50%", "50%"],
          padAngle: 0,
          minAngle: 2,
          label: { show: false },
          labelLine: { show: false },
          itemStyle: {
            borderRadius: dados.length > 6 ? 2 : 3,
            borderColor: palette.surface,
            borderWidth: dados.length > 6 ? 1 : 1.5,
          },
          emphasis: { scale: true, scaleSize: 4 },
          data: dados.map((d) => ({
            name: d.name,
            value: num(d.value),
            itemStyle: { color: d.color },
          })),
        },
      ],
    }),
    [dados, palette],
  )

  return <AzimuteChart option={option} height="100%" ariaLabel={ariaLabel} />
}

export function GraficoAportesResgates({
  dados,
  ariaLabel,
}: {
  dados: { month: string; contribution: string; returns: string }[]
  ariaLabel: string
}) {
  const palette = useChartPalette()

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 420,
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
          if (!itens.length) return ""
          const mes = (itens[0] as { axisValueLabel?: string }).axisValueLabel ?? ""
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
          return `<div style="font-weight:600;margin-bottom:4px;">${mes}</div>${linhas}`
        },
      },
      xAxis: {
        type: "category",
        data: dados.map((d) => d.month),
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
          name: "Aporte",
          type: "bar",
          data: dados.map((d) => num(d.contribution)),
          barMaxWidth: 18,
          barGap: "25%",
          itemStyle: { color: palette.inflow, borderRadius: [5, 5, 0, 0] },
        },
        {
          name: "Resgate",
          type: "bar",
          data: dados.map((d) => num(d.returns)),
          barMaxWidth: 18,
          itemStyle: { color: palette.outflow, borderRadius: [5, 5, 0, 0] },
        },
      ],
    }),
    [dados, palette],
  )

  return <AzimuteChart option={option} height="100%" ariaLabel={ariaLabel} />
}

export function GraficoGastosPorDiaSemana({
  dados,
  ariaLabel,
}: {
  dados: { label: string; amount: string }[]
  ariaLabel: string
}) {
  const palette = useChartPalette()

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 420,
      grid: { top: 10, right: 12, left: 8, bottom: 8, containLabel: true },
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
          const p = itens[0] as { axisValueLabel?: string; value?: number }
          return `<div style="font-weight:600;margin-bottom:4px;">${p.axisValueLabel ?? ""}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
              <span style="display:inline-flex;align-items:center;gap:6px;color:${palette.textSecondary};">
                <span style="width:8px;height:8px;border-radius:999px;background:${palette.gold};"></span>
                Média diária
              </span>
              <span style="font-family:${palette.fontMono};font-weight:600;color:${palette.textPrimary};">
                ${formatarMoeda(Number(p.value ?? 0))}
              </span>
            </div>`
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
          name: "Média diária",
          type: "bar",
          data: dados.map((d) => num(d.amount)),
          barMaxWidth: 32,
          itemStyle: { color: palette.gold, borderRadius: [6, 6, 0, 0] },
        },
      ],
    }),
    [dados, palette],
  )

  return <AzimuteChart option={option} height="100%" ariaLabel={ariaLabel} />
}

export function GraficoProjecaoLiberdade({
  dados,
  ariaLabel,
}: {
  dados: { label: string; value: string }[]
  ariaLabel: string
}) {
  const palette = useChartPalette()

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 450,
      grid: { top: 14, right: 16, left: 8, bottom: 8, containLabel: true },
      tooltip: {
        ...tooltipBase(palette),
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: palette.borderStrong, type: "dashed" } },
        formatter: (params: unknown) => {
          const itens = Array.isArray(params) ? params : []
          if (!itens.length) return ""
          const p = itens[0] as { axisValueLabel?: string; value?: number }
          return `<div style="font-weight:600;margin-bottom:4px;">${p.axisValueLabel ?? ""}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
              <span style="display:inline-flex;align-items:center;gap:6px;color:${palette.textSecondary};">
                <span style="width:8px;height:8px;border-radius:999px;background:${palette.info};"></span>
                Estimado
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
        data: dados.map((d) => d.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textMuted, fontFamily: palette.fontSans, fontSize: 11 },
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
          name: "Estimado",
          type: "line",
          smooth: 0.35,
          showSymbol: false,
          data: dados.map((d) => num(d.value)),
          lineStyle: { color: palette.info, width: 2.2, type: "dashed" },
          itemStyle: { color: palette.info },
          areaStyle: {
            color: criarGradienteVertical(
              palette.isDark ? "rgba(56, 189, 248, 0.20)" : "rgba(14, 165, 233, 0.14)",
              "rgba(14, 165, 233, 0.00)",
            ),
          },
        },
      ],
    }),
    [dados, palette],
  )

  return <AzimuteChart option={option} height="100%" ariaLabel={ariaLabel} />
}
