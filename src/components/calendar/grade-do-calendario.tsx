"use client"

import { useEffect, useMemo, useRef, type KeyboardEvent } from "react"
import { format, isBefore, isSameDay, isSameMonth, isToday, startOfDay } from "date-fns"
import { Clock, Plus } from "lucide-react"

import {
  DIAS_SEMANA_ABREV,
  DIAS_SEMANA_CURTOS,
  DIAS_SEMANA_EXTENSO,
  diaAtendeFiltro,
  diaPelaTecla,
  intervaloDoMesCalendario,
  rotuloAcessivelDoDia,
  type FiltroCalendario,
  type ResumoPendenciaDia,
} from "@/components/calendar/calendario-utils"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { nomeDoMes, paraApi } from "@/lib/datas"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { CalendarDayReport } from "@/types/reports"

interface GradeDoCalendarioProps {
  month: number
  year: number
  selectedDate: Date
  daysMap: Map<string, CalendarDayReport>
  pendenciasPorDia: Map<string, ResumoPendenciaDia>
  maiorVolumeCentavos: number
  filtro: FiltroCalendario
  carregando: boolean
  onSelecionarDia: (date: Date) => void
  onIrAoPainel: () => void
  onLancarNoDia: (date: Date) => void
}

export function GradeDoCalendario({
  month,
  year,
  selectedDate,
  daysMap,
  pendenciasPorDia,
  maiorVolumeCentavos,
  filtro,
  carregando,
  onSelecionarDia,
  onIrAoPainel,
  onLancarNoDia,
}: GradeDoCalendarioProps) {
  const mesAtual = useMemo(() => new Date(year, month - 1, 1), [month, year])
  const semanas = useMemo(() => {
    const todosOsDias = intervaloDoMesCalendario(month, year)
    return Array.from({ length: todosOsDias.length / 7 }, (_, i) => todosOsDias.slice(i * 7, i * 7 + 7))
  }, [month, year])

  const gradeRef = useRef<HTMLDivElement>(null)
  const focarDepois = useRef(false)
  const selectedKey = paraApi(selectedDate)
  const inicioDeHoje = startOfDay(new Date())

  useEffect(() => {
    if (!focarDepois.current) return
    focarDepois.current = false
    gradeRef.current?.querySelector<HTMLElement>(`[data-dia="${selectedKey}"]`)?.focus()
  }, [selectedKey])

  const aoTeclar = (evento: KeyboardEvent<HTMLDivElement>) => {
    if (evento.target instanceof HTMLElement && !evento.target.matches("[role=gridcell]")) return
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault()
      onIrAoPainel()
      return
    }
    const seguinte = diaPelaTecla(selectedDate, evento.key)
    if (!seguinte) return
    evento.preventDefault()
    focarDepois.current = true
    onSelecionarDia(seguinte)
  }

  return (
    <div className="min-w-0 rounded-2xl border border-border/70 bg-card/80 p-3 sm:p-4">
      <div
        ref={gradeRef}
        role="grid"
        aria-label={`Calendário de ${nomeDoMes(month)} de ${year}`}
        aria-busy={carregando}
        onKeyDown={aoTeclar}
        className="space-y-1.5 sm:space-y-2"
      >
        <div role="row" className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {DIAS_SEMANA_ABREV.map((rotulo, indice) => (
            <div
              key={rotulo}
              role="columnheader"
              className={cn(
                "px-1 pb-1 text-center font-mono text-[11px] font-medium tracking-wider uppercase",
                indice === 0 || indice === 6 ? "text-fg-muted" : "text-fg-secondary"
              )}
            >
              <span aria-hidden="true" className="hidden sm:inline">
                {rotulo}
              </span>
              <span aria-hidden="true" className="sm:hidden">
                {DIAS_SEMANA_CURTOS[indice]}
              </span>
              <span className="sr-only">{DIAS_SEMANA_EXTENSO[indice]}</span>
            </div>
          ))}
        </div>

        <div
          key={`${year}-${month}`}
          className="space-y-1.5 transition-opacity duration-150 sm:space-y-2"
        >
          {semanas.map((semana, idxSemana) => (
            <div key={`${year}-${month}-${idxSemana}`} role="row" className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {semana.map((date) => {
                const noMes = isSameMonth(date, mesAtual)
                if (!noMes) {
                  return <div key={date.toISOString()} role="gridcell" aria-hidden="true" />
                }

                const dateKey = paraApi(date)
                const dayData = daysMap.get(dateKey)
                const pendencia = pendenciasPorDia.get(dateKey)
                const ehHoje = isToday(date)
                const ehSelecionado = isSameDay(date, selectedDate)
                const ehFimDeSemana = date.getDay() === 0 || date.getDay() === 6
                const ehPassado = isBefore(startOfDay(date), inicioDeHoje)

                const entradasCentavos = dayData ? paraCentavos(dayData.total_incomes) : 0
                const saidasCentavos = dayData ? paraCentavos(dayData.total_expenses) : 0
                const temEntrada = entradasCentavos > 0
                const temSaida = saidasCentavos > 0
                const pendenciasQtd = pendencia?.count ?? 0
                const atendeFiltro = diaAtendeFiltro(filtro, entradasCentavos, saidasCentavos)

                const volumeDia = entradasCentavos + saidasCentavos
                const larguraBarraPct =
                  maiorVolumeCentavos > 0 && volumeDia > 0
                    ? Math.max(12, Math.min(100, Math.round((volumeDia / maiorVolumeCentavos) * 100)))
                    : 0
                const pctEntrada = volumeDia > 0 ? Math.round((entradasCentavos / volumeDia) * 100) : 0

                const rotulo = rotuloAcessivelDoDia(
                  date,
                  dayData,
                  pendencia,
                  formatarMoeda,
                  entradasCentavos,
                  saidasCentavos,
                )

                return (
                  <div
                    key={dateKey}
                    role="gridcell"
                    data-dia={dateKey}
                    tabIndex={ehSelecionado ? 0 : -1}
                    aria-selected={ehSelecionado}
                    aria-current={ehHoje ? "date" : undefined}
                    aria-label={rotulo}
                    onClick={() => onSelecionarDia(date)}
                    className={cn(
                      "group relative flex min-h-[68px] min-w-0 cursor-pointer flex-col rounded-xl border p-1.5 text-left transition-[border-color,box-shadow,background-color,opacity] duration-fast outline-none sm:min-h-[108px] sm:p-2.5",
                      ehFimDeSemana ? "bg-elevated/35" : "bg-surface/90",
                      ehSelecionado
                        ? "border-gold-line bg-elevated ring-2 ring-gold/25"
                        : "border-border-subtle hover:border-border-strong hover:bg-elevated/50",
                      !atendeFiltro && "opacity-40",
                      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    )}
                  >
                    {/* Topo da célula: número do dia, Hoje e indicador de pendência */}
                    <div aria-hidden="true" className="flex items-center justify-between gap-1">
                      <span
                        className={cn(
                          "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 font-mono text-xs font-semibold tabular-nums",
                          ehHoje
                            ? "bg-gold text-gold-ink"
                            : ehPassado
                              ? "text-fg-muted"
                              : "text-foreground"
                        )}
                      >
                        {format(date, "d")}
                      </span>

                      <div className="flex items-center gap-1">
                        {pendenciasQtd > 0 ? (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-full bg-warn/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-warn"
                            title={`${pendenciasQtd} ${pendenciasQtd === 1 ? "pendente" : "pendentes"}`}
                          >
                            <Clock className="h-2.5 w-2.5 shrink-0" />
                            <span className="hidden sm:inline">{pendenciasQtd}</span>
                          </span>
                        ) : ehHoje ? (
                          <span className="hidden font-mono text-[10px] font-semibold tracking-wider text-gold-line uppercase sm:inline">
                            Hoje
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Corpo da célula */}
                    <div aria-hidden="true" className="mt-1.5 flex min-h-0 flex-1 flex-col">
                      {carregando ? (
                        <div className="mt-auto space-y-1">
                          <Skeleton className="hidden h-3 w-14 sm:block" />
                          <Skeleton className="h-1.5 w-full rounded-full" />
                        </div>
                      ) : temEntrada || temSaida ? (
                        <>
                          {/* Mobile: pontos de sinalização sem poluir */}
                          <div className="mt-auto flex items-center justify-center gap-1 pb-0.5 sm:hidden">
                            {temEntrada && <span className="h-1.5 w-1.5 rounded-full bg-inflow" />}
                            {temSaida && <span className="h-1.5 w-1.5 rounded-full bg-outflow" />}
                          </div>

                          {/* Desktop: valores alinhados + barra proporcional */}
                          <div className="mt-auto hidden flex-col items-end gap-0.5 sm:flex">
                            {temEntrada && (
                              <Valor
                                valor={dayData?.total_incomes}
                                direcao="entrada"
                                semMoeda
                                className="max-w-full truncate text-xs font-medium leading-tight"
                              />
                            )}
                            {temSaida && (
                              <Valor
                                valor={dayData?.total_expenses}
                                direcao="saida"
                                semMoeda
                                className="max-w-full truncate text-xs font-medium leading-tight"
                              />
                            )}
                            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-border-subtle">
                              <div
                                className="flex h-full overflow-hidden rounded-full"
                                style={{ width: `${larguraBarraPct}%` }}
                              >
                                {temEntrada && (
                                  <span
                                    className="h-full bg-inflow"
                                    style={{ width: `${pctEntrada}%` }}
                                  />
                                )}
                                {temSaida && (
                                  <span
                                    className="h-full bg-outflow"
                                    style={{ width: `${100 - pctEntrada}%` }}
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        </>
                      ) : !ehPassado ? (
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-label={`Lançar em ${format(date, "dd/MM/yyyy")}`}
                          onClick={(evento) => {
                            evento.stopPropagation()
                            onLancarNoDia(date)
                          }}
                          className={cn(
                            "mt-auto hidden items-center gap-1 self-start rounded-md px-1.5 py-0.5 text-[11px] font-medium text-gold-line hover:bg-gold/10 sm:inline-flex",
                            ehSelecionado ? "visible" : "invisible group-hover:visible"
                          )}
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          Lançar
                        </button>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
