"use client"

import { useEffect, useMemo, useRef } from "react"
import * as echarts from "echarts/core"
import type { ComposeOption } from "echarts/core"
import { BarChart, LineChart, PieChart } from "echarts/charts"
import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from "echarts/charts"
import {
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TooltipComponent,
} from "echarts/components"
import type {
  GridComponentOption,
  LegendComponentOption,
  MarkLineComponentOption,
  TooltipComponentOption,
} from "echarts/components"
import { LegacyGridContainLabel } from "echarts/features"
import { CanvasRenderer, SVGRenderer } from "echarts/renderers"
import { useTheme } from "next-themes"

import { cn } from "@/lib/utils"

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  LegacyGridContainLabel,
  CanvasRenderer,
  SVGRenderer,
])

export type AzimuteChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | GridComponentOption
  | TooltipComponentOption
  | LegendComponentOption
  | MarkLineComponentOption
>

export interface ChartPalette {
  textPrimary: string
  textSecondary: string
  textMuted: string
  borderSubtle: string
  borderStrong: string
  surface: string
  elevated: string
  gold: string
  goldLine: string
  inflow: string
  outflow: string
  warn: string
  info: string
  fontSans: string
  fontMono: string
  isDark: boolean
}

const FALLBACK_LIGHT: ChartPalette = {
  textPrimary: "#0f172a",
  textSecondary: "#475569",
  textMuted: "#64748b",
  borderSubtle: "#e2e8f0",
  borderStrong: "#cbd5e1",
  surface: "#ffffff",
  elevated: "#ffffff",
  gold: "#d98a18",
  goldLine: "#b45309",
  inflow: "#10b981",
  outflow: "#e11d48",
  warn: "#f59e0b",
  info: "#0ea5e9",
  fontSans: "Inter, ui-sans-serif, system-ui, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  isDark: false,
}

const FALLBACK_DARK: ChartPalette = {
  textPrimary: "#f8fafc",
  textSecondary: "#cbd5e1",
  textMuted: "#94a3b8",
  borderSubtle: "#1e293b",
  borderStrong: "#334155",
  surface: "#0f172a",
  elevated: "#1e293b",
  gold: "#f5a524",
  goldLine: "#fbbf24",
  inflow: "#34d399",
  outflow: "#fb7185",
  warn: "#fbbf24",
  info: "#38bdf8",
  fontSans: "Inter, ui-sans-serif, system-ui, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  isDark: true,
}

function lerCssVar(style: CSSStyleDeclaration, nome: string, fallback: string): string {
  const valor = style.getPropertyValue(nome).trim()
  return valor || fallback
}

export function useChartPalette(): ChartPalette {
  const { resolvedTheme } = useTheme()
  const isDark = resolvedTheme === "dark"

  return useMemo(() => {
    const base = isDark ? FALLBACK_DARK : FALLBACK_LIGHT
    if (typeof window === "undefined") return base
    const style = window.getComputedStyle(document.documentElement)
    return {
      textPrimary: lerCssVar(style, "--az-text-primary", base.textPrimary),
      textSecondary: lerCssVar(style, "--az-text-secondary", base.textSecondary),
      textMuted: lerCssVar(style, "--az-text-muted", base.textMuted),
      borderSubtle: lerCssVar(style, "--az-border-subtle", base.borderSubtle),
      borderStrong: lerCssVar(style, "--az-border-strong", base.borderStrong),
      surface: lerCssVar(style, "--az-surface", base.surface),
      elevated: lerCssVar(style, "--az-elevated", base.elevated),
      gold: lerCssVar(style, "--az-gold", base.gold),
      goldLine: lerCssVar(style, "--az-gold-line", base.goldLine),
      inflow: lerCssVar(style, "--az-inflow", base.inflow),
      outflow: lerCssVar(style, "--az-outflow", base.outflow),
      warn: lerCssVar(style, "--az-warn", base.warn),
      info: lerCssVar(style, "--az-info", base.info),
      fontSans: base.fontSans,
      fontMono: base.fontMono,
      isDark,
    }
  }, [isDark])
}

export function tooltipBase(palette: ChartPalette): TooltipComponentOption {
  return {
    backgroundColor: palette.elevated,
    borderColor: palette.borderSubtle,
    borderWidth: 1,
    padding: [10, 12],
    textStyle: {
      color: palette.textPrimary,
      fontFamily: palette.fontSans,
      fontSize: 12,
    },
    extraCssText:
      "border-radius: 10px; box-shadow: 0 8px 24px -8px rgba(15, 23, 42, 0.22);",
  }
}

function suportaCanvas(): boolean {
  if (typeof document === "undefined") return false
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return false
  const canvas = document.createElement("canvas")
  return typeof canvas.getContext === "function"
}

export function criarGradienteVertical(corTopo: string, corBase: string) {
  return new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: corTopo },
    { offset: 1, color: corBase },
  ])
}

interface AzimuteChartProps {
  option: AzimuteChartOption
  height?: number | string
  className?: string
  ariaLabel?: string
  onItemClick?: (params: { name?: string; seriesName?: string; dataIndex?: number; data?: unknown }) => void
}

export function AzimuteChart({
  option,
  height = 280,
  className,
  ariaLabel,
  onItemClick,
}: AzimuteChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)
  const onItemClickRef = useRef(onItemClick)
  onItemClickRef.current = onItemClick

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const fallbackHeight = typeof height === "number" ? height : 280
    const semLayout = el.clientWidth === 0 || el.clientHeight === 0
    const renderer = semLayout || !suportaCanvas() ? "svg" : "canvas"
    const instance = echarts.init(
      el,
      undefined,
      semLayout
        ? { renderer, width: 640, height: fallbackHeight }
        : { renderer, devicePixelRatio: typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
    )
    chartRef.current = instance

    instance.on("click", (params) => {
      onItemClickRef.current?.({
        name: typeof params.name === "string" ? params.name : undefined,
        seriesName: typeof params.seriesName === "string" ? params.seriesName : undefined,
        dataIndex: typeof params.dataIndex === "number" ? params.dataIndex : undefined,
        data: params.data,
      })
    })

    let observer: ResizeObserver | null = null
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (el.clientWidth > 0 && el.clientHeight > 0) {
          instance.resize()
        }
      })
      observer.observe(el)
    }

    return () => {
      observer?.disconnect()
      instance.dispose()
      chartRef.current = null
    }
  }, [height])

  useEffect(() => {
    const instance = chartRef.current
    if (!instance) return
    instance.setOption(option, { notMerge: true, lazyUpdate: false })
  }, [option])

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className={cn("w-full select-none", className)}
      style={{ height: typeof height === "number" ? `${height}px` : height }}
    />
  )
}
