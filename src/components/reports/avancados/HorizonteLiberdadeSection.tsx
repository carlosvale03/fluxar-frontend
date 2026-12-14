"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { ArrowRight, Calendar, PieChart as PieIcon, Plus, Search, ShieldCheck, Target, TrendingUp } from "lucide-react"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { Zimi } from "@/components/brand/zimi"
import { ChartEmptyState } from "@/components/dashboard/ChartEmptyState"
import { Granularidade, ItemDaLegenda } from "@/components/dashboard/partes-do-grafico"
import {
  GraficoAlocacaoAtivos,
  GraficoAportesResgates,
  GraficoProjecaoLiberdade,
} from "@/components/reports/graficos-avancados"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HelpInfo } from "@/components/ui/help-info"
import { Skeleton } from "@/components/ui/skeleton"
import { Slider } from "@/components/ui/slider"
import { lerData } from "@/lib/datas"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { COR_DE_ENTRADA, COR_DE_SAIDA, COR_DO_PREVISTO } from "@/lib/graficos"
import { AccountType } from "@/types/accounts"
import type { AdvancedChartsReport } from "@/types/reports"

const ROTULO_ORIGEM_GASTO: Record<string, { rotulo: string; href: string; cta: string }> = {
  invoice: { rotulo: "Fatura", href: "/cartoes", cta: "Abrir Cartões" },
  recurring: { rotulo: "Recorrente", href: "/transacoes/recorrentes", cta: "Ver Recorrentes" },
  pending: { rotulo: "Agendado", href: "/transacoes?status=PENDING", cta: "Ver pendências" },
}

function simularJurosCompostos(pv: number, pmt: number) {
  const taxaMensal = Math.pow(1.08, 1 / 12) - 1
  return [1, 5, 10, 20].map((years) => {
    const meses = years * 12
    const fv = pv * Math.pow(1 + taxaMensal, meses) + pmt * ((Math.pow(1 + taxaMensal, meses) - 1) / taxaMensal)
    return {
      years,
      label: `${years} ${years === 1 ? "Ano" : "Anos"}`,
      value: fv.toFixed(2),
    }
  })
}

interface HorizonteLiberdadeSectionProps {
  advancedData?: AdvancedChartsReport | null
  isLoading: boolean
  onReloadInvestments: () => void
}

