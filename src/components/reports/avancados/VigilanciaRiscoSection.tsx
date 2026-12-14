"use client"

import Link from "next/link"
import { differenceInDays, format, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import { ArrowRight, Calendar, Clock, Eye, Plus, ShieldCheck, Tag as TagIcon, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Zimi } from "@/components/brand/zimi"
import { ChartEmptyState } from "@/components/dashboard/ChartEmptyState"
import { Granularidade, ItemDaLegenda } from "@/components/dashboard/partes-do-grafico"
import { RecursoBloqueado } from "@/components/planos/recurso-bloqueado"
import { GraficoGastosPorDiaSemana } from "@/components/reports/graficos-avancados"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HelpInfo } from "@/components/ui/help-info"
import { LucideIcon } from "@/components/ui/icon-picker"
import { Skeleton } from "@/components/ui/skeleton"
import { percentualDaMedia, SEM_HISTORICO } from "@/lib/comparacoes"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { corDaSerie } from "@/lib/graficos"
import { cn } from "@/lib/utils"
import { deleteFocusedMonitor } from "@/services/focused-monitors"
import type { AdvancedChartsReport } from "@/types/reports"

const COR_DOS_FIXOS = corDaSerie(1)
const COR_DOS_VARIAVEIS = corDaSerie(2)

const SITUACAO_DO_MONITOR: Record<string, { texto: string; cor: string; barra: string }> = {
  success: { texto: "Econômico", cor: "text-inflow", barra: "bg-inflow" },
  warning: { texto: "Atenção", cor: "text-warn", barra: "bg-warn" },
  error: { texto: "Crítico", cor: "text-outflow", barra: "bg-outflow" },
  neutral: { texto: "Sem histórico", cor: "text-muted-foreground", barra: "bg-border-strong" },
}

const VARIANTE_DO_RISCO: Record<string, "info" | "warning" | "destructive"> = {
  Baixa: "info",
  Média: "warning",
  Alta: "destructive",
}

interface VigilanciaRiscoSectionProps {
  advancedData?: AdvancedChartsReport | null
  isLoading: boolean
  onRefresh: () => void
  onOpenMonitorModal: () => void
}

