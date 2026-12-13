"use client"

import { format, isSameDay, isToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { CalendarX2, Clock, Plus } from "lucide-react"

import {
  capitalizar,
  diaAtendeFiltro,
  type FiltroCalendario,
  type ResumoPendenciaDia,
} from "@/components/calendar/calendario-utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { lerData } from "@/lib/datas"
import { paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { CalendarDayReport } from "@/types/reports"

interface ListaDoMesProps {
  daysData: CalendarDayReport[]
  pendenciasPorDia: Map<string, ResumoPendenciaDia>
  selectedDate: Date
  maiorVolumeCentavos: number
  filtro: FiltroCalendario
  carregando: boolean
  onSelecionarDia: (date: Date) => void
  onLimparFiltro: () => void
  onLancarNoDia: (date: Date) => void
}

export function ListaDoMes({
  daysData,
  pendenciasPorDia,
  selectedDate,
  maiorVolumeCentavos,
  filtro,
  carregando,
  onSelecionarDia,
  onLimparFiltro,
  onLancarNoDia,
}: ListaDoMesProps) {
  if (carregando) {
    return (
      <div className="space-y-2 rounded-2xl border border-border/70 bg-card/80 p-4" aria-busy="true">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Skeleton key={idx} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  const diasMapa = new Map(daysData.map((d) => [d.date, d]))
  const todasAsDatas = Array.from(
    new Set([...daysData.map((d) => d.date), ...pendenciasPorDia.keys()])
  ).sort()

  const itensVisiveis = todasAsDatas
    .map((dateStr) => {
      const report = diasMapa.get(dateStr)
      const pendencia = pendenciasPorDia.get(dateStr)
      const entradas = report ? paraCentavos(report.total_incomes) : 0
      const saidas = report ? paraCentavos(report.total_expenses) : 0
      return { dateStr, report, pendencia, entradas, saidas }
    })
    .filter((item) => {
      const temMovimento = item.entradas > 0 || item.saidas > 0 || (item.pendencia?.count ?? 0) > 0
      if (!temMovimento) return false
      return diaAtendeFiltro(filtro, item.entradas, item.saidas)
    })

  if (itensVisiveis.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong bg-card/60 px-6 py-14 text-center">
        <CalendarX2 className="mb-3 h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <h3 className="display-s text-foreground">
          {filtro === "all" ? "Nenhum dia com movimentação no mês" : "Nenhum dia encontrado neste filtro"}
        </h3>
        <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
          {filtro === "all"
            ? "Registre uma entrada ou saída para acompanhar os vencimentos e fechamentos deste mês."
            : "Troque para Todos ou registre um lançamento na data desejada."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {filtro !== "all" && (
            <Button type="button" variant="outline" size="sm" onClick={onLimparFiltro}>
              Ver todos os dias
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => onLancarNoDia(selectedDate)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Lançar no dia selecionado
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-border/70 bg-card/80 p-3 sm:p-4">
      <ul className="space-y-2" aria-label="Dias do mês com movimentação">
        {itensVisiveis.map(({ dateStr, report, pendencia, entradas, saidas }) => {
          const dataLocal = lerData(dateStr)
          const ehHoje = isToday(dataLocal)
          const ehSelecionado = isSameDay(dataLocal, selectedDate)
          const volume = entradas + saidas
          const larguraBarra =
            maiorVolumeCentavos > 0 && volume > 0
              ? Math.max(8, Math.min(100, Math.round((volume / maiorVolumeCentavos) * 100)))
              : 0
          const pctEntrada = volume > 0 ? Math.round((entradas / volume) * 100) : 0

          return (
            <li key={dateStr}>
              <button
                type="button"
                onClick={() => onSelecionarDia(dataLocal)}
                aria-pressed={ehSelecionado}
                className={cn(
                  "flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  ehSelecionado
                    ? "border-gold-line bg-elevated"
                    : "border-border-subtle bg-surface/90 hover:border-border-strong hover:bg-elevated/50"
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={cn(
                      "flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg border font-mono",
                      ehHoje
                        ? "border-gold-line bg-gold text-gold-ink"
                        : "border-border-subtle bg-elevated/60 text-foreground"
                    )}
                  >
                    <span className="text-sm font-semibold leading-none">{format(dataLocal, "dd")}</span>
                    <span className="mt-0.5 text-[10px] uppercase leading-none opacity-80">
                      {capitalizar(format(dataLocal, "EEE", { locale: ptBR })).replace(".", "")}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {capitalizar(format(dataLocal, "EEEE, d 'de' MMMM", { locale: ptBR }))}
                      </span>
                      {ehHoje && (
                        <Badge variant="default" className="text-[10px]">
                          Hoje
                        </Badge>
                      )}
                      {pendencia && pendencia.count > 0 && (
                        <Badge variant="warning" className="gap-1 text-[10px]">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {pendencia.count} {pendencia.count === 1 ? "pendente" : "pendentes"}
                        </Badge>
                      )}
                    </div>

                    {volume > 0 && (
                      <div aria-hidden="true" className="h-1 w-32 overflow-hidden rounded-full bg-border-subtle">
                        <div className="flex h-full overflow-hidden rounded-full" style={{ width: `${larguraBarra}%` }}>
                          {entradas > 0 && <span className="h-full bg-inflow" style={{ width: `${pctEntrada}%` }} />}
                          {saidas > 0 && <span className="h-full bg-outflow" style={{ width: `${100 - pctEntrada}%` }} />}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  {entradas > 0 && (
                    <Valor valor={report?.total_incomes} direcao="entrada" className="text-xs sm:text-sm" />
                  )}
                  {saidas > 0 && (
                    <Valor valor={report?.total_expenses} direcao="saida" className="text-xs sm:text-sm" />
                  )}
                  {report && (
                    <div className="border-l border-border-subtle pl-3 text-right">
                      <span className="block font-mono text-[10px] text-muted-foreground uppercase">Saldo</span>
                      <Valor valor={report.net_amount} className="text-sm font-semibold" />
                    </div>
                  )}
                </div>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
