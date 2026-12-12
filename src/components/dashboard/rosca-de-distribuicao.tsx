"use client"

import { useMemo } from "react"

import {
  AzimuteChart,
  type AzimuteChartOption,
  tooltipBase,
  useChartPalette,
} from "@/components/ui/azimute-chart"
import { formatarMoeda } from "@/lib/dinheiro"

export interface FatiaDaRosca {
  chave: string
  nome: string
  // Texto decimal da API ("100.10"), mostrado com o formatador único
  valor: string | number
  centavos: number
  // Cor do dado do usuário (categoria, classe, tag) ou da série do tema
  cor: string
  // Texto extra no tooltip e na lista ("60,0%")
  extra?: string
  // Nome acessível do botão da linha; sem ele, o texto visível nomeia
  rotulo?: string
  testIdDaCor?: string
  aoClicar: () => void
}

interface RoscaDeDistribuicaoProps {
  fatias: FatiaDaRosca[]
  // Total já formatado, no centro da rosca
  total: string
  rotuloDoTotal?: string
}

// AZ-23 e AZ-29 (DESIGN.md §6): a rosca das distribuições por categoria,
// classe e tag, com a lista ao lado. Cada linha da lista é um botão, então o
// filtro que o clique abre também funciona pelo teclado.
export function RoscaDeDistribuicao({ fatias, total, rotuloDoTotal = "Total" }: RoscaDeDistribuicaoProps) {
  const palette = useChartPalette()

  const maior = fatias.reduce<FatiaDaRosca | null>(
    (atual, fatia) => (!atual || fatia.centavos > atual.centavos ? fatia : atual),
    null,
  )
  const resumo = maior
    ? `Gráfico de rosca. ${rotuloDoTotal}: ${total}, em ${fatias.length} ${fatias.length === 1 ? "parte" : "partes"}. Maior parte: ${maior.nome}, ${formatarMoeda(maior.valor)}.`
    : `Gráfico de rosca. ${rotuloDoTotal}: ${total}.`

  const option = useMemo<AzimuteChartOption>(
    () => ({
      animationDuration: 320,
      animationDurationUpdate: 220,
      animationEasing: "quarticOut",
      tooltip: {
        ...tooltipBase(palette),
        trigger: "item",
        formatter: (params: unknown) => {
          const idx = (params as { dataIndex?: number }).dataIndex
          const fatia = typeof idx === "number" ? fatias[idx] : undefined
          if (!fatia) return ""
          const detalhe = fatia.extra ? `${formatarMoeda(fatia.valor)} · ${fatia.extra}` : formatarMoeda(fatia.valor)
          return `<div style="display:flex;align-items:center;gap:8px;">
            <span style="width:8px;height:8px;border-radius:999px;background:${fatia.cor};flex-shrink:0;"></span>
            <span style="color:${palette.textSecondary};">${fatia.nome}</span>
            <span style="font-family:${palette.fontMono};font-weight:600;color:${palette.textPrimary};margin-left:6px;">${detalhe}</span>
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
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          itemStyle: {
            borderRadius: fatias.length > 6 ? 2 : 3,
            borderColor: palette.surface,
            borderWidth: fatias.length > 6 ? 1 : 1.5,
          },
          emphasis: {
            scale: true,
            scaleSize: 4,
          },
          data: fatias.map((fatia) => ({
            name: fatia.nome,
            value: fatia.centavos / 100,
            itemStyle: { color: fatia.cor },
          })),
        },
      ],
    }),
    [fatias, palette],
  )

  return (
    <>
      <div className="relative h-[220px] w-full sm:h-[250px] sm:flex-1 lg:h-[280px]" style={{ minWidth: 0 }}>
        <AzimuteChart
          option={option}
          height="100%"
          ariaLabel={resumo}
          className="cursor-pointer"
          onItemClick={({ dataIndex }) => {
            if (typeof dataIndex === "number" && fatias[dataIndex]) {
              fatias[dataIndex].aoClicar()
            }
          }}
        />
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
          <span className="label block text-muted-foreground">{rotuloDoTotal}</span>
          <span className="value-m block">{total}</span>
        </div>
      </div>
      <ul className="custom-scrollbar mt-4 max-h-[250px] w-full shrink-0 space-y-0.5 overflow-y-auto pr-2 sm:mt-0 sm:w-[180px] lg:w-[240px]">
        {fatias.map((fatia) => (
          <li key={fatia.chave}>
            <button
              type="button"
              onClick={fatia.aoClicar}
              aria-label={fatia.rotulo}
              className="group flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left transition-colors duration-fast hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  data-testid={fatia.testIdDaCor}
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: fatia.cor }}
                />
                <span className="truncate text-sm text-fg-secondary group-hover:text-foreground">{fatia.nome}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end">
                <span className="value-m">{formatarMoeda(fatia.valor)}</span>
                {fatia.extra && <span className="text-xs text-muted-foreground">{fatia.extra}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