export function VigilanciaRiscoSection({
  advancedData,
  isLoading,
  onRefresh,
  onOpenMonitorModal,
}: VigilanciaRiscoSectionProps) {
  const risk = advancedData?.risk_analysis
  const fixos = advancedData?.fixed_vs_variable
  const monitores = advancedData?.custom_monitoring ?? []

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Monitor de Foco */}
      <div className="lg:col-span-5">
        <RecursoBloqueado chave="monitor_de_foco" titulo="Monitor de foco" className="h-full">
          <Card className="flex h-full flex-col">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <CardTitle>
                  <h3>Monitor de foco</h3>
                </CardTitle>
                <HelpInfo topic="FOCUSED_MONITOR" />
              </div>
              <CardDescription>O gasto do mês contra a média, por categoria ou marcador</CardDescription>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-4">
              <div className="space-y-4">
                {monitores.length === 0 && (
                  <div className="space-y-1 py-6 text-center">
                    <h4 className="text-sm font-semibold">Nenhum item monitorado.</h4>
                    <p className="text-sm text-muted-foreground">
                      Escolha uma categoria ou um marcador para comparar o mês com a média.
                    </p>
                  </div>
                )}

                {monitores.map((monitor) => {
                  // REL-23: média zero mostra SEM_HISTORICO em vez de porcentagem
                  const percentual = percentualDaMedia(monitor.current_month, monitor.average_month)
                  const semHistorico = percentual === null
                  const situacao = semHistorico
                    ? SITUACAO_DO_MONITOR.neutral
                    : (SITUACAO_DO_MONITOR[monitor.status] ?? SITUACAO_DO_MONITOR.error)

                  return (
                    <div key={monitor.id} className="space-y-3 rounded-lg border border-border p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-elevated"
                            style={{
                              color: monitor.color || (monitor.type === "category" ? "var(--az-serie-2)" : "var(--az-serie-3)"),
                            }}
                          >
                            {monitor.type === "category" ? (
                              <LucideIcon name={monitor.icon || "PieChart"} className="h-4 w-4" />
                            ) : (
                              <TagIcon className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <h4 className="truncate text-sm font-semibold">{monitor.name}</h4>
                            <p className="text-xs text-muted-foreground">{monitor.type === "category" ? "Categoria" : "Marcador"}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <span className={cn("text-sm font-semibold", situacao.cor)}>{situacao.texto}</span>
                            <p className="text-xs text-muted-foreground">Situação no mês</p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 hover:text-outflow"
                            aria-label={`Remover ${monitor.name} do monitor`}
                            title="Remover do monitor"
                            onClick={async () => {
                              try {
                                await deleteFocusedMonitor(monitor.id)
                                toast.success("Item removido do monitor.")
                                onRefresh()
                              } catch (error) {
                                tratarErro(error, { mensagemPadrao: "Não foi possível remover o item. Tente de novo." })
                              }
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      </div>

                      <dl className="grid grid-cols-2 gap-3">
                        <div className="rounded-md bg-elevated p-3">
                          <dt className="label text-muted-foreground">Mês atual</dt>
                          <dd className="value-m mt-1">{formatarMoeda(monitor.current_month)}</dd>
                        </div>
                        <div className="rounded-md bg-elevated p-3">
                          <dt className="label text-muted-foreground">Média histórica</dt>
                          <dd className="value-m mt-1">{formatarMoeda(monitor.average_month)}</dd>
                        </div>
                      </dl>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Progressão</span>
                          <span className="value-m text-foreground">
                            {percentual === null ? SEM_HISTORICO : `${Math.round(percentual)}%`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                          <div
                            className={cn("h-full rounded-full", situacao.barra)}
                            style={{ width: `${percentual === null ? 0 : Math.min(percentual, 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <Button variant="outline" className="h-11 w-full border-dashed" onClick={onOpenMonitorModal}>
                <Plus aria-hidden="true" /> Monitorar categoria ou marcador
              </Button>
            </CardContent>
          </Card>
        </RecursoBloqueado>
      </div>

      {/* Coluna Direita: Fixos vs Variáveis + Análise de Risco (sem border-l) + Hábitos */}
      <div className="space-y-6 lg:col-span-7">
        {/* Fixos vs Variáveis + Análise de Risco */}
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <CardTitle>
                  <h3>Estrutura de gastos e risco</h3>
                </CardTitle>
                <HelpInfo topic="FIXED_VS_VARIABLE" />
              </div>
              <CardDescription>Quanto dos gastos é estrutural vs flexível e estabilidade nos últimos 6 meses</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {fixos?.basis === "expense_classes" && <Badge variant="secondary">Por classe</Badge>}
              {fixos?.is_historical_fallback && <Badge variant="secondary">Média 90d</Badge>}
              <Badge variant={VARIANTE_DO_RISCO[risk?.level ?? "Alta"]}>
                {risk?.level ? `Oscilação ${risk.level}` : "Em cálculo"}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Fixos vs Variáveis */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Fixos e essenciais</span>
                <span>Variáveis</span>
              </div>
              <div
                role="img"
                aria-label={`Fixos: ${formatarMoeda(fixos?.fixed)}. Variáveis: ${formatarMoeda(fixos?.variable)}.`}
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-elevated"
              >
                <div
                  className="h-full"
                  style={{
                    backgroundColor: COR_DOS_FIXOS,
                    width: `${(paraCentavos(fixos?.fixed) / (paraCentavos(fixos?.total) || 1)) * 100}%`,
                  }}
                />
                <div
                  className="h-full"
                  style={{
                    backgroundColor: COR_DOS_VARIAVEIS,
                    width: `${(paraCentavos(fixos?.variable) / (paraCentavos(fixos?.total) || 1)) * 100}%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-fg-secondary">
                <ItemDaLegenda cor={COR_DOS_FIXOS} rotulo={`Fixos: ${formatarMoeda(fixos?.fixed)}`} />
                <ItemDaLegenda cor={COR_DOS_VARIAVEIS} rotulo={`Variáveis: ${formatarMoeda(fixos?.variable)}`} />
              </div>
            </div>

            {/* Análise de risco com Zimi (cartão limpo sem faixa lateral) */}
            <div className="space-y-4 rounded-lg border border-border bg-elevated/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <Zimi
                    estado={risk?.level === "Alta" ? "desvio" : "analisando"}
                    tamanho={40}
                    pousado
                    ignorarPreferencia
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold">Análise de risco</h4>
                      {typeof risk?.volatility_score === "number" && (
                        <span className="font-mono text-xs text-muted-foreground">
                          Volatilidade {risk.volatility_score.toFixed(1).replace(".", ",")}%
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-fg-secondary">
                      {risk?.recommendation || "A análise de risco aparece quando houver lançamentos suficientes no período."}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                {risk?.sensitive_category ? (
                  <Link
                    href={`/transacoes?search=${encodeURIComponent(risk.sensitive_category)}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-fg-secondary hover:text-foreground"
                  >
                    <span>Maior sensibilidade variável: <strong>{risk.sensitive_category}</strong></span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <span className="text-xs text-muted-foreground">Sem foco variável anômalo detectado</span>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/orcamentos">Ajustar Rotas</Link>
                  </Button>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href="/transacoes">Ver Diário</Link>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Hábitos Semanais */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <CardTitle>
                <h3>Hábitos semanais</h3>
              </CardTitle>
              <Granularidade>por dia da semana</Granularidade>
              <HelpInfo topic="WEEKDAY_HABITS" />
            </div>
            <CardDescription>
              {advancedData?.period ? (
                <span className="flex flex-col gap-0.5">
                  <span>Média de gastos por dia da semana</span>
                  <span className="flex items-center gap-1.5 text-xs">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    Análise de {differenceInDays(parseISO(advancedData.period.end_date), parseISO(advancedData.period.start_date)) + 1} dias
                    ({format(parseISO(advancedData.period.start_date), "dd/MM/yy", { locale: ptBR })} — hoje)
                  </span>
                </span>
              ) : (
                "Média de gastos por dia da semana"
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[260px]">
            {isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : !advancedData?.spend_by_weekday ||
              advancedData.spend_by_weekday.length === 0 ||
              advancedData.spend_by_weekday.every((d) => paraCentavos(d.amount) === 0) ? (
              <ChartEmptyState
                type="bar"
                height="100%"
                title="Nenhuma saída neste período."
                description="A média de saídas de cada dia da semana aparece aqui."
                icon={Clock}
              />
            ) : (
              <div className="h-full w-full">
                <GraficoGastosPorDiaSemana
                  dados={advancedData.spend_by_weekday}
                  ariaLabel="Gráfico de barras da média de gastos por dia da semana."
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
