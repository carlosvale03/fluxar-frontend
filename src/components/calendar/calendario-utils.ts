import { addDays, addMonths, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek, subDays } from "date-fns"
import { ptBR } from "date-fns/locale"

import type { CalendarDayReport } from "@/types/reports"

export type FiltroCalendario = "all" | "incomes" | "expenses"
export type VisaoCalendario = "mes" | "lista"

export interface ResumoPendenciaDia {
  count: number
  totalCentavos: number
}

export const DIAS_SEMANA_CURTOS = ["D", "S", "T", "Q", "Q", "S", "S"] as const
export const DIAS_SEMANA_ABREV = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const
export const DIAS_SEMANA_EXTENSO = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const

export function capitalizar(texto: string): string {
  if (!texto) return texto
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export function intervaloDoMesCalendario(month: number, year: number): Date[] {
  const primeiroDia = startOfMonth(new Date(year, month - 1, 1))
  const inicioGrade = startOfWeek(primeiroDia, { weekStartsOn: 0 })
  const fimGrade = endOfWeek(endOfMonth(primeiroDia), { weekStartsOn: 0 })
  const dias: Date[] = []
  let cursor = inicioGrade
  while (cursor <= fimGrade) {
    dias.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return dias
}

export function diaPelaTecla(atual: Date, tecla: string): Date | null {
  switch (tecla) {
    case "ArrowLeft":
      return subDays(atual, 1)
    case "ArrowRight":
      return addDays(atual, 1)
    case "ArrowUp":
      return subDays(atual, 7)
    case "ArrowDown":
      return addDays(atual, 7)
    case "Home":
      return startOfWeek(atual, { weekStartsOn: 0 })
    case "End":
      return endOfWeek(atual, { weekStartsOn: 0 })
    case "PageUp":
      return addMonths(atual, -1)
    case "PageDown":
      return addMonths(atual, 1)
    default:
      return null
  }
}

export function diaAtendeFiltro(
  filtro: FiltroCalendario,
  entradasCentavos: number,
  saidasCentavos: number,
): boolean {
  if (filtro === "incomes") return entradasCentavos > 0
  if (filtro === "expenses") return saidasCentavos > 0
  return true
}

export function rotuloAcessivelDoDia(
  date: Date,
  dayData: CalendarDayReport | undefined,
  pendencia: ResumoPendenciaDia | undefined,
  formatarValor: (v: string) => string,
  entradasCentavos: number,
  saidasCentavos: number,
): string {
  const dataPorExtenso = format(date, "d 'de' MMMM", { locale: ptBR })
  const partes: string[] = []
  if (dayData && entradasCentavos > 0) {
    partes.push(`entradas ${formatarValor(dayData.total_incomes)}`)
  }
  if (dayData && saidasCentavos > 0) {
    partes.push(`saídas ${formatarValor(dayData.total_expenses)}`)
  }
  if (pendencia && pendencia.count > 0) {
    partes.push(pendencia.count === 1 ? "1 pendente" : `${pendencia.count} pendentes`)
  }
  return partes.length > 0 ? `${dataPorExtenso}: ${partes.join(", ")}` : `${dataPorExtenso}: sem lançamentos`
}
