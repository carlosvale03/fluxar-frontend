"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { startOfMonth, startOfYear, subDays } from "date-fns"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowRight, Download, FileSpreadsheet, FileText, Lock, Sparkles, Tag as TagIcon, Wallet } from "lucide-react"
import { toast } from "sonner"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { CategoryDistributionChart } from "@/components/dashboard/CategoryDistributionChart"
import { ClassDistributionChart } from "@/components/dashboard/ClassDistributionChart"
import { DailyCashFlowChart } from "@/components/dashboard/DailyCashFlowChart"
import { MonthlyComparisonChart } from "@/components/dashboard/MonthlyComparisonChart"
import { TagDistributionChart } from "@/components/dashboard/TagDistributionChart"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { NAVEGACAO_MAIS, NAVEGACAO_PRINCIPAL } from "@/components/layout/navegacao"
import { RecursoBloqueado } from "@/components/planos/recurso-bloqueado"
import { ErroDoBloco } from "@/components/reports/erro-do-bloco"
import { FocusSelectionModal } from "@/components/reports/focus-selection-modal"
import { GastosPuxados } from "@/components/reports/GastosPuxados"
import { EvolucaoPatrimonialCard } from "@/components/reports/avancados/EvolucaoPatrimonialCard"
import { GastoDiarioCard } from "@/components/reports/avancados/GastoDiarioCard"
import { HorizonteLiberdadeSection } from "@/components/reports/avancados/HorizonteLiberdadeSection"
import { RadarComprometimentoFuturo } from "@/components/reports/avancados/RadarComprometimentoFuturo"
import { SaudeFinanceiraHero } from "@/components/reports/avancados/SaudeFinanceiraHero"
import { VigilanciaRiscoSection } from "@/components/reports/avancados/VigilanciaRiscoSection"
import type { FilterState } from "@/components/transactions/transaction-filters"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePlan } from "@/hooks/use-plan"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { importExportService } from "@/services/import-export"
import {
  getAdvancedCharts,
  getDashboardSummary,
  getMonthlyComparison,
  getSimpleCharts,
  getTagDistribution,
} from "@/services/reports"
import type {
  AdvancedChartsReport,
  DashboardReport,
  MonthlyComparisonData,
  SimpleChartsReport,
  TagDistributionReport,
} from "@/types/reports"

// Título e linha de apoio da página vêm da navegação (PRODUCT.md §3)
const PAGINA = [...NAVEGACAO_PRINCIPAL, ...NAVEGACAO_MAIS].find((item) => item.href === "/relatorios")!

const PERIODOS = [
  { label: "Mês", value: "this_month" },
  { label: "30 dias", value: "last_30_days" },
  { label: "90 dias", value: "last_90_days" },
  { label: "6 meses", value: "last_6_months" },
  { label: "Ano", value: "this_year" },
]

function filtrosDeExportacao(period: string): FilterState {
  const hoje = new Date()
  let startDate = startOfMonth(hoje)
  if (period === "last_30_days") startDate = subDays(hoje, 30)
  else if (period === "last_90_days") startDate = subDays(hoje, 90)
  else if (period === "last_6_months") startDate = subDays(hoje, 180)
  else if (period === "this_year") startDate = startOfYear(hoje)

  return {
    startDate,
    endDate: hoje,
    type: "ALL",
    categoryIds: [],
    accountId: "ALL",
    date_basis: "report_date",
  }
}

interface AlertaExecutivo {
  titulo: string
  detalhe: string
  cta: string
  href: string
  estado: ZimiEstado
}

