"use client"

import { useRef, type KeyboardEvent } from "react"
import { CalendarDays, Check, ChevronLeft, ChevronRight, List } from "lucide-react"

import type { FiltroCalendario, VisaoCalendario } from "@/components/calendar/calendario-utils"
import { Button } from "@/components/ui/button"
import { MonthPicker } from "@/components/ui/month-picker"
import { nomeDoMes } from "@/lib/datas"
import { cn } from "@/lib/utils"

interface BarraDoCalendarioProps {
  month: number
  year: number
  visao: VisaoCalendario
  filtro: FiltroCalendario
  diasComMovimento: number
  carregando: boolean
  ehMesAtualComHojeSelecionado: boolean
  onPrevMonth: () => void
  onNextMonth: () => void
  onSelectMonth: (month: number, year: number) => void
  onHoje: () => void
  onTrocarVisao: (visao: VisaoCalendario) => void
  onTrocarFiltro: (filtro: FiltroCalendario) => void
}

const OPCOES_FILTRO: { valor: FiltroCalendario; rotulo: string }[] = [
  { valor: "all", rotulo: "Todos" },
  { valor: "incomes", rotulo: "Entradas" },
  { valor: "expenses", rotulo: "Saídas" },
]

const OPCOES_VISAO: { valor: VisaoCalendario; rotulo: string; icone: typeof CalendarDays }[] = [
  { valor: "mes", rotulo: "Mês", icone: CalendarDays },
  { valor: "lista", rotulo: "Lista", icone: List },
]

export function BarraDoCalendario({
  month,
  year,
  visao,
  filtro,
  diasComMovimento,
  carregando,
  ehMesAtualComHojeSelecionado,
  onPrevMonth,
  onNextMonth,
  onSelectMonth,
  onHoje,
  onTrocarVisao,
  onTrocarFiltro,
}: BarraDoCalendarioProps) {
  const botoesVisao = useRef<Record<VisaoCalendario, HTMLButtonElement | null>>({
    mes: null,
    lista: null,
  })

  const aoTeclarVisao = (evento: KeyboardEvent<HTMLDivElement>) => {
    if (
      evento.key !== "ArrowRight" &&
      evento.key !== "ArrowLeft" &&
      evento.key !== "ArrowUp" &&
      evento.key !== "ArrowDown"
    ) {
      return
    }
    evento.preventDefault()
    const proxima: VisaoCalendario = visao === "mes" ? "lista" : "mes"
    onTrocarVisao(proxima)
    botoesVisao.current[proxima]?.focus()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {/* Navegação de mês + Hoje */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-11 w-10 shrink-0 rounded-xl"
            onClick={onPrevMonth}
            aria-label="Mês anterior"
            title="Mês anterior"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>

          <MonthPicker currentMonth={month} currentYear={year} onSelect={onSelectMonth} />

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-11 w-10 shrink-0 rounded-xl"
            onClick={onNextMonth}
            aria-label="Próximo mês"
            title="Próximo mês"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={onHoje}
            disabled={ehMesAtualComHojeSelecionado}
            className="ml-1 h-11 rounded-xl px-4"
          >
            Hoje
          </Button>
        </div>

        {/* Filtros rápidos + alternador Mês / Lista */}
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Filtrar dias do mês" className="flex flex-wrap items-center gap-1.5">
            {OPCOES_FILTRO.map((opcao) => {
              const ativo = filtro === opcao.valor
              return (
                <Button
                  key={opcao.valor}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={ativo}
                  onClick={() => onTrocarFiltro(opcao.valor)}
                  className={cn(
                    "h-9 rounded-full px-3 text-xs transition-colors duration-fast",
                    ativo ? "border-gold-line bg-elevated text-foreground" : "text-fg-secondary"
                  )}
                >
                  {ativo && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {opcao.rotulo}
                </Button>
              )
            })}
          </div>

          <div
            role="radiogroup"
            aria-label="Visão do calendário"
            onKeyDown={aoTeclarVisao}
            className="inline-flex rounded-xl border border-border bg-surface p-0.5"
          >
            {OPCOES_VISAO.map((opcao) => {
              const Icone = opcao.icone
              const escolhida = visao === opcao.valor
              return (
                <button
                  key={opcao.valor}
                  ref={(el) => {
                    botoesVisao.current[opcao.valor] = el
                  }}
                  type="button"
                  role="radio"
                  aria-checked={escolhida}
                  tabIndex={escolhida ? 0 : -1}
                  onClick={() => onTrocarVisao(opcao.valor)}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    escolhida
                      ? "bg-elevated text-foreground shadow-xs"
                      : "text-fg-secondary hover:text-foreground"
                  )}
                >
                  <Icone className="h-3.5 w-3.5" aria-hidden="true" />
                  {opcao.rotulo}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <p aria-live="polite" className="font-medium text-fg-secondary">
          {carregando
            ? `Carregando ${nomeDoMes(month)} de ${year}…`
            : `${diasComMovimento} ${diasComMovimento === 1 ? "dia com movimentação" : "dias com movimentação"} em ${nomeDoMes(month)}`}
        </p>

        <div aria-hidden="true" className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-inflow" />
            Entradas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-outflow" />
            Saídas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-warn" />
            Com pendência
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gold" />
            Hoje
          </span>
        </div>
      </div>
    </div>
  )
}
