"use client"

import { useEffect, useMemo, useState } from "react"
import { Info, RotateCcw, Sparkles } from "lucide-react"
import { addMonths, differenceInDays, format } from "date-fns"
import { ptBR } from "date-fns/locale"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { MoneyInput } from "@/components/ui/money-input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Slider } from "@/components/ui/slider"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { Goal } from "@/types/goals"

import { GraficoSimuladorDestino } from "./graficos-destino"

interface GoalSimulatorProps {
  goal: Goal | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

const MAX_HORIZONTE_MESES = 120

export function GoalSimulator({ goal, open, onOpenChange }: GoalSimulatorProps) {
  const [extraMonthly, setExtraMonthly] = useState(0)
  const [extraMonthlyStr, setExtraMonthlyStr] = useState("")
  const [initialLumpSum, setInitialLumpSum] = useState(0)
  const [initialLumpSumStr, setInitialLumpSumStr] = useState("")
  const [isChartReady, setIsChartReady] = useState(false)

  useEffect(() => {
    if (!open) {
      setExtraMonthly(0)
      setExtraMonthlyStr("")
      setInitialLumpSum(0)
      setInitialLumpSumStr("")
      setIsChartReady(false)
      return
    }
    const timer = setTimeout(() => setIsChartReady(true), 400)
    return () => {
      clearTimeout(timer)
      setIsChartReady(false)
    }
  }, [open, goal?.id])

  const baseMetrics = useMemo(() => {
    if (!goal) return { dailyAvg: 0, monthlyAvg: 0 }
    const today = new Date()
    const createdAt = new Date(goal.created_at)
    const daysSinceStart = Math.max(1, differenceInDays(today, createdAt))
    const dailyAvg = paraCentavos(goal.current_amount) / 100 / daysSinceStart
    return {
      dailyAvg,
      monthlyAvg: dailyAvg * 30,
    }
  }, [goal])

  const simulation = useMemo(() => {
    if (!goal) return null

    const today = new Date()
    const targetValue = paraCentavos(goal.target_amount) / 100
    const currentValue = paraCentavos(goal.current_amount) / 100
    const remainingAmount = Math.max(0, targetValue - currentValue)

    const currentMonthlyRate = baseMetrics.monthlyAvg
    const currentReachable = remainingAmount === 0 || currentMonthlyRate > 0
    const currentMonthsRemaining =
      remainingAmount === 0
        ? 0
        : currentMonthlyRate > 0
          ? Math.ceil(remainingAmount / currentMonthlyRate)
          : null
    const currentTargetDate =
      currentMonthsRemaining !== null ? addMonths(today, currentMonthsRemaining) : null

    const simulatedMonthlyRate = currentMonthlyRate + extraMonthly
    const simulatedRemaining = Math.max(0, remainingAmount - initialLumpSum)
    const simulatedReachable = simulatedRemaining === 0 || simulatedMonthlyRate > 0
    const simulatedMonthsRemaining =
      simulatedRemaining === 0
        ? 0
        : simulatedMonthlyRate > 0
          ? Math.ceil(simulatedRemaining / simulatedMonthlyRate)
          : null
    const simulatedTargetDate =
      simulatedMonthsRemaining !== null ? addMonths(today, simulatedMonthsRemaining) : null

    const monthsSaved =
      currentReachable &&
      simulatedReachable &&
      currentMonthsRemaining !== null &&
      simulatedMonthsRemaining !== null
        ? Math.max(0, currentMonthsRemaining - simulatedMonthsRemaining)
        : null

    return {
      currentReachable,
      currentMonthsRemaining,
      currentTargetDate,
      simulatedReachable,
      simulatedMonthsRemaining,
      simulatedTargetDate,
      monthsSaved,
      remainingAmount,
    }
  }, [goal, extraMonthly, initialLumpSum, baseMetrics])

  const chartData = useMemo(() => {
    if (!goal || !simulation) return []

    if (!simulation.currentReachable && !simulation.simulatedReachable && initialLumpSum === 0) {
      return []
    }

    const alvo = paraCentavos(goal.target_amount) / 100
    const atual = paraCentavos(goal.current_amount) / 100

    const maxMesesCalculados = Math.max(
      simulation.currentMonthsRemaining ?? 0,
      simulation.simulatedMonthsRemaining ?? 0,
      12
    )
    const totalSteps = Math.min(MAX_HORIZONTE_MESES, maxMesesCalculados)
    const stepSize = Math.max(1, Math.ceil(totalSteps / 12))
    const today = new Date()
    const data = []

    for (let i = 0; i <= totalSteps; i += stepSize) {
      const date = addMonths(today, i)
      const currentVal = Math.min(alvo, atual + baseMetrics.monthlyAvg * i)
      const simulatedVal = Math.min(
        alvo,
        atual + initialLumpSum + (baseMetrics.monthlyAvg + extraMonthly) * i
      )

      data.push({
        name: format(date, "MMM 'de' yyyy", { locale: ptBR }),
        atual: Math.round(currentVal),
        simulado: Math.round(simulatedVal),
      })
    }

    if (totalSteps % stepSize !== 0) {
      const finalDate = addMonths(today, totalSteps)
      data.push({
        name: format(finalDate, "MMM 'de' yyyy", { locale: ptBR }),
        atual: Math.round(Math.min(alvo, atual + baseMetrics.monthlyAvg * totalSteps)),
        simulado: Math.round(
          Math.min(alvo, atual + initialLumpSum + (baseMetrics.monthlyAvg + extraMonthly) * totalSteps)
        ),
      })
    }

    return data
  }, [goal, simulation, baseMetrics, extraMonthly, initialLumpSum])

  if (!goal) return null

  const alvo = Math.max(1, paraCentavos(goal.target_amount) / 100)
  const maxMensalSlider = Math.max(10, Math.round(alvo * 0.5))
  const maxInicialSlider = Math.max(10, Math.round(alvo))
  const stepMensal = Math.max(1, Math.round(maxMensalSlider * 0.02))
  const stepInicial = Math.max(1, Math.round(maxInicialSlider * 0.02))
  const temRitmoAtual = baseMetrics.monthlyAvg > 0
  const temAjustes = extraMonthly > 0 || initialLumpSum > 0

  const handleSliderMensal = (vals: number[]) => {
    const valor = vals[0] ?? 0
    setExtraMonthly(valor)
    setExtraMonthlyStr(valor > 0 ? deCentavos(Math.round(valor * 100)) : "")
  }

  const handleInputMensal = (val: string | null) => {
    setExtraMonthlyStr(val ?? "")
    setExtraMonthly(val ? Math.max(0, paraCentavos(val) / 100) : 0)
  }

  const handleSliderInicial = (vals: number[]) => {
    const valor = vals[0] ?? 0
    setInitialLumpSum(valor)
    setInitialLumpSumStr(valor > 0 ? deCentavos(Math.round(valor * 100)) : "")
  }

  const handleInputInicial = (val: string | null) => {
    setInitialLumpSumStr(val ?? "")
    setInitialLumpSum(val ? Math.max(0, paraCentavos(val) / 100) : 0)
  }

  const limparSimulacao = () => {
    setExtraMonthly(0)
    setExtraMonthlyStr("")
    setInitialLumpSum(0)
    setInitialLumpSumStr("")
  }

  const ariaGrafico =
    simulation && simulation.simulatedTargetDate
      ? simulation.currentTargetDate
        ? `Projeção: no ritmo atual, o destino é alcançado em ${format(simulation.currentTargetDate, "MMMM 'de' yyyy", { locale: ptBR })}; com os ajustes, em ${format(simulation.simulatedTargetDate, "MMMM 'de' yyyy", { locale: ptBR })}`
        : `Projeção simulada: o destino é alcançado em ${format(simulation.simulatedTargetDate, "MMMM 'de' yyyy", { locale: ptBR })}`
      : "Projeção do destino"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl gap-0 overflow-hidden p-0">
        <ScrollArea className="max-h-[90vh]">
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Coluna de ajustes */}
            <div className="space-y-6 border-b border-border p-6 md:col-span-5 md:border-b-0 md:border-r">
              <DialogHeader className="space-y-1 pr-6">
                <p className="label text-muted-foreground">Simulador</p>
                <DialogTitle>Projeção de Trajetória</DialogTitle>
                <DialogDescription>
                  Veja quando o destino{" "}
                  <span className="font-medium text-foreground">{goal.name}</span> é alcançado com
                  aportes extras.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-6">
                {/* Esforço mensal extra */}
                <div className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <Label htmlFor="simulador-esforco-mensal" className="text-sm font-medium">
                        Esforço mensal extra
                      </Label>
                      <p className="text-xs text-muted-foreground">Guardar um pouco mais por mês</p>
                    </div>
                  </div>
                  <MoneyInput
                    id="simulador-esforco-mensal"
                    aria-label="Valor do esforço mensal extra"
                    value={extraMonthlyStr}
                    onValueChange={handleInputMensal}
                  />
                  <Slider
                    aria-label="Esforço mensal extra"
                    value={[Math.min(maxMensalSlider, extraMonthly)]}
                    onValueChange={handleSliderMensal}
                    max={maxMensalSlider}
                    step={stepMensal}
                    className="py-2"
                  />
                  <div className="value-m flex justify-between text-xs text-muted-foreground">
                    <span>R$ 0,00</span>
                    <span>Máx. {formatarMoeda(maxMensalSlider)}</span>
                  </div>
                </div>