export default function ReportsPage() {
  const reduced = useReducedMotion()
  const [simpleData, setSimpleData] = useState<SimpleChartsReport | null>(null)
  const [advancedData, setAdvancedData] = useState<AdvancedChartsReport | null>(null)
  const [summaryData, setSummaryData] = useState<DashboardReport | null>(null)
  const [tagData, setTagData] = useState<TagDistributionReport | null>(null)
  const [monthlyComparison, setMonthlyComparison] = useState<MonthlyComparisonData[]>([])
  const [isLoadingSimple, setIsLoadingSimple] = useState(true)
  const [isLoadingAdvanced, setIsLoadingAdvanced] = useState(false)
  const [isLoadingSummary, setIsLoadingSummary] = useState(true)
  const [isLoadingComparison, setIsLoadingComparison] = useState(true)
  const [isLoadingTags, setIsLoadingTags] = useState(true)
  const [isExporting, setIsExporting] = useState(false)
  const [period, setPeriod] = useState("this_month")
  const [activeTab, setActiveTab] = useState("simple")
  const [selectedDailyMonth, setSelectedDailyMonth] = useState<string | null>(null)
  const [isSelectionModalOpen, setIsSelectionModalOpen] = useState(false)

  // PERM-19 e PERM-26: cada parte travada vem do acesso do /auth/me
  const { podeUsar } = usePlan()
  const avancados = podeUsar("relatorios_avancados")
  const comparacaoMensal = podeUsar("comparacao_mensal")
  const analisePorTag = podeUsar("analise_por_tag")
  const pdfLiberado = podeUsar("exportacao_pdf") !== false
  const xlsxLiberado = podeUsar("exportacao_xlsx") !== false

  // REL-24: cada bloco carrega com o próprio estado isolado
  const [erroSimple, setErroSimple] = useState(false)
  const [erroSummary, setErroSummary] = useState(false)
  const [erroComparison, setErroComparison] = useState(false)
  const [erroTags, setErroTags] = useState(false)
  const [erroAdvanced, setErroAdvanced] = useState(false)

  const fetchAdvanced = async () => {
    if (avancados !== true) return
    setIsLoadingAdvanced(true)
    setErroAdvanced(false)
    try {
      const data = await getAdvancedCharts(period)
      setAdvancedData(data)
    } catch (error) {
      setErroAdvanced(true)
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar as cartas avançadas.", tentarDeNovo: fetchAdvanced })
    } finally {
      setIsLoadingAdvanced(false)
    }
  }

  const fetchSimple = async () => {
    setIsLoadingSimple(true)
    setErroSimple(false)
    try {
      const data = await getSimpleCharts(period)
      setSimpleData(data)
    } catch (error) {
      setErroSimple(true)
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar os gráficos.", tentarDeNovo: fetchSimple })
    } finally {
      setIsLoadingSimple(false)
    }
  }

  const fetchSummary = async () => {
    setIsLoadingSummary(true)
    setErroSummary(false)
    try {
      let days: number | string | undefined = undefined
      if (period === "last_30_days") days = 30
      else if (period === "last_90_days") days = 90
      else if (period === "last_6_months") days = 180
      else if (period === "this_year") days = "year"

      const data = await getDashboardSummary(undefined, undefined, days)
      setSummaryData(data)
    } catch (error) {
      setErroSummary(true)
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar o resumo.", tentarDeNovo: fetchSummary })
    } finally {
      setIsLoadingSummary(false)
    }
  }

  const fetchComparison = async () => {
    if (comparacaoMensal !== true) return
    setIsLoadingComparison(true)
    setErroComparison(false)
    try {
      let months = 6
      if (period === "this_month" || period === "last_30_days") months = 1
      else if (period === "last_90_days") months = 3
      else if (period === "last_6_months") months = 6
      else if (period === "this_year") months = new Date().getMonth() + 1

      const data = await getMonthlyComparison(Math.max(3, months))
      setMonthlyComparison(data)
    } catch (error) {
      setErroComparison(true)
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar a comparação mensal.", tentarDeNovo: fetchComparison })
    } finally {
      setIsLoadingComparison(false)
    }
  }

  const fetchTagDistribution = async () => {
    if (analisePorTag !== true) return
    setIsLoadingTags(true)
    setErroTags(false)
    try {
      const data = await getTagDistribution(undefined, undefined, period)
      setTagData(data)
    } catch (error) {
      setErroTags(true)
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar a análise por marcador.", tentarDeNovo: fetchTagDistribution })
    } finally {
      setIsLoadingTags(false)
    }
  }

  const recarregarInvestimentos = () => {
    void fetchAdvanced()
    void fetchSummary()
  }

  useEffect(() => {
    void fetchSimple()
    void fetchSummary()
  }, [period])

  useEffect(() => {
    void fetchComparison()
  }, [period, comparacaoMensal])

  useEffect(() => {
    void fetchTagDistribution()
  }, [period, analisePorTag])

  useEffect(() => {
    if (activeTab === "advanced") {
      void fetchAdvanced()
    }
  }, [period, activeTab, avancados])

  useEffect(() => {
    if (simpleData?.income_vs_expense && simpleData.income_vs_expense.length > 0) {
      const lastDate = simpleData.income_vs_expense
        .filter((d) => d.full_date)
        .map((d) => d.full_date!)
        .sort()
        .pop()
      if (lastDate) setSelectedDailyMonth(lastDate.substring(0, 7))
    }
  }, [simpleData])

  const availableDailyMonths = Array.from(
    new Set(simpleData?.income_vs_expense?.filter((d) => d.full_date).map((d) => d.full_date!.substring(0, 7)) || []),
  ).sort()

  const exportarRelatorio = async (formato: "pdf" | "xls") => {
    setIsExporting(true)
    try {
      const filtros = filtrosDeExportacao(period)
      const blob =
        formato === "pdf"
          ? await importExportService.exportTransactionsPDF(filtros)
          : await importExportService.exportTransactionsXLS(filtros)
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = formato === "pdf" ? "relatorio_fluxar.pdf" : "relatorio_fluxar.xlsx"
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      toast.success(formato === "pdf" ? "PDF exportado com sucesso." : "Planilha exportada com sucesso.")
    } catch (error) {
      tratarErro(error, { mensagemPadrao: `Não foi possível exportar o relatório em ${formato.toUpperCase()}.` })
    } finally {
      setIsExporting(false)
    }
  }

  // Até 2 alertas de maior peso financeiro para o resumo executivo do Zimi em Avançados
  const alertasZimi = useMemo<AlertaExecutivo[]>(() => {
    const lista: AlertaExecutivo[] = []
    const radarCritico = advancedData?.future_commitment_radar?.find((m) => m.commitment_pct >= 70)
    if (radarCritico) {
      lista.push({
        titulo: `Comprometimento alto em ${radarCritico.label}`,
        detalhe: `${radarCritico.commitment_pct.toFixed(0)}% da renda base já está tomada por faturas, recorrências e pendências.`,
        cta: "Revisar Cartões",
        href: "/cartoes",
        estado: "desvio",
      })
    }

    const liquidez = summaryData?.summary.liquidity_ratio
    if (summaryData && typeof liquidez === "number" && liquidez < 3) {
      lista.push({
        titulo: `Reserva em ${liquidez.toFixed(1).replace(".", ",")} ${liquidez === 1 ? "mês" : "meses"}`,
        detalhe: "Abaixo do colchão mínimo de 3 meses. Reforce um Destino de reserva antes de acelerar gastos livres.",
        cta: "Criar Destino",
        href: "/metas",
        estado: "desvio",
      })
    }

    if (summaryData?.summary.score_breakdown?.budget_status === "unconfigured" && lista.length < 2) {
      lista.push({
        titulo: "Rotas sem limites definidos",
        detalhe: "Os 20 pontos de orçamento ficam zerados até você definir tetos para suas principais categorias.",
        cta: "Definir Rotas",
        href: "/orcamentos",
        estado: "analisando",
      })
    } else if ((summaryData?.budgets?.over_limit_count ?? 0) > 0 && lista.length < 2) {
      const estouros = summaryData!.budgets.over_limit_count
      lista.push({
        titulo: `${estouros} ${estouros === 1 ? "rota acima do limite" : "rotas acima do limite"}`,
        detalhe: "Realocar tetos ou segurar os gastos variáveis dessa categoria recupera pontos no Índice de Rumo.",
        cta: "Ver Rotas",
        href: "/orcamentos",
        estado: "desvio",
      })
    }

    if (lista.length === 0 && summaryData) {
      lista.push({
        titulo: `Mês no rumo · Índice ${summaryData.summary.financial_score}/100`,
        detalhe: `Sobra operacional de ${formatarMoeda(summaryData.summary.operational_surplus ?? summaryData.summary.net_result)} até aqui.`,
        cta: "Aportar em Destino",
        href: "/metas",
        estado: "no-rumo",
      })
    }
    return lista.slice(0, 2)
  }, [advancedData?.future_commitment_radar, summaryData])

  const seletorDePeriodo = (
    <div role="group" aria-label="Período" className="flex items-center gap-0.5 overflow-x-auto rounded-md border border-border bg-card p-0.5 no-scrollbar">
      {PERIODOS.map((p) => (
        <button
          key={p.value}
          type="button"
          aria-pressed={period === p.value}
          onClick={() => setPeriod(p.value)}
          className={cn(
            "h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-sm px-3 text-sm transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            period === p.value
              ? "bg-elevated font-semibold text-foreground ring-1 ring-inset ring-gold-line/60"
              : "text-fg-secondary hover:bg-elevated hover:text-foreground",
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
  )

  const acaoExportar = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={isExporting}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isExporting ? "Exportando..." : "Exportar"}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={!pdfLiberado} onSelect={() => void exportarRelatorio("pdf")}>
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span>Relatório em PDF</span>
          {!pdfLiberado && <Lock className="ml-auto h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!xlsxLiberado} onSelect={() => void exportarRelatorio("xls")}>
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          <span>Planilha em XLSX</span>
          {!xlsxLiberado && <Lock className="ml-auto h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const supportsInView = typeof window !== "undefined" && "IntersectionObserver" in window
  const atoProps = (indice: number) =>
    reduced
      ? {}
      : supportsInView
        ? {
            initial: { opacity: 0, y: 12 },
            whileInView: { opacity: 1, y: 0 },
            viewport: { once: true, amount: 0.08 as const },
            transition: { duration: 0.35, delay: indice * 0.06, ease: "easeOut" as const },
          }
        : {
            initial: { opacity: 0, y: 12 },
            animate: { opacity: 1, y: 0 },
            transition: { duration: 0.35, delay: indice * 0.06, ease: "easeOut" as const },
          }

  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-6 px-4 py-6 md:px-6 md:py-8">
      <CabecalhoDePagina titulo={PAGINA.nome} apoio={PAGINA.apoio} periodo={seletorDePeriodo} acoes={acaoExportar} />

      <Tabs value={activeTab} className="w-full" onValueChange={setActiveTab}>
        <TabsList className="grid w-full max-w-[400px] grid-cols-2">
          <TabsTrigger value="simple">Fundamentais</TabsTrigger>
          <TabsTrigger value="advanced" className="gap-2">
            Avançados {avancados === false && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="simple" className="mt-6 space-y-6">
          <h2 className="sr-only">Fundamentais</h2>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {erroSimple ? (
              <ErroDoBloco titulo="Fluxo e categorias" onTentarDeNovo={fetchSimple} />
            ) : (
              <DailyCashFlowChart
                data={simpleData?.income_vs_expense || []}
                isLoading={isLoadingSimple}
                showMonthSelector={true}
                availableMonths={availableDailyMonths}
                activeMonthStr={selectedDailyMonth}
                onMonthChange={setSelectedDailyMonth}
              />
            )}

            <RecursoBloqueado chave="comparacao_mensal" titulo="Comparação mensal" className="lg:col-span-2">
              {erroComparison ? (
                <ErroDoBloco titulo="Comparação mensal" onTentarDeNovo={fetchComparison} />
              ) : isLoadingComparison ? (
                <>
                  <Skeleton className="h-[350px] w-full" />
                  <Skeleton className="h-[350px] w-full lg:col-span-2" />
                </>
              ) : (
                <>
                  <MonthlyComparisonChart
                    data={monthlyComparison}
                    title="Balanço por mês"
                    description="Entradas e saídas de cada mês"
                    variant="bars"
                    height={350}
                  />

                  <MonthlyComparisonChart
                    data={monthlyComparison}
                    title="Evolução do saldo"
                    description="Entradas menos saídas em cada mês"
                    variant="line"
                    height={350}
                    className="lg:col-span-2"
                  />
                </>
              )}
            </RecursoBloqueado>

            {!erroSimple && (
              <>
                <CategoryDistributionChart
                  title="Saídas por categoria"
                  description="Quanto saiu em cada categoria"
                  data={simpleData?.expense_by_category || []}
                  isLoading={isLoadingSimple}
                  icon={Wallet}
                  startDate={simpleData?.period?.start_date}
                  endDate={simpleData?.period?.end_date}
                />

                <ClassDistributionChart
                  data={simpleData?.expense_by_class || []}
                  isLoading={isLoadingSimple}
                  startDate={simpleData?.period?.start_date}
                  endDate={simpleData?.period?.end_date}
                />

                <CategoryDistributionChart
                  title="Entradas por categoria"
                  description="De onde veio o dinheiro, por categoria"
                  data={simpleData?.income_by_category || []}
                  isLoading={isLoadingSimple}
                  icon={Sparkles}
                  className="lg:col-span-2"
                  startDate={simpleData?.period?.start_date}
                  endDate={simpleData?.period?.end_date}
                />
              </>
            )}

            <RecursoBloqueado chave="analise_por_tag" titulo="Análise por marcador" className="lg:col-span-2">
              {erroTags ? (
                <ErroDoBloco titulo="Análise por marcador" onTentarDeNovo={fetchTagDistribution} className="lg:col-span-2" />
              ) : (
                <>
                  <TagDistributionChart
                    title="Saídas por marcador"
                    description="Quanto saiu em cada marcador"
                    data={tagData?.expense_by_tag || []}
                    uniqueTotal={tagData?.unique_expense_total}
                    isLoading={isLoadingTags}
                    icon={TagIcon}
                    startDate={tagData?.period?.start_date}
                    endDate={tagData?.period?.end_date}
                  />

                  <TagDistributionChart
                    title="Entradas por marcador"
                    description="Quanto entrou em cada marcador"
                    data={tagData?.income_by_tag || []}
                    uniqueTotal={tagData?.unique_income_total}
                    isLoading={isLoadingTags}
                    icon={TagIcon}
                    startDate={tagData?.period?.start_date}
                    endDate={tagData?.period?.end_date}
                  />
                </>
              )}
            </RecursoBloqueado>

            <RecursoBloqueado chave="vinculos" titulo="Gastos puxados" className="lg:col-span-2">
              <GastosPuxados period={period} className="lg:col-span-2" />
            </RecursoBloqueado>
          </div>
        </TabsContent>

        <TabsContent value="advanced" className="mt-6 space-y-8">
          <h2 className="sr-only">Avançados</h2>
          <RecursoBloqueado chave="relatorios_avancados" titulo="Cartas avançadas">
            <div className="space-y-8">
              {/* Resumo executivo Premium Plus com Zimi */}
              {!erroSummary && alertasZimi.length > 0 && (
                <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="font-mono uppercase tracking-wider text-[10px]">
                        Leitura executiva
                      </Badge>
                      <span className="text-xs text-muted-foreground">Prioridades identificadas pelo Zimi</span>
                    </div>
                  </div>
                  <div className={cn("grid grid-cols-1 gap-3", alertasZimi.length > 1 && "md:grid-cols-2")}>
                    {alertasZimi.map((alerta) => (
                      <div
                        key={alerta.titulo}
                        className="flex items-start justify-between gap-3 rounded-md border border-border bg-elevated/40 p-3.5"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <Zimi estado={alerta.estado} tamanho={38} pousado ignorarPreferencia />
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm font-semibold text-foreground">{alerta.titulo}</p>
                            <p className="text-xs text-fg-secondary">{alerta.detalhe}</p>
                          </div>
                        </div>
                        <Button variant="outline" size="sm" className="shrink-0" asChild>
                          <Link href={alerta.href}>
                            <span>{alerta.cta}</span>
                            <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ATO 1 · Diagnóstico de Rumo & Fôlego */}
              <motion.section aria-label="Ato 1: Diagnóstico de Rumo e Fôlego" className="space-y-4" {...atoProps(0)}>
                <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
                  <h3 className="label text-muted-foreground">Ato 1 · Diagnóstico de Rumo & Fôlego</h3>
                  <span className="text-xs text-muted-foreground">O retrato auditável do seu momento atual</span>
                </div>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-8">
                    <SaudeFinanceiraHero
                      summary={summaryData?.summary}
                      budgets={summaryData?.budgets}
                      isLoading={isLoadingSummary}
                      hasError={erroSummary}
                      onRetry={fetchSummary}
                    />
                  </div>
                  <div className="lg:col-span-4">
                    <GastoDiarioCard
                      report={advancedData?.daily_spending_report}
                      isLoading={isLoadingAdvanced && !advancedData}
                    />
                  </div>
                </div>
              </motion.section>

              {erroAdvanced ? (
                <ErroDoBloco titulo="Cartas avançadas" onTentarDeNovo={fetchAdvanced} />
              ) : isLoadingAdvanced && !advancedData ? (
                <div className="space-y-6" aria-busy="true">
                  <p className="sr-only" role="status">Carregando as cartas avançadas.</p>
                  <Skeleton className="h-[360px] w-full" />
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <Skeleton className="h-[340px] w-full" />
                    <Skeleton className="h-[340px] w-full" />
                  </div>
                </div>
              ) : (
                <>
                  {/* ATO 2 · Dinâmica Patrimonial & Comprometimento */}
                  <motion.section aria-label="Ato 2: Dinâmica Patrimonial e Comprometimento" className="space-y-4" {...atoProps(1)}>
                    <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
                      <h3 className="label text-muted-foreground">Ato 2 · Dinâmica Patrimonial & Comprometimento</h3>
                      <span className="text-xs text-muted-foreground">Obrigações contratadas e evolução do saldo líquido</span>
                    </div>
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <div className="lg:col-span-7">
                        <RadarComprometimentoFuturo
                          radar={advancedData?.future_commitment_radar}
                          isLoading={isLoadingAdvanced}
                        />
                      </div>
                      <div className="lg:col-span-5">
                        <EvolucaoPatrimonialCard
                          evolution={advancedData?.net_worth_evolution}
                          isLoading={isLoadingAdvanced}
                        />
                      </div>
                    </div>
                  </motion.section>

                  {/* ATO 3 · Vigilância, Hábitos & Risco */}
                  <motion.section aria-label="Ato 3: Vigilância, Hábitos e Risco" className="space-y-4" {...atoProps(2)}>
                    <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
                      <h3 className="label text-muted-foreground">Ato 3 · Vigilância, Hábitos & Risco</h3>
                      <span className="text-xs text-muted-foreground">Onde monitorar desvios e ajustar a rota de gastos</span>
                    </div>
                    <VigilanciaRiscoSection
                      advancedData={advancedData}
                      isLoading={isLoadingAdvanced}
                      onRefresh={fetchAdvanced}
                      onOpenMonitorModal={() => setIsSelectionModalOpen(true)}
                    />
                  </motion.section>

                  {/* ATO 4 · Horizonte, Investimentos & Próximos Impactos */}
                  <motion.section aria-label="Ato 4: Horizonte, Investimentos e Próximos Impactos" className="space-y-4" {...atoProps(3)}>
                    <div className="flex items-baseline justify-between gap-2 border-b border-border pb-2">
                      <h3 className="label text-muted-foreground">Ato 4 · Horizonte, Investimentos & Próximos Impactos</h3>
                      <span className="text-xs text-muted-foreground">Previsão de caixa e simulação de longo prazo</span>
                    </div>
                    <HorizonteLiberdadeSection
                      advancedData={advancedData}
                      isLoading={isLoadingAdvanced}
                      onReloadInvestments={recarregarInvestimentos}
                    />
                  </motion.section>
                </>
              )}

              <p className="rounded-md border border-border px-4 py-3 text-center text-xs text-muted-foreground">
                Os dados técnicos acima são baseados em projeções de mercado e análise de fluxo histórico.
                Nenhuma informação constitui recomendação direta de investimento.
              </p>
            </div>
          </RecursoBloqueado>
        </TabsContent>
      </Tabs>

      <RecursoBloqueado chave="monitor_de_foco">
        <FocusSelectionModal
          open={isSelectionModalOpen}
          onOpenChange={setIsSelectionModalOpen}
          onSuccess={fetchAdvanced}
        />
      </RecursoBloqueado>
    </div>
  )
}
