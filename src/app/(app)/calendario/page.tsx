"use client"

import { useCallback, useEffect, useState } from "react"
import { Plus } from "lucide-react"

import { FinancialCalendar } from "@/components/calendar/FinancialCalendar"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AvisoDoPlano } from "@/components/planos/recurso-bloqueado"
import { Button } from "@/components/ui/button"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { usePlan } from "@/hooks/use-plan"
import { tratarErro } from "@/lib/erros"
import { getCalendarReport } from "@/services/reports"
import type { CalendarReport } from "@/types/reports"

const TITULO = "Calendário"
const APOIO = "Vencimentos e fechamentos"

// PERM-19: com `calendario` fechado, a tela mostra o aviso do plano e o
// calendário nem é montado, então /reports/calendar/ não é chamado
export default function CalendarPage() {
  const { podeUsar } = usePlan()
  const liberado = podeUsar("calendario")

  if (liberado === null) return null
  if (liberado) return <CalendarioDoMes />

  return (
    <div className="container mx-auto max-w-3xl space-y-6 px-4 py-8 md:px-6">
      <CabecalhoDePagina titulo={TITULO} apoio={APOIO} className="pb-0" />
      <AvisoDoPlano />
    </div>
  )
}

function CalendarioDoMes() {
  const { abrirRegistro } = useRegistroGlobal()
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date())
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear())
  const [report, setReport] = useState<CalendarReport | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const fetchCalendar = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await getCalendarReport(selectedMonth, selectedYear)
      setReport(data)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar o calendário.",
        tentarDeNovo: fetchCalendar,
      })
    } finally {
      setIsLoading(false)
    }
  }, [selectedMonth, selectedYear])

  useEffect(() => {
    void fetchCalendar()
  }, [fetchCalendar])

  useEffect(() => {
    const aoAtualizar = () => {
      void fetchCalendar()
    }
    window.addEventListener("azimute:transacao-criada", aoAtualizar)
    return () => window.removeEventListener("azimute:transacao-criada", aoAtualizar)
  }, [fetchCalendar])

  const escolherMesEAjustarDia = useCallback((month: number, year: number) => {
    setSelectedMonth(month)
    setSelectedYear(year)
    const hoje = new Date()
    if (hoje.getMonth() + 1 === month && hoje.getFullYear() === year) {
      setSelectedDate(hoje)
    } else {
      setSelectedDate(new Date(year, month - 1, 1))
    }
  }, [])

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      escolherMesEAjustarDia(12, selectedYear - 1)
    } else {
      escolherMesEAjustarDia(selectedMonth - 1, selectedYear)
    }
  }

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      escolherMesEAjustarDia(1, selectedYear + 1)
    } else {
      escolherMesEAjustarDia(selectedMonth + 1, selectedYear)
    }
  }

  const handleHoje = () => {
    const hoje = new Date()
    setSelectedMonth(hoje.getMonth() + 1)
    setSelectedYear(hoje.getFullYear())
    setSelectedDate(hoje)
  }

  const handleSelectDate = (data: Date) => {
    setSelectedDate(data)
    const mesDaData = data.getMonth() + 1
    const anoDaData = data.getFullYear()
    if (mesDaData !== selectedMonth || anoDaData !== selectedYear) {
      setSelectedMonth(mesDaData)
      setSelectedYear(anoDaData)
    }
  }

  return (
    <div className="container mx-auto max-w-7xl space-y-6 px-4 py-8 md:px-6">
      <CabecalhoDePagina
        titulo={TITULO}
        apoio={APOIO}
        className="pb-0"
        acoes={
          <Button type="button" onClick={() => abrirRegistro({ dataInicial: selectedDate })}>
            <Plus aria-hidden="true" />
            Novo lançamento
          </Button>
        }
      />

      <FinancialCalendar
        month={selectedMonth}
        year={selectedYear}
        daysData={report?.days ?? []}
        totalIncome={report?.total_income}
        totalExpense={report?.total_expense}
        isLoading={isLoading}
        selectedDate={selectedDate}
        onSelectDate={handleSelectDate}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
        onSelectMonth={escolherMesEAjustarDia}
        onHoje={handleHoje}
        onAtualizar={fetchCalendar}
      />
    </div>
  )
}