                {/* Aporte inicial extra */}
                <div className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <Label htmlFor="simulador-aporte-inicial" className="text-sm font-medium">
                        Aporte inicial extra
                      </Label>
                      <p className="text-xs text-muted-foreground">Usar um dinheiro que sobrou</p>
                    </div>
                  </div>
                  <MoneyInput
                    id="simulador-aporte-inicial"
                    aria-label="Valor do aporte inicial extra"
                    value={initialLumpSumStr}
                    onValueChange={handleInputInicial}
                  />
                  <Slider
                    aria-label="Aporte inicial extra"
                    value={[Math.min(maxInicialSlider, initialLumpSum)]}
                    onValueChange={handleSliderInicial}
                    max={maxInicialSlider}
                    step={stepInicial}
                    className="py-2"
                  />
                  <div className="value-m flex justify-between text-xs text-muted-foreground">
                    <span>R$ 0,00</span>
                    <span>Máx. {formatarMoeda(maxInicialSlider)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-border-subtle bg-elevated/70 p-4">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-fg-secondary">
                  {temRitmoAtual ? (
                    <>
                      O cálculo usa o seu ritmo médio de{" "}
                      <span className="value-m text-foreground">
                        {formatarMoeda(baseMetrics.monthlyAvg)}/mês
                      </span>
                      . Rendimentos de investimento não entram nesta projeção.
                    </>
                  ) : (
                    "Este destino ainda não tem ritmo médio mensal. Informe um esforço mensal extra ou aporte inicial para simular a trajetória."
                  )}
                </p>
              </div>
            </div>

            {/* Coluna de impacto */}
            <div className="flex flex-col justify-between space-y-6 p-6 md:col-span-7">
              <div className="space-y-6">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="display-s">Impacto</h3>
                  {temAjustes && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={limparSimulacao}
                      className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Limpar simulação
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 rounded-2xl border border-border/70 bg-card/80 p-4">
                    <p className="label text-muted-foreground">
                      {temRitmoAtual ? "Tempo economizado" : "Prazo simulado"}
                    </p>
                    <p className="value-l">
                      {temRitmoAtual ? (
                        simulation?.monthsSaved !== null && simulation?.monthsSaved !== undefined ? (
                          <>
                            {simulation.monthsSaved}{" "}
                            <span className="text-sm font-normal text-muted-foreground">
                              {simulation.monthsSaved === 1 ? "mês" : "meses"}
                            </span>
                          </>
                        ) : (
                          "—"
                        )
                      ) : simulation?.simulatedMonthsRemaining !== null &&
                        simulation?.simulatedMonthsRemaining !== undefined ? (
                        <>
                          {simulation.simulatedMonthsRemaining}{" "}
                          <span className="text-sm font-normal text-muted-foreground">
                            {simulation.simulatedMonthsRemaining === 1 ? "mês" : "meses"}
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-2xl border border-border/70 bg-card/80 p-4">
                    <p className="label text-muted-foreground">Nova previsão</p>
                    <p className="value-l">
                      {simulation?.simulatedTargetDate
                        ? format(simulation.simulatedTargetDate, "MMM 'de' yyyy", { locale: ptBR })
                        : "Defina um aporte"}
                    </p>
                  </div>
                </div>

                <section className="space-y-3" aria-labelledby="projecao-da-meta">
                  <div className="flex items-center justify-between gap-3">
                    <h4 id="projecao-da-meta" className="text-sm font-medium">
                      Projeção <span className="text-muted-foreground">· por mês</span>
                    </h4>
                    <div className="flex gap-4 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="h-0 w-4 border-t-2 border-dashed border-fg-muted"
                        />{" "}
                        Atual
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-gold-line" />{" "}
                        Simulado
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex h-[250px] w-full items-center justify-center rounded-2xl border border-border/70 bg-card/80 p-4"
                    role="img"
                    aria-label={ariaGrafico}
                  >
                    {open && isChartReady ? (
                      chartData.length > 0 ? (
                        <GraficoSimuladorDestino
                          dados={chartData}
                          alvo={alvo}
                          ariaLabel={ariaGrafico}
                        />
                      ) : (
                        <div className="flex max-w-xs flex-col items-center gap-2 text-center text-muted-foreground">
                          <Sparkles className="h-5 w-5 text-gold-line" aria-hidden="true" />
                          <p className="text-sm">
                            Informe um esforço mensal extra ou um aporte inicial para projetar quando
                            o destino será alcançado.
                          </p>
                        </div>
                      )
                    ) : (
                      <Skeleton className="h-full w-full" aria-busy="true" />
                    )}
                  </div>
                </section>
              </div>

              <div className="space-y-4 border-t border-border pt-4">
                <p className="text-sm text-fg-secondary" aria-live="polite">
                  {simulation?.simulatedTargetDate ? (
                    temRitmoAtual && simulation.monthsSaved !== null ? (
                      <>
                        Com esses ajustes, o destino é alcançado{" "}
                        <span className="value-m text-foreground">
                          {simulation.monthsSaved} {simulation.monthsSaved === 1 ? "mês" : "meses"}
                        </span>{" "}
                        antes, em{" "}
                        <span className="font-medium text-foreground">
                          {format(simulation.simulatedTargetDate, "MMMM 'de' yyyy", { locale: ptBR })}
                        </span>
                        .
                      </>
                    ) : (
                      <>
                        Com esses ajustes, o destino é alcançado em{" "}
                        <span className="font-medium text-foreground">
                          {format(simulation.simulatedTargetDate, "MMMM 'de' yyyy", { locale: ptBR })}
                        </span>
                        .
                      </>
                    )
                  ) : (
                    "Informe um esforço mensal extra ou um aporte inicial para calcular a previsão de chegada."
                  )}
                </p>
                <div className="flex justify-end">
                  <Button variant="outline" onClick={() => onOpenChange(false)}>
                    Fechar
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