export function HorizonteLiberdadeSection({
  advancedData,
  isLoading,
  onReloadInvestments,
}: HorizonteLiberdadeSectionProps) {
  const [aporteExtra, setAporteExtra] = useState(0)

  const investments = advancedData?.investment_analysis
  const nextBig = advancedData?.next_big_expense
  const contasAtivasCount = investments?.active_accounts_count ?? investments?.asset_allocation?.length ?? 0

  const basePv = useMemo(() => paraCentavos(investments?.total_invested ?? "0") / 100, [investments?.total_invested])
  const basePmt = useMemo(
    () => paraCentavos(investments?.base_monthly_contribution ?? "0") / 100,
    [investments?.base_monthly_contribution],
  )

  const projecaoSimulada = useMemo(() => {
    if (aporteExtra === 0 && (advancedData?.financial_freedom_projection?.length ?? 0) > 0) {
      return advancedData!.financial_freedom_projection!
    }
    if (basePv <= 0 && basePmt + aporteExtra <= 0) {
      return []
    }
    return simularJurosCompostos(basePv, basePmt + aporteExtra)
  }, [advancedData, aporteExtra, basePmt, basePv])

  const projecaoBase = useMemo(() => {
    const lista = advancedData?.financial_freedom_projection ?? []
    if (lista.length > 0) return lista
    return simularJurosCompostos(basePv, basePmt)
  }, [advancedData?.financial_freedom_projection, basePmt, basePv])

  const ganhoExtra20Anos = useMemo(() => {
    if (aporteExtra <= 0 || projecaoSimulada.length === 0 || projecaoBase.length === 0) return 0
    const finalSimulado = paraCentavos(projecaoSimulada[projecaoSimulada.length - 1].value)
    const finalBase = paraCentavos(projecaoBase[projecaoBase.length - 1].value)
    return Math.max(0, finalSimulado - finalBase) / 100
  }, [aporteExtra, projecaoBase, projecaoSimulada])

  const origem = ROTULO_ORIGEM_GASTO[nextBig?.source_type ?? "pending"] ?? ROTULO_ORIGEM_GASTO.pending

  return (
    <div className="space-y-6">
      {/* Linha 1: Próximo Grande Gasto detalhado + Análise Patrimonial */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="flex flex-col justify-between lg:col-span-4">
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gold-line" aria-hidden="true" />
                <CardTitle>
                  <h3>Próximo grande gasto</h3>
                </CardTitle>
                <HelpInfo topic="NEXT_BIG_EXPENSE" />
              </div>
              <CardDescription>Maior pico previsto nos próximos 45 dias</CardDescription>
            </div>
            {!isLoading && nextBig && (
              <Badge variant={nextBig.source_type === "invoice" ? "warning" : "secondary"}>{origem.rotulo}</Badge>
            )}
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-4">
            {isLoading ? (
              <div className="space-y-3" aria-busy="true">
                <Skeleton className="h-9 w-36" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : !nextBig ? (
              <div className="rounded-lg border border-dashed border-border p-4 text-center">
                <p className="text-sm font-medium">Sem picos previstos</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Nenhum vencimento ou padrão acima da sua média nos próximos 45 dias.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <p className="value-l">{formatarMoeda(nextBig.amount)}</p>
                  <div className="space-y-1 rounded-lg border border-border bg-elevated/40 p-3 text-xs">
                    <p className="font-semibold text-foreground">{nextBig.description}</p>
                    <p className="text-muted-foreground">
                      Categoria: {nextBig.category} · Previsão:{" "}
                      <span className="font-mono text-foreground">{format(lerData(nextBig.date), "dd/MM/yyyy")}</span>
                    </p>
                  </div>
                </div>
                <Button variant="outline" size="sm" className="w-full justify-between" asChild>
                  <Link href={origem.href}>
                    <span>{origem.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <CardTitle>
                  <h3>Análise patrimonial</h3>
                </CardTitle>
                <HelpInfo topic="INVESTMENT_ANALYSIS" />
              </div>
              <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>Consolidação automática de contas de</span>
                <Badge variant="secondary">investimento</Badge>
                {investments?.has_investments_account && (
                  <span className="inline-flex items-center gap-1 text-inflow">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Monitorando {contasAtivasCount} {contasAtivasCount === 1 ? "conta" : "contas"}
                  </span>
                )}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            {isLoading ? (
              <Skeleton className="h-[260px] w-full" />
            ) : !investments?.has_investments_account ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border-strong px-6 py-10 text-center">
                <Search className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                <div className="max-w-md space-y-1">
                  <h4 className="display-s">Nenhuma conta de investimento ativa.</h4>
                  <p className="text-sm text-muted-foreground">
                    Crie uma conta do tipo Investimento para separar os aportes do fluxo de caixa do mês.
                  </p>
                </div>
                <AccountFormDialog
                  defaultType={AccountType.INVESTMENT}
                  onSuccess={onReloadInvestments}
                  trigger={
                    <Button>
                      <Plus aria-hidden="true" /> Criar conta de investimento
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Alocação por conta */}
                <div className="space-y-4 lg:col-span-5">
                  <div className="relative h-[200px]" style={{ minWidth: 0 }}>
                    {!investments.asset_allocation || investments.asset_allocation.length === 0 ? (
                      <ChartEmptyState
                        type="pie"
                        height="100%"
                        title="Nenhum valor nas contas de investimento."
                        description="A divisão entre as contas aparece aqui."
                        icon={PieIcon}
                      />
                    ) : (
                      <>
                        <div className="h-full w-full">
                          <GraficoAlocacaoAtivos
                            dados={investments.asset_allocation}
                            ariaLabel={`Gráfico de rosca da alocação por conta. Total investido: ${formatarMoeda(investments.total_invested)}.`}
                          />
                        </div>
                        <div className="pointer-events-none absolute left-1/2 top-1/2 w-[110px] -translate-x-1/2 -translate-y-1/2 text-center">
                          <span className="label block truncate text-muted-foreground">Total investido</span>
                          <span className="value-m block">{formatarMoeda(investments.total_invested)}</span>
                        </div>
                      </>
                    )}
                  </div>
                  <ul className="divide-y divide-border">
                    {investments.asset_allocation.map((item, i) => (
                      <li key={i} className="flex items-center justify-between py-1.5 text-sm">
                        <span className="flex items-center gap-2">
                          <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                          {item.name}
                        </span>
                        <span className="value-m">{formatarMoeda(item.value)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Aportes e Resgates */}
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="flex items-center gap-2 text-sm font-semibold">
                      Aportes e resgates
                      <Granularidade>por mês</Granularidade>
                    </h4>
                    <div className="flex items-center gap-3">
                      <ItemDaLegenda cor={COR_DE_ENTRADA} rotulo="Aportes" />
                      <ItemDaLegenda cor={COR_DE_SAIDA} rotulo="Resgates" />
                    </div>
                  </div>
                  <div className="h-[250px] overflow-hidden rounded-md border border-border p-3" style={{ minWidth: 0 }}>
                    {!investments.monthly_history || investments.monthly_history.length === 0 ? (
                      <ChartEmptyState
                        type="bar"
                        height="100%"
                        title="Nenhum aporte neste período."
                        description="Os aportes e resgates de cada mês aparecem aqui."
                        icon={TrendingUp}
                      />
                    ) : (
                      <div className="h-full w-full">
                        <GraficoAportesResgates
                          dados={investments.monthly_history}
                          ariaLabel="Gráfico de barras de aportes e resgates por mês."
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Linha 2: Simulador Interativo de Liberdade Financeira */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <CardTitle>
                <h3>Simulador de liberdade</h3>
              </CardTitle>
              <Granularidade>por ano</Granularidade>
              <HelpInfo topic="PROJECTION" />
            </div>
            <CardDescription>
              Projeção composta (8% ao ano) pelo seu aporte líquido atual ({formatarMoeda(basePmt)}/mês) + simulação extra
            </CardDescription>
          </div>
          <ItemDaLegenda cor={COR_DO_PREVISTO} rotulo="Estimado" tracejado />
        </CardHeader>

        <CardContent className="space-y-5">
          {/* Controle interativo em tempo real */}
          <div className="grid grid-cols-1 gap-4 rounded-lg border border-border bg-elevated/40 p-4 md:grid-cols-12 md:items-center">
            <div className="space-y-2 md:col-span-7">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">E se você aportar a mais por mês?</span>
                <span className="font-mono font-semibold text-gold">+ {formatarMoeda(aporteExtra)}/mês</span>
              </div>
              <Slider
                aria-label="Simular aporte mensal adicional"
                min={0}
                max={2000}
                step={50}
                value={[aporteExtra]}
                onValueChange={(val) => setAporteExtra(val[0] ?? 0)}
              />
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Ritmo atual</span>
                <span>+R$ 1.000</span>
                <span>+R$ 2.000</span>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-md border border-border bg-card/80 p-3 md:col-span-5">
              <div className="flex items-center gap-3">
                <Zimi estado="destino" tamanho={36} pousado ignorarPreferencia />
                <div className="text-xs">
                  {aporteExtra > 0 ? (
                    <p className="text-fg-secondary">
                      Em 20 anos, esse reforço soma{" "}
                      <strong className="font-mono text-inflow">+{formatarMoeda(ganhoExtra20Anos)}</strong> ao patrimônio.
                    </p>
                  ) : (
                    <p className="text-fg-secondary">
                      Deslize para simular quanto um aporte extra acelera seus Destinos.
                    </p>
                  )}
                </div>
              </div>
              <Button variant="outline" size="sm" className="w-full justify-between" asChild>
                <Link href="/metas">
                  <span>Aportar em um Destino</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="h-[240px]" style={{ minWidth: 0 }}>
            {projecaoSimulada.length === 0 ? (
              <ChartEmptyState
                type="area"
                height="100%"
                title="Nenhum aporte para projetar."
                description="Use o simulador acima ou registre um aporte em investimentos para ver a curva de longo prazo."
                icon={TrendingUp}
              />
            ) : (
              <div className="h-full w-full">
                <GraficoProjecaoLiberdade
                  dados={projecaoSimulada}
                  ariaLabel={`Gráfico de linha da projeção de patrimônio por ano, estimada. Último ponto: ${projecaoSimulada[projecaoSimulada.length - 1].label}, ${formatarMoeda(projecaoSimulada[projecaoSimulada.length - 1].value)}.`}
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
