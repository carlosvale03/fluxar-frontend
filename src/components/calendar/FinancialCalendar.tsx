"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import axios from "axios"
import { endOfMonth, isSameDay, isSameMonth, startOfMonth } from "date-fns"
import { toast } from "sonner"

import { BarraDoCalendario } from "@/components/calendar/barra-do-calendario"
import { CalendarioResumo } from "@/components/calendar/calendario-resumo"
import type {
  FiltroCalendario,
  ResumoPendenciaDia,
  VisaoCalendario,
} from "@/components/calendar/calendario-utils"
import { GradeDoCalendario } from "@/components/calendar/grade-do-calendario"
import { ListaDoMes } from "@/components/calendar/lista-do-mes"
import { PainelDoDia } from "@/components/calendar/painel-do-dia"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { lerData, paraApi } from "@/lib/datas"
import { paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { api } from "@/services/apiClient"
import type { CalendarDayReport } from "@/types/reports"
import type { Transaction } from "@/types/transactions"

interface FinancialCalendarProps {
  month: number
  year: number
  daysData: CalendarDayReport[]
  totalIncome?: string
  totalExpense?: string
  isLoading?: boolean
  selectedDate?: Date
  onSelectDate?: (date: Date) => void
  onPrevMonth?: () => void
  onNextMonth?: () => void
  onSelectMonth?: (month: number, year: number) => void
  onHoje?: () => void
  onAtualizar?: () => void
}

export function FinancialCalendar({
  month,
  year,
  daysData,
  totalIncome,
  totalExpense,
  isLoading = false,
  selectedDate: selectedDateProp,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onSelectMonth,
  onHoje,
  onAtualizar,
}: FinancialCalendarProps) {
  const { abrirRegistro } = useRegistroGlobal()

  const [selectedDateInterna, setSelectedDateInterna] = useState<Date>(() => {
    const hoje = new Date()
    return hoje.getMonth() + 1 === month && hoje.getFullYear() === year
      ? hoje
      : new Date(year, month - 1, 1)
  })
  const selectedDate = selectedDateProp ?? selectedDateInterna

  const [visao, setVisao] = useState<VisaoCalendario>("mes")
  const [filtro, setFiltro] = useState<FiltroCalendario>("all")

  const [transacoesDia, setTransacoesDia] = useState<Transaction[]>([])
  const [carregandoDia, setCarregandoDia] = useState(false)
  const [erroDia, setErroDia] = useState<string | null>(null)
  const [efetivandoId, setEfetivandoId] = useState<string | null>(null)

  const [pendenciasPorDia, setPendenciasPorDia] = useState<Map<string, ResumoPendenciaDia>>(
    () => new Map()
  )
  const [versaoPendencias, setVersaoPendencias] = useState(0)

  const tituloPainelRef = useRef<HTMLHeadingElement | null>(null)
  const diaApiSelecionado = paraApi(selectedDate)

  const selecionarDia = useCallback(
    (novaData: Date) => {
      if (onSelectDate) {
        onSelectDate(novaData)
      } else {
        setSelectedDateInterna(novaData)
      }
    },
    [onSelectDate]
  )

  const irAoPainel = useCallback(() => {
    const titulo = tituloPainelRef.current
    if (!titulo) return
    titulo.focus({ preventScroll: true })
    titulo.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [])

  // Sincroniza data selecionada caso o componente seja usado sem estado controlado
  useEffect(() => {
    if (selectedDateProp) return
    setSelectedDateInterna((atual) => {
      if (atual.getMonth() + 1 === month && atual.getFullYear() === year) return atual
      const hoje = new Date()
      return hoje.getMonth() + 1 === month && hoje.getFullYear() === year
        ? hoje
        : new Date(year, month - 1, 1)
    })
  }, [month, year, selectedDateProp])

  // Carrega transações do dia selecionado
  const carregarTransacoesDia = useCallback(
    async (data: Date, signal?: AbortSignal) => {
      const diaApi = paraApi(data)
      try {
        setCarregandoDia(true)
        setErroDia(null)
        const res = await api.get<{ results?: Transaction[] } | Transaction[]>("/transactions/", {
          params: { startDate: diaApi, endDate: diaApi, page_size: 50 },
          signal,
        })
        if (signal?.aborted) return
        const lista = Array.isArray(res.data) ? res.data : (res.data?.results ?? [])
        setTransacoesDia(lista)
      } catch (error) {
        if (signal?.aborted || axios.isCancel(error)) return
        setErroDia("Não foi possível carregar os lançamentos deste dia.")
        tratarErro(error, {
          mensagemPadrao: "Não foi possível carregar os lançamentos deste dia.",
          tentarDeNovo: () => carregarTransacoesDia(data),
        })
      } finally {
        if (!signal?.aborted) {
          setCarregandoDia(false)
        }
      }
    },
    []
  )

  useEffect(() => {
    const controller = new AbortController()
    void carregarTransacoesDia(selectedDate, controller.signal)
    return () => controller.abort()
  }, [diaApiSelecionado, carregarTransacoesDia, selectedDate, versaoPendencias])

  // Escaneia pendências do mês via /transactions/?startDate=...&endDate=...
  useEffect(() => {
    const controller = new AbortController()
    const inicioMes = paraApi(startOfMonth(new Date(year, month - 1, 1)))
    const fimMes = paraApi(endOfMonth(new Date(year, month - 1, 1)))

    const carregarPendenciasMes = async () => {
      try {
        const res = await api.get<{ results?: Transaction[]; total_pages?: number } | Transaction[]>(
          "/transactions/",
          {
            params: { startDate: inicioMes, endDate: fimMes, page_size: 100, page: 1 },
            signal: controller.signal,
          }
        )
        if (controller.signal.aborted) return

        const listaInicial = Array.isArray(res.data) ? res.data : (res.data?.results ?? [])
        const todas: Transaction[] = [...listaInicial]

        const totalPaginas =
          !Array.isArray(res.data) && typeof res.data?.total_pages === "number"
            ? Math.min(res.data.total_pages, 5)
            : 1

        if (totalPaginas > 1) {
          const extras = await Promise.all(
            Array.from({ length: totalPaginas - 1 }, (_, i) =>
              api.get<{ results?: Transaction[] }>("/transactions/", {
                params: { startDate: inicioMes, endDate: fimMes, page_size: 100, page: i + 2 },
                signal: controller.signal,
              })
            )
          )
          if (controller.signal.aborted) return
          for (const extra of extras) {
            todas.push(...(extra.data?.results ?? []))
          }
        }

        const mapa = new Map<string, ResumoPendenciaDia>()
        for (const tx of todas) {
          if (tx.status !== "PENDING") continue
          const chave = tx.date.slice(0, 10)
          const atual = mapa.get(chave) ?? { count: 0, totalCentavos: 0 }
          mapa.set(chave, {
            count: atual.count + 1,
            totalCentavos: atual.totalCentavos + Math.abs(paraCentavos(tx.amount)),
          })
        }
        setPendenciasPorDia(mapa)
      } catch {
        if (controller.signal.aborted) return
        setPendenciasPorDia(new Map())
      }
    }

    void carregarPendenciasMes()
    return () => controller.abort()
  }, [month, year, versaoPendencias])

  useEffect(() => {
    const aoAtualizarTransacao = () => {
      setVersaoPendencias((v) => v + 1)
    }
    window.addEventListener("azimute:transacao-criada", aoAtualizarTransacao)
    return () => window.removeEventListener("azimute:transacao-criada", aoAtualizarTransacao)
  }, [])

  const efetivarTransacao = async (txId: string) => {
    setEfetivandoId(txId)
    try {
      await api.patch(`/transactions/${txId}/`, { status: "COMPLETED" })
      toast.success("Lançamento efetivado.")
      setVersaoPendencias((v) => v + 1)
      await carregarTransacoesDia(selectedDate)
      window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      onAtualizar?.()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível efetivar o lançamento." })
    } finally {
      setEfetivandoId(null)
    }
  }

  const daysMap = useMemo(() => new Map(daysData.map((d) => [d.date, d])), [daysData])

  const resumoMes = useMemo(() => {
    let somaEntradas = 0
    let somaSaidas = 0
    let diasComEntrada = 0
    let diasComSaida = 0
    let diasComMovimento = 0
    let maiorVolumeCentavos = 0
    let diaPico: { date: string; volumeCentavos: number; netCentavos: number } | null = null

    for (const day of daysData) {
      const entradas = paraCentavos(day.total_incomes)
      const saidas = paraCentavos(day.total_expenses)
      const net = paraCentavos(day.net_amount)
      const volume = entradas + saidas

      somaEntradas += entradas
      somaSaidas += saidas
      if (entradas > 0) diasComEntrada += 1
      if (saidas > 0) diasComSaida += 1
      if (entradas > 0 || saidas > 0) diasComMovimento += 1
      if (volume > maiorVolumeCentavos) maiorVolumeCentavos = volume
      if (volume > 0 && (!diaPico || volume > diaPico.volumeCentavos)) {
        diaPico = { date: day.date, volumeCentavos: volume, netCentavos: net }
      }
    }

    const entradasCentavos = totalIncome !== undefined ? paraCentavos(totalIncome) : somaEntradas
    const saidasCentavos = totalExpense !== undefined ? paraCentavos(totalExpense) : somaSaidas
    const balancoCentavos = entradasCentavos - saidasCentavos

    let pendenciasMesQtd = 0
    let pendenciasMesCentavos = 0
    for (const info of pendenciasPorDia.values()) {
      pendenciasMesQtd += info.count
      pendenciasMesCentavos += info.totalCentavos
    }

    return {
      entradasCentavos,
      saidasCentavos,
      balancoCentavos,
      diasComEntrada,
      diasComSaida,
      diasComMovimento,
      maiorVolumeCentavos,
      diaPico,
      pendenciasMesQtd,
      pendenciasMesCentavos,
    }
  }, [daysData, totalIncome, totalExpense, pendenciasPorDia])

  const hoje = new Date()
  const ehMesAtualComHojeSelecionado =
    isSameMonth(hoje, new Date(year, month - 1, 1)) && isSameDay(hoje, selectedDate)

  const selectedDayData = daysMap.get(diaApiSelecionado)

  const handleNavegarMes = (delta: number) => {
    if (delta < 0 && onPrevMonth) {
      onPrevMonth()
      return
    }
    if (delta > 0 && onNextMonth) {
      onNextMonth()
      return
    }
    const alvo = new Date(year, month - 1 + delta, 1)
    onSelectMonth?.(alvo.getMonth() + 1, alvo.getFullYear())
  }

  return (
    <div className="space-y-6">
      <CalendarioResumo
        month={month}
        entradasCentavos={resumoMes.entradasCentavos}
        saidasCentavos={resumoMes.saidasCentavos}
        balancoCentavos={resumoMes.balancoCentavos}
        diasComEntrada={resumoMes.diasComEntrada}
        diasComSaida={resumoMes.diasComSaida}
        diasComMovimento={resumoMes.diasComMovimento}
        pendenciasMesQtd={resumoMes.pendenciasMesQtd}
        pendenciasMesCentavos={resumoMes.pendenciasMesCentavos}
        diaPico={resumoMes.diaPico}
        filtroAtivo={filtro}
        carregando={isLoading}
        onAlternarFiltro={setFiltro}
        onSelecionarDia={(dateStr) => {
          selecionarDia(lerData(dateStr))
          irAoPainel()
        }}
        onLancar={() => abrirRegistro({ dataInicial: selectedDate })}
      />

      <BarraDoCalendario
        month={month}
        year={year}
        visao={visao}
        filtro={filtro}
        diasComMovimento={resumoMes.diasComMovimento}
        carregando={isLoading}
        ehMesAtualComHojeSelecionado={ehMesAtualComHojeSelecionado}
        onPrevMonth={() => handleNavegarMes(-1)}
        onNextMonth={() => handleNavegarMes(1)}
        onSelectMonth={(m, y) => onSelectMonth?.(m, y)}
        onHoje={() => {
          if (onHoje) {
            onHoje()
          } else {
            const agora = new Date()
            selecionarDia(agora)
            onSelectMonth?.(agora.getMonth() + 1, agora.getFullYear())
          }
        }}
        onTrocarVisao={setVisao}
        onTrocarFiltro={setFiltro}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
        {visao === "mes" ? (
          <GradeDoCalendario
            month={month}
            year={year}
            selectedDate={selectedDate}
            daysMap={daysMap}
            pendenciasPorDia={pendenciasPorDia}
            maiorVolumeCentavos={resumoMes.maiorVolumeCentavos}
            filtro={filtro}
            carregando={isLoading}
            onSelecionarDia={selecionarDia}
            onIrAoPainel={irAoPainel}
            onLancarNoDia={(data) => abrirRegistro({ dataInicial: data })}
          />
        ) : (
          <ListaDoMes
            daysData={daysData}
            pendenciasPorDia={pendenciasPorDia}
            selectedDate={selectedDate}
            maiorVolumeCentavos={resumoMes.maiorVolumeCentavos}
            filtro={filtro}
            carregando={isLoading}
            onSelecionarDia={selecionarDia}
            onLimparFiltro={() => setFiltro("all")}
            onLancarNoDia={(data) => abrirRegistro({ dataInicial: data })}
          />
        )}

        <PainelDoDia
          selectedDate={selectedDate}
          dayData={selectedDayData}
          transacoes={transacoesDia}
          carregando={carregandoDia}
          erro={erroDia}
          efetivandoId={efetivandoId}
          tituloRef={tituloPainelRef}
          className="lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto"
          onTentarDeNovo={() => void carregarTransacoesDia(selectedDate)}
          onEfetivar={(txId) => void efetivarTransacao(txId)}
          onLancarNoDia={(data) => abrirRegistro({ dataInicial: data })}
        />
      </div>
    </div>
  )
}
