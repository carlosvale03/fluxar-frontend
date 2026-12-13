"use client"

import { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  ArrowDownLeft,
  CalendarClock,
  Clock,
  History,
  PiggyBank,
  RefreshCw,
  TrendingUp,
  Zap,
} from "lucide-react"
import { addDays, differenceInCalendarDays, differenceInDays, format, isAfter } from "date-fns"
import { ptBR } from "date-fns/locale"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AnelDeProgresso } from "@/components/ui/medicao"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { useAuth } from "@/hooks/use-auth"
import { lerData } from "@/lib/datas"
import { formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn, getAbsoluteUrl } from "@/lib/utils"
import { goalsService } from "@/services/goals"
import { Goal, GoalTransaction } from "@/types/goals"

import { GraficoEvolucaoDestino } from "./graficos-destino"

interface GoalDetailsProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  goal: Goal | null
  onOpenHistory: () => void
  onOpenDeposit: () => void
  onOpenSimulator: () => void
  onOpenWithdraw: () => void
  // META-11: depois de o usuário confirmar o aviso da correção
  onCorrectionDismissed?: () => void
}

export function GoalDetails({
  open,
  onOpenChange,
  goal,
  onOpenHistory,
  onOpenDeposit,
  onOpenSimulator,
  onOpenWithdraw,
  onCorrectionDismissed,
}: GoalDetailsProps) {
  const [history, setHistory] = useState<GoalTransaction[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isChartReady, setIsChartReady] = useState(false)
  const [authError, setAuthError] = useState(false)
  // META-11: o aviso da correção some depois do "Entendi"
  const [correcaoVista, setCorrecaoVista] = useState(false)
  const { user } = useAuth()

  useEffect(() => {
    setCorrecaoVista(false)
  }, [goal?.id])

  const confirmarCorrecao = async () => {
    if (!goal) return
    try {
      await goalsService.dismissCorrection(goal.id)
      setCorrecaoVista(true)
      onCorrectionDismissed?.()
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível confirmar o aviso da correção. Tente de novo." })
    }
  }

  useEffect(() => {
    if (open && goal && user) {
      void fetchHistory()
      // Pequeno atraso para permitir que a animação do modal termine e o layout se estabilize
      const timer = setTimeout(() => {
        setIsChartReady(true)
      }, 500)
      return () => {
        clearTimeout(timer)
        setIsChartReady(false)
      }
    }
  }, [open, goal, user])

  const fetchHistory = async () => {
    if (!goal || !user) return
    try {
      setIsLoading(true)
      setAuthError(false)
      // O gráfico usa a maior página do histórico (CONTRATO-03)
      const data = await goalsService.getHistory(goal.id, 1, 100)
      setHistory(data.results ?? [])
    } catch (error) {
      if ((error as { response?: { status?: number } }).response?.status === 401) {
        setAuthError(true)
      } else {
        // CONTRATO-33: nenhuma falha silenciosa
        tratarErro(error, {
          mensagemPadrao: "Não foi possível carregar o histórico. Tente de novo.",
          tentarDeNovo: fetchHistory,
        })
      }
    } finally {
      setIsLoading(false)
    }
  }

  const chartData = useMemo(() => {
    if (!goal || !goal.created_at) return []

    // 1. Definir Intervalo: Desde a criação ou primeira transação até hoje
    // CONTRATO-24: a data do aporte não tem hora; lida no dia gravado
    const historyDates = history.map((tx) => lerData(tx.date).getTime())
    const firstTxDate = historyDates.length > 0 ? new Date(Math.min(...historyDates)) : new Date()
    const goalCreationDate = new Date(goal.created_at)

    const startDate = new Date(Math.min(goalCreationDate.getTime(), firstTxDate.getTime()))
    const today = new Date()

    const diffDays = Math.max(0, differenceInCalendarDays(today, startDate))

    // 2. Agrupar transações por data (YYYY-MM-DD), em centavos (CONTRATO-16)
    const txByDate: Record<string, number> = {}
    history.forEach((tx) => {
      const dateStr = format(lerData(tx.date), "yyyy-MM-dd")
      const amount = paraCentavos(tx.amount) * (tx.type === "WITHDRAWAL" ? -1 : 1)
      txByDate[dateStr] = (txByDate[dateStr] ?? 0) + amount
    })

    // 3. Gerar pontos diários preenchendo as lacunas
    const points = []
    let currentAccumulatedBalance = 0

    for (let i = 0; i <= diffDays; i++) {
      const currentDate = addDays(startDate, i)
      const dateStr = format(currentDate, "yyyy-MM-dd")

      if (txByDate[dateStr]) {
        currentAccumulatedBalance += txByDate[dateStr]
      }

      points.push({
        date: format(currentDate, "dd/MM"),
        fullDate: currentDate,
        balance: Math.max(0, currentAccumulatedBalance) / 100,
      })
    }

    // Filtro de densidade inteligente (máximo ~60 pontos para clareza)
    if (points.length > 60) {
      const step = Math.ceil(points.length / 60)
      return points.filter((_, idx) => idx % step === 0 || idx === points.length - 1)
    }

    return points
  }, [goal, history])

  const insights = useMemo(() => {
    if (!goal) return null

    const today = new Date()
    const createdAt = new Date(goal.created_at)
    const daysSinceStart = Math.max(1, differenceInDays(today, createdAt))

    const dailyAvg = paraCentavos(goal.current_amount) / 100 / daysSinceStart
    const monthlyAvg = dailyAvg * 30

    const remaining = (paraCentavos(goal.target_amount) - paraCentavos(goal.current_amount)) / 100
    let estimatedEndDate = null
    let status: "positive" | "negative" | "neutral" = "neutral"

    if (dailyAvg > 0 && remaining > 0) {
      const daysToFinish = Math.ceil(remaining / dailyAvg)
      estimatedEndDate = addDays(today, daysToFinish)

      if (goal.target_date) {
        const targetDate = lerData(goal.target_date)
        status = isAfter(targetDate, estimatedEndDate) ? "positive" : "negative"
      }
    }

    return {
      monthlyAvg,
      estimatedEndDate,
      status,
      daysSinceStart,
    }
  }, [goal])

  if (!goal) return null

  const concluida = goal.status === "COMPLETED"
  const percentual = goal.progress_percentage ?? 0
  const percentualLimitado = Math.min(percentual, 100)
  const percentualBarra = percentual > 0 ? Math.min(100, Math.max(4, Math.round(percentual))) : 0
  const targetDate = goal.target_date ? lerData(goal.target_date) : null
  const temSaldoParaResgate = paraCentavos(goal.current_amount) > 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 overflow-hidden p-0">
        <ScrollArea className="max-h-[90vh]">
          {goal.image && (
            <div
              aria-hidden="true"
              className="relative flex h-40 w-full items-center justify-center overflow-hidden border-b border-border bg-elevated/60 sm:h-44"
            >
              <div
                className="absolute inset-0 scale-110 bg-cover bg-center opacity-25 blur-xl"
                style={{ backgroundImage: `url(${getAbsoluteUrl(goal.image)})` }}
              />
              <img
                src={getAbsoluteUrl(goal.image)}
                alt=""
                loading="lazy"
                className="relative z-10 h-full w-full object-contain p-3"
              />
            </div>
          )}

          <div className="space-y-6 p-6">
            <DialogHeader className="space-y-2 pr-8">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={concluida ? "success" : "destino"}>
                  {concluida ? "Alcançado" : "Em andamento"}
                </Badge>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Criado em {format(new Date(goal.created_at), "dd 'de' MMM, yyyy", { locale: ptBR })}
                </span>
                {targetDate && (
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    Prazo: {format(targetDate, "MMM 'de' yyyy", { locale: ptBR })}
                  </span>
                )}
              </div>
              <DialogTitle className="display-m">{goal.name}</DialogTitle>
              <DialogDescription>{goal.description || "Sem descrição."}</DialogDescription>
            </DialogHeader>

            {goal.correction && !correcaoVista && (
              <Alert
                variant="warning"
                role="status"
                className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>
                  <p>{`O valor deste destino foi corrigido de ${formatarMoeda(goal.correction.before)} para ${formatarMoeda(goal.correction.after)}.`}</p>
                </AlertDescription>
                <Button size="sm" variant="outline" className="shrink-0" onClick={confirmarCorrecao}>
                  Entendi
                </Button>
              </Alert>
            )}

            {/* Resumo consolidado do destino */}
            <div className="space-y-4 rounded-2xl border border-border/70 bg-card/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <AnelDeProgresso percentual={percentual} nome={goal.name} tamanho={64} />
                  <div>
                    <p className={cn("value-l", concluida && "text-inflow")}>
                      {formatarPercentual(percentualLimitado)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {concluida
                        ? "Destino alcançado"
                        : `Faltam ${formatarMoeda(goal.amount_remaining)}`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                <div
                  className="h-full rounded-full transition-all duration-fast"
                  style={{
                    width: `${percentualBarra}%`,
                    background: concluida
                      ? "var(--az-inflow)"
                      : "linear-gradient(90deg, var(--az-gold), var(--az-inflow))",
                  }}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
                  <p className="label text-muted-foreground">Já guardado</p>
                  <Valor valor={goal.current_amount} direcao="neutro" tamanho="l" className="mt-1 block" />
                </div>
                <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
                  <p className="label text-muted-foreground">Objetivo</p>
                  <Valor valor={goal.target_amount} direcao="neutro" tamanho="l" className="mt-1 block" />
                </div>
                <div className="rounded-xl border border-border-subtle bg-surface p-3.5">
                  <p className="label text-muted-foreground">Faltam</p>
                  <Valor valor={goal.amount_remaining} direcao="neutro" tamanho="l" className="mt-1 block" />
                </div>
              </div>
            </div>

            {/* Evolução do saldo */}
            <section
              className="space-y-3 rounded-2xl border border-border/70 bg-card/80 p-5"
              aria-labelledby="evolucao-da-meta"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 id="evolucao-da-meta" className="display-s">
                  Evolução do saldo{" "}
                  <span className="text-sm font-normal text-muted-foreground">· por dia</span>
                </h3>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-gold-line" /> Real
                </span>
              </div>
              <div className="flex h-[220px] min-h-[220px] w-full items-center justify-center rounded-xl border border-border-subtle bg-surface p-3">
                {open && isChartReady && !isLoading ? (
                  history.length > 0 ? (
                    <GraficoEvolucaoDestino
                      dados={chartData}
                      alvo={goal.target_date ? paraCentavos(goal.target_amount) / 100 : null}
                      ariaLabel={`Evolução do saldo do destino ${goal.name}: ${formatarMoeda(goal.current_amount)} de ${formatarMoeda(goal.target_amount)}`}
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-center text-muted-foreground">
                      <History className="h-5 w-5" aria-hidden="true" />
                      <span className="text-sm">
                        {authError
                          ? "Não foi possível carregar o histórico."
                          : "Sem histórico suficiente para o gráfico."}
                      </span>
                      {authError && (
                        <Button variant="outline" size="sm" onClick={fetchHistory}>
                          <RefreshCw aria-hidden="true" /> Tentar de novo
                        </Button>
                      )}
                    </div>
                  )
                ) : (
                  <Skeleton className="h-full w-full" aria-busy="true" />
                )}
              </div>
            </section>

            {/* Ritmo e previsão */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5 rounded-2xl border border-border/70 bg-card/80 p-4">
                <p className="label flex items-center gap-1.5 text-muted-foreground">
                  <Zap className="h-3.5 w-3.5 text-gold-line" aria-hidden="true" /> Velocidade
                </p>
                <p className="text-xs text-muted-foreground">Economia média</p>
                <p className="value-l">{formatarMoeda(insights?.monthlyAvg ?? 0)}/mês</p>
              </div>

              <div className="space-y-1.5 rounded-2xl border border-border/70 bg-card/80 p-4">
                <p className="label flex items-center gap-1.5 text-muted-foreground">
                  <TrendingUp className="h-3.5 w-3.5 text-gold-line" aria-hidden="true" /> Previsão real
                </p>
                <p className="text-xs text-muted-foreground">Término estimado</p>
                <p className="value-l">
                  {concluida
                    ? "Alcançado"
                    : insights?.estimatedEndDate
                      ? format(insights.estimatedEndDate, "MMM 'de' yyyy", { locale: ptBR })
                      : "Sem ritmo para estimar"}
                </p>
                {insights?.status === "positive" && (
                  <p className="text-xs font-medium text-inflow">Antes do prazo</p>
                )}
                {insights?.status === "negative" && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-warn">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Depois do prazo
                  </p>
                )}
              </div>
            </div>

            {/* Ações: a primária é guardar; as outras ficam em contorno */}
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <Button className="flex-1" onClick={onOpenDeposit} disabled={concluida}>
                <PiggyBank aria-hidden="true" /> Guardar
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onClick={onOpenWithdraw}
                disabled={!temSaldoParaResgate}
              >
                <ArrowDownLeft aria-hidden="true" /> Resgatar
              </Button>
              <Button variant="outline" onClick={onOpenHistory}>
                <History aria-hidden="true" /> Histórico
              </Button>
              <Button variant="ghost" onClick={onOpenSimulator}>
                <TrendingUp aria-hidden="true" /> Projetar trajetória
              </Button>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
