"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import { LayoutGroup } from "framer-motion"
import { getDashboardSummary, getSimpleCharts, getMonthlyComparison, getTagDistribution, getActionCenter } from "@/services/reports"
import { DashboardReport, SimpleChartsReport, MonthlyComparisonData, TagDistributionReport, ActionCenterReport } from "@/types/reports"
import { PosicaoHeader } from "@/components/dashboard/PosicaoHeader"
import { DashboardKPIs } from "@/components/dashboard/DashboardKPIs"
import { RumoScoreCard } from "@/components/dashboard/RumoScoreCard"
import {
    BotaoChamarZimi,
    ZimiPousado,
    construirLeiturasDoZimi,
    type ZimiPonto,
} from "@/components/dashboard/ZimiGuia"
import { MonthlyComparisonChart } from "@/components/dashboard/MonthlyComparisonChart"
import { DailyCashFlowChart } from "@/components/dashboard/DailyCashFlowChart"
import { BudgetSummary } from "@/components/dashboard/BudgetSummary"
import { toast } from "sonner"
import { tratarErro, ROTULO_TENTAR_DE_NOVO } from "@/lib/erros"
import { usePlan } from "@/hooks/use-plan"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { useZimiTamanho, type ZimiTamanhoPreset } from "@/hooks/use-zimi-tamanho"
import { RecursoBloqueado } from "@/components/planos/recurso-bloqueado"
import { Skeleton } from "@/components/ui/skeleton"
import { CategoryDistributionChart } from "@/components/dashboard/CategoryDistributionChart"
import { ClassDistributionChart } from "@/components/dashboard/ClassDistributionChart"
import { TagDistributionChart } from "@/components/dashboard/TagDistributionChart"
import {
    AlertCircle,
    ArrowDownCircle,
    ArrowRight,
    ArrowRightLeft,
    ArrowUpCircle,
    ChevronLeft,
    ChevronRight,
    CreditCard as CreditCardIcon,
    ListPlus,
    Plus,
    Receipt,
    RotateCw,
    Settings2,
    Sparkles,
    Tag,
    Target,
    Wallet,
} from "lucide-react"
import { MonthPicker } from "@/components/ui/month-picker"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { HelpInfo } from "@/components/ui/help-info"
import { AnelDeProgresso } from "@/components/ui/medicao"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { OnboardingRumo } from "@/components/dashboard/OnboardingRumo"
import { NAVEGACAO_PRINCIPAL } from "@/components/layout/navegacao"
import {
    DashboardCustomizer,
    DashboardModuleConfig,
    DEFAULT_CONFIG,
    STORAGE_KEY_LAYOUT,
    getInitialConfig,
} from "@/components/dashboard/dashboard-customizer"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { CreditCardItem } from "@/components/cards/credit-card-item"
import type { CreditCard } from "@/types/cards"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { TransactionFormDialog } from "@/components/transactions/transaction-form-dialog"
import { useAvisoDoSalario } from "@/components/salario/AvisoDoSalario"
import { TransferFormDialog } from "@/components/transactions/transfer-form-dialog"
import { CardExpenseFormDialog } from "@/components/transactions/card-expense-form-dialog"
import { InvoicePaymentDialog } from "@/components/transactions/invoice-payment-dialog"
import { CreditCardFormDialog } from "@/components/cards/credit-card-form-dialog"

// Título e linha de apoio da página vêm da navegação (PRODUCT.md §3)
const PAGINA = NAVEGACAO_PRINCIPAL.find((item) => item.href === "/dashboard")!

const LARGE_MODULES = ["CREDIT_MANAGEMENT"]
const MEDIUM_MODULES = [
    "EXPENSE_DISTRIBUTION",
    "CLASS_DISTRIBUTION",
    "INCOME_SOURCE",
    "TAG_EXPENSE_DISTRIBUTION",
    "TAG_INCOME_SOURCE",
    "GOALS_JOURNEY",
]
const SMALL_MODULES = ["MONTHLY_BALANCE", "BUDGET_SUMMARY"]

function getAdaptiveLayout(modules: DashboardModuleConfig[]) {
    const result: { module: DashboardModuleConfig; span: number }[] = []
    let i = 0

    while (i < modules.length) {
        const current = modules[i]
        const next = modules[i + 1]
        const nextNext = modules[i + 2]

        // 3 Pequenos -> 4 + 4 + 4
        if (
            next &&
            nextNext &&
            SMALL_MODULES.includes(current.id) &&
            SMALL_MODULES.includes(next.id) &&
            SMALL_MODULES.includes(nextNext.id)
        ) {
            result.push({ module: current, span: 4 }, { module: next, span: 4 }, { module: nextNext, span: 4 })
            i += 3
            continue
        }

        if (next) {
            // Grande + Pequeno -> 8 + 4
            if (LARGE_MODULES.includes(current.id) && SMALL_MODULES.includes(next.id)) {
                result.push({ module: current, span: 8 }, { module: next, span: 4 })
                i += 2
                continue
            }
            // Pequeno + Grande -> 4 + 8
            if (SMALL_MODULES.includes(current.id) && LARGE_MODULES.includes(next.id)) {
                result.push({ module: current, span: 4 }, { module: next, span: 8 })
                i += 2
                continue
            }
            // Médio/Pequeno + Médio/Pequeno -> 6 + 6
            if (
                (MEDIUM_MODULES.includes(current.id) || SMALL_MODULES.includes(current.id)) &&
                (MEDIUM_MODULES.includes(next.id) || SMALL_MODULES.includes(next.id))
            ) {
                result.push({ module: current, span: 6 }, { module: next, span: 6 })
                i += 2
                continue
            }
            // Grande + Médio -> 6 + 6
            if (LARGE_MODULES.includes(current.id) && MEDIUM_MODULES.includes(next.id)) {
                result.push({ module: current, span: 6 }, { module: next, span: 6 })
                i += 2
                continue
            }
        }

        // Sozinho ou fallback
        result.push({ module: current, span: 12 })
        i++
    }
    return result
}

export default function DashboardPage() {
    const currentDate = new Date()
    const [selectedMonth, setSelectedMonth] = useState<number>(currentDate.getMonth() + 1)
    const [selectedYear, setSelectedYear] = useState<number>(currentDate.getFullYear())

    const [report, setReport] = useState<DashboardReport | null>(null)
    const [charts, setCharts] = useState<SimpleChartsReport | null>(null)
    const [tagCharts, setTagCharts] = useState<TagDistributionReport | null>(null)
    const [monthlyComparison, setMonthlyComparison] = useState<MonthlyComparisonData[]>([])
    const [actionCenter, setActionCenter] = useState<ActionCenterReport | null>(null)

    // Separa carga inicial (skeleton) de troca de período (mantém a tela sem piscar)
    const [isInitialLoading, setIsInitialLoading] = useState(true)
    const [isRefreshing, setIsRefreshing] = useState(false)

    const [isCustomizerOpen, setIsCustomizerOpen] = useState(false)
    const [layoutConfig, setLayoutConfig] = useState<DashboardModuleConfig[]>([])

    // Controle do gráfico principal do Cockpit Central
    const [visaoGrafico, setVisaoGrafico] = useState<"diario" | "evolucao">("diario")

    // Controle do mascote Zimi pousado e voo entre os blocos da tela
    const [zimiPonto, setZimiPonto] = useState<ZimiPonto>("indicadores")
    const [balaoAberto, setBalaoAberto] = useState(true)
    const [zimiVoando, setZimiVoando] = useState(false)
    const vooTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const { preset: tamanhoZimi } = useZimiTamanho()

    // Reserva espaço acima dos KPIs em telas < lg conforme o tamanho escolhido do Zimi
    const margemMobileZimi: Record<ZimiTamanhoPreset, string> = {
        pequeno: "mt-24 sm:mt-24 lg:mt-0",
        medio: "mt-28 sm:mt-32 lg:mt-0",
        grande: "mt-32 sm:mt-40 lg:mt-0",
        destaque: "mt-36 sm:mt-48 lg:mt-0",
    }

    useEffect(() => {
        return () => {
            if (vooTimerRef.current) clearTimeout(vooTimerRef.current)
        }
    }, [])

    // Transaction Dialog States
    const [isFormOpen, setIsFormOpen] = useState(false)
    const [isTransferOpen, setIsTransferOpen] = useState(false)
    const [isCardExpenseOpen, setIsCardExpenseOpen] = useState(false)
    const [isInvoicePaymentOpen, setIsInvoicePaymentOpen] = useState(false)
    const [formType, setFormType] = useState<"INCOME" | "EXPENSE">("INCOME")
    const [isCardFormOpen, setIsCardFormOpen] = useState(false)

    // PERM-19 e PERM-26: comparação mensal, análise por tag e personalização
    const { podeUsar } = usePlan()
    const { abrirRegistro, abrirLote } = useRegistroGlobal()
    const comparacaoMensal = podeUsar("comparacao_mensal")
    const analisePorTag = podeUsar("analise_por_tag")
    const personalizar = podeUsar("personalizar_dashboard")

    const handleOpenForm = (type: "INCOME" | "EXPENSE") => {
        setFormType(type)
        setIsFormOpen(true)
    }

    const handleFormSuccess = () => {
        fetchData()
    }

    // SALARIO-19: lançar um salário recebido abre o aviso da divisão
    const { conferirSalario, avisoDoSalario } = useAvisoDoSalario()

    useEffect(() => {
        setLayoutConfig(getInitialConfig())
    }, [])

    const fetchData = async () => {
        if (comparacaoMensal === null || analisePorTag === null) return
        const primeiraCarga = report === null
        try {
            if (primeiraCarga) setIsInitialLoading(true)
            else setIsRefreshing(true)

            const [reportData, chartsData, comparisonData, tagDistributionData, actionCenterData] = await Promise.all([
                getDashboardSummary(selectedMonth, selectedYear),
                getSimpleCharts(undefined, selectedMonth, selectedYear),
                comparacaoMensal ? getMonthlyComparison(6, selectedMonth, selectedYear) : Promise.resolve([]),
                analisePorTag ? getTagDistribution(selectedMonth, selectedYear) : Promise.resolve(null),
                getActionCenter().catch(() => null),
            ])

            const normalizedCharts = {
                income_vs_expense: chartsData?.income_vs_expense || [],
                expense_by_category: chartsData?.expense_by_category || [],
                income_by_category: chartsData?.income_by_category || [],
                expense_by_class: chartsData?.expense_by_class || [],
                period: chartsData?.period,
            }

            setReport(reportData)
            setCharts(normalizedCharts)
            setMonthlyComparison(comparisonData)
            setTagCharts(tagDistributionData)
            if (actionCenterData) setActionCenter(actionCenterData)
        } catch (error) {
            console.error("Failed to fetch dashboard data", error)
            tratarErro(error, {
                mensagemPadrao: "Não foi possível carregar a visão geral do mês. Verifique a conexão e tente de novo.",
                tentarDeNovo: fetchData,
            })
        } finally {
            setIsInitialLoading(false)
            setIsRefreshing(false)
        }
    }

    const handleLayoutChange = (newConfig: DashboardModuleConfig[]) => {
        setLayoutConfig(newConfig)
        localStorage.setItem(STORAGE_KEY_LAYOUT, JSON.stringify(newConfig))
        toast.success("Blocos atualizados.", {
            description: "A ordem e os blocos visíveis ficam salvos neste navegador.",
        })
    }

    useEffect(() => {
        fetchData()
    }, [selectedMonth, selectedYear, comparacaoMensal, analisePorTag])

    useEffect(() => {
        const aoCriar = () => {
            void fetchData()
        }
        window.addEventListener("azimute:transacao-criada", aoCriar)
        return () => window.removeEventListener("azimute:transacao-criada", aoCriar)
    }, [selectedMonth, selectedYear, comparacaoMensal, analisePorTag])

    const handlePrevMonth = () => {
        if (selectedMonth === 1) {
            setSelectedMonth(12)
            setSelectedYear((prev) => prev - 1)
        } else {
            setSelectedMonth((prev) => prev - 1)
        }
    }

    const handleNextMonth = () => {
        if (selectedMonth === 12) {
            setSelectedMonth(1)
            setSelectedYear((prev) => prev + 1)
        } else {
            setSelectedMonth((prev) => prev + 1)
        }
    }

    const chamarZimi = (ponto: ZimiPonto) => {
        if (ponto !== zimiPonto) {
            setZimiVoando(true)
            if (vooTimerRef.current) clearTimeout(vooTimerRef.current)
            vooTimerRef.current = setTimeout(() => setZimiVoando(false), 760)
        }
        setZimiPonto(ponto)
        setBalaoAberto(true)
    }

    const temLancamentos = useMemo(() => {
        if (!report) return false
        const resumo = report.summary
        return Number(resumo.monthly_income ?? 0) > 0 || Number(resumo.monthly_expense ?? 0) > 0
    }, [report])

    const temRotas = useMemo(() => {
        if (!report) return false
        const acima = report.budgets?.over_limit_count ?? 0
        const perto = report.budgets?.near_limit_count ?? 0
        const ok = report.budgets?.ok_count ?? 0
        return ok + perto + acima > 0
    }, [report])

    const temDadosNoMes = temLancamentos || temRotas

    const leiturasZimi = useMemo(
        () => (report ? construirLeiturasDoZimi(report, temDadosNoMes, actionCenter) : null),
        [report, temDadosNoMes, actionCenter]
    )

    // O período fica sempre à vista no cabeçalho (DESIGN.md §2, princípio 5)
    const periodo = (
        <div className="flex w-full items-center justify-between gap-1 sm:w-auto sm:justify-start">
            <Button
                variant="ghost"
                size="icon"
                className="min-h-11 min-w-11 shrink-0 md:min-h-9 md:min-w-9"
                aria-label="Mês anterior"
                title="Mês anterior"
                onClick={handlePrevMonth}
            >
                <ChevronLeft aria-hidden="true" />
            </Button>
            <MonthPicker
                currentMonth={selectedMonth}
                currentYear={selectedYear}
                onSelect={(month: number, year: number) => {
                    setSelectedMonth(month)
                    setSelectedYear(year)
                }}
            />
            <Button
                variant="ghost"
                size="icon"
                className="min-h-11 min-w-11 shrink-0 md:min-h-9 md:min-w-9"
                aria-label="Próximo mês"
                title="Próximo mês"
                onClick={handleNextMonth}
            >
                <ChevronRight aria-hidden="true" />
            </Button>
        </div>
    )

    // A única ação primária da página: o menu Registrar com os cinco formulários
    const acoes = (
        <div className="flex w-full items-center gap-2 sm:w-auto">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button className="min-h-11 flex-1 sm:min-h-9 sm:flex-none">
                        <Plus aria-hidden="true" /> Registrar
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                    <DropdownMenuLabel className="label text-muted-foreground">Novo lançamento</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => abrirRegistro({ aba: "INCOME" })} className="gap-3">
                        <ArrowUpCircle className="h-4 w-4 text-inflow" aria-hidden="true" />
                        Entrada
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => abrirRegistro({ aba: "EXPENSE" })} className="gap-3">
                        <ArrowDownCircle className="h-4 w-4 text-outflow" aria-hidden="true" />
                        Saída
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => abrirRegistro({ aba: "TRANSFER" })} className="gap-3">
                        <ArrowRightLeft className="h-4 w-4 text-fg-secondary" aria-hidden="true" />
                        Transferência
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => abrirRegistro({ aba: "CARD" })} className="gap-3">
                        <CreditCardIcon className="h-4 w-4 text-fg-secondary" aria-hidden="true" />
                        Gasto no cartão
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setIsInvoicePaymentOpen(true)} className="gap-3">
                        <Receipt className="h-4 w-4 text-fg-secondary" aria-hidden="true" />
                        Pagamento de fatura
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => abrirLote()} className="gap-3">
                        <ListPlus className="h-4 w-4 text-gold-line" aria-hidden="true" />
                        Lançar em lote (L)
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <RecursoBloqueado chave="personalizar_dashboard" compacto>
                <Button
                    variant="outline"
                    size="icon"
                    className="min-h-11 min-w-11 md:min-h-9 md:min-w-9"
                    aria-label="Personalizar a Ponte de Comando"
                    title="Personalizar blocos"
                    onClick={() => setIsCustomizerOpen(true)}
                >
                    <Settings2 aria-hidden="true" />
                </Button>
            </RecursoBloqueado>
        </div>
    )

    const cabecalho = (
        <CabecalhoDePagina titulo={PAGINA.nome} apoio={PAGINA.apoio} periodo={periodo} acoes={acoes} />
    )

    if (isInitialLoading) {
        return (
            <div className="mx-auto w-full max-w-[1240px] space-y-6 px-4 py-6 md:px-6 md:py-8" aria-busy="true">
                <p className="sr-only" role="status">Carregando a visão geral do mês.</p>
                <div className="space-y-2">
                    <Skeleton className="h-8 w-56" />
                    <Skeleton className="h-4 w-40" />
                </div>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div className="space-y-3">
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-12 w-72" />
                        <Skeleton className="h-4 w-80" />
                    </div>
                    <Skeleton className="h-24 w-72 rounded-xl" />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-32 w-full rounded-xl" />
                    ))}
                </div>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <Skeleton className="h-[420px] rounded-xl lg:col-span-8" />
                    <Skeleton className="h-[420px] rounded-xl lg:col-span-4" />
                </div>
            </div>
        )
    }

    if (!report || !leiturasZimi) {
        return (
            <div className="mx-auto w-full max-w-[1240px] px-4 py-6 md:px-6 md:py-8">
                {cabecalho}
                <Card>
                    <CardContent className="flex flex-col items-center gap-4 px-6 py-16 text-center">
                        <AlertCircle className="h-5 w-5 text-outflow" aria-hidden="true" />
                        <div className="space-y-1">
                            <h2 className="display-s">Não foi possível carregar a visão geral do mês.</h2>
                            <p className="text-sm text-muted-foreground">Verifique a conexão e tente de novo.</p>
                        </div>
                        <Button variant="outline" onClick={fetchData}>
                            <RotateCw aria-hidden="true" /> {ROTULO_TENTAR_DE_NOVO}
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    const resumo = report.summary
    const acimaDoLimite = report.budgets?.over_limit_count ?? 0
    const pertoDoLimite = report.budgets?.near_limit_count ?? 0
    const okRotas = report.budgets?.ok_count ?? 0

    const renderZimiEm = (
        ponto: ZimiPonto,
        compacto = false,
        ladoBalao: "esquerda" | "direita" = "esquerda"
    ) => {
        if (zimiPonto !== ponto) return null
        return (
            <ZimiPousado
                leitura={leiturasZimi[ponto]}
                balaoAberto={balaoAberto}
                voando={zimiVoando}
                ladoBalao={ladoBalao}
                onToggleBalao={() => setBalaoAberto((prev) => !prev)}
                onVoltarAoTopo={ponto !== "indicadores" ? () => chamarZimi("indicadores") : undefined}
                compacto={compacto}
            />
        )
    }

    // Controle segmentado do gráfico principal (Fluxo diário | Evolução 6 meses)
    const alternadorCockpit = comparacaoMensal ? (
        <div
            role="tablist"
            aria-label="Modo do gráfico principal"
            className="inline-flex items-center rounded-lg border border-border-subtle bg-elevated p-0.5"
        >
            <button
                type="button"
                role="tab"
                aria-selected={visaoGrafico === "diario"}
                onClick={() => setVisaoGrafico("diario")}
                className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-fast",
                    visaoGrafico === "diario"
                        ? "bg-surface text-foreground shadow-[inset_0_0_0_1px_var(--az-border-strong)]"
                        : "text-fg-secondary hover:text-foreground"
                )}
            >
                Fluxo diário
            </button>
            <button
                type="button"
                role="tab"
                aria-selected={visaoGrafico === "evolucao"}
                onClick={() => setVisaoGrafico("evolucao")}
                className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-fast",
                    visaoGrafico === "evolucao"
                        ? "bg-surface text-foreground shadow-[inset_0_0_0_1px_var(--az-border-strong)]"
                        : "text-fg-secondary hover:text-foreground"
                )}
            >
                Evolução 6 meses
            </button>
        </div>
    ) : null

    const modulosAtivos = (personalizar === false ? DEFAULT_CONFIG : layoutConfig).filter((m) => m.visible)

    return (
        <LayoutGroup>
            <div
                className={cn(
                    "mx-auto w-full max-w-[1240px] space-y-8 overflow-x-clip px-4 py-6 transition-opacity duration-fast md:px-6 md:py-8",
                    isRefreshing && "opacity-75"
                )}
                aria-busy={isRefreshing}
            >
                {cabecalho}

                {/* Trilha inicial progressiva */}
                <OnboardingRumo temLancamentos={temLancamentos} temRotas={temRotas} temDadosNoMes={temDadosNoMes} />

                {/* Faixa 1 + Faixa 2: Posição unificada com Patrimônio + Zimi pousado em camada absoluta sobre os Indicadores */}
                <div className="space-y-4">
                    <PosicaoHeader
                        saldoDisponivel={resumo.total_liquid_balance ?? resumo.total_balance ?? "0.00"}
                        resultadoDoMes={resumo.net_result ?? "0.00"}
                        patrimonioTotal={resumo.net_worth}
                        patrimonioPartes={resumo.net_worth_breakdown}
                        taxaEconomia={resumo.savings_rate}
                        economizadoNoMes={resumo.saved_this_month}
                        slotDireita={
                            zimiPonto !== "indicadores" ? (
                                <BotaoChamarZimi
                                    ativo={false}
                                    rotulo="a visão geral do mês"
                                    onClick={() => chamarZimi("indicadores")}
                                    className="mb-1"
                                />
                            ) : undefined
                        }
                    />

                    <div className={cn("relative", zimiPonto === "indicadores" && margemMobileZimi[tamanhoZimi])}>
                        {renderZimiEm("indicadores", false, "esquerda")}
                        <DashboardKPIs data={resumo} />
                    </div>
                </div>

                {/* Faixa 3: Cockpit Central assimétrico (8 cols gráfico principal + 4 cols Saúde do Rumo) */}
                <section aria-labelledby="titulo-cockpit" className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
                    <h2 id="titulo-cockpit" className="sr-only">
                        Trajetória e saúde do mês
                    </h2>

                    <div className="min-h-[340px] sm:min-h-[400px] lg:col-span-8">
                        {visaoGrafico === "diario" || !comparacaoMensal ? (
                            <DailyCashFlowChart
                                data={charts?.income_vs_expense || []}
                                selectedMonth={selectedMonth}
                                selectedYear={selectedYear}
                                isLoading={false}
                                headerExtra={alternadorCockpit}
                                mostrarZimiEmpty={false}
                                className="h-full"
                            />
                        ) : (
                            <MonthlyComparisonChart
                                data={monthlyComparison}
                                title="Evolução do saldo"
                                description={`Saldo dos últimos ${monthlyComparison.length || 6} meses`}
                                variant="line"
                                height="100%"
                                headerExtra={alternadorCockpit}
                                mostrarZimiEmpty={false}
                                className="h-full"
                            />
                        )}
                    </div>

                    <RumoScoreCard
                        score={resumo.financial_score ?? 0}
                        taxaEconomia={resumo.savings_rate ?? null}
                        liquidez={resumo.liquidity_ratio ?? 0}
                        rotasOk={okRotas}
                        rotasPerto={pertoDoLimite}
                        rotasAcima={acimaDoLimite}
                        temDadosNoMes={temDadosNoMes}
                        acaoCabecalho={
                            <BotaoChamarZimi
                                ativo={zimiPonto === "saude"}
                                rotulo="a saúde do rumo"
                                onClick={() => chamarZimi("saude")}
                            />
                        }
                        zimiSlot={renderZimiEm("saude", true)}
                        className="lg:col-span-4"
                    />
                </section>

                {/* Faixa 4: Análises do mês (blocos curados + personalização) */}
                {modulosAtivos.length > 0 && (
                    <section aria-labelledby="titulo-blocos" className="space-y-4">
                        <div className="flex items-center justify-between gap-3">
                            <h2 id="titulo-blocos" className="display-m text-foreground">
                                Análises do mês
                            </h2>
                            {personalizar && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setIsCustomizerOpen(true)}
                                    className="text-xs text-fg-secondary hover:text-foreground"
                                >
                                    <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Personalizar blocos
                                </Button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-12">
                            {getAdaptiveLayout(modulosAtivos).map(({ module, span }) => {
                                const spanClass =
                                    {
                                        4: "md:col-span-6 lg:col-span-4",
                                        6: "md:col-span-6",
                                        8: "md:col-span-8",
                                        9: "md:col-span-9",
                                        12: "md:col-span-12",
                                    }[span] || "md:col-span-12"

                                switch (module.id) {
                                    case "MONTHLY_BALANCE":
                                        return (
                                            <RecursoBloqueado
                                                key={module.id}
                                                chave="comparacao_mensal"
                                                titulo="Comparação mensal"
                                                className={spanClass}
                                            >
                                                <MonthlyComparisonChart
                                                    data={
                                                        monthlyComparison.length > 0
                                                            ? [monthlyComparison[monthlyComparison.length - 1]]
                                                            : []
                                                    }
                                                    title="Balanço do mês"
                                                    description="Entradas e saídas do mês"
                                                    granularidade="no mês"
                                                    showNumericalLabels={span >= 6}
                                                    height="100%"
                                                    mostrarZimiEmpty={false}
                                                    className={cn(spanClass, "h-full")}
                                                />
                                            </RecursoBloqueado>
                                        )
                                    case "BUDGET_SUMMARY":
                                        return (
                                            <div key={module.id} className={spanClass}>
                                                <BudgetSummary
                                                    data={report.budgets}
                                                    acaoCabecalho={
                                                        <BotaoChamarZimi
                                                            ativo={zimiPonto === "rotas"}
                                                            rotulo="as rotas do mês"
                                                            onClick={() => chamarZimi("rotas")}
                                                        />
                                                    }
                                                    zimiSlot={renderZimiEm("rotas", true)}
                                                />
                                            </div>
                                        )
                                    case "EXPENSE_DISTRIBUTION":
                                        return (
                                            <CategoryDistributionChart
                                                key={module.id}
                                                title="Saídas por categoria"
                                                data={charts?.expense_by_category || []}
                                                isLoading={false}
                                                icon={Wallet}
                                                className={spanClass}
                                                month={selectedMonth}
                                                year={selectedYear}
                                                mostrarZimiEmpty={false}
                                                acaoVazia={
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => handleOpenForm("EXPENSE")}
                                                    >
                                                        <Plus aria-hidden="true" /> Registrar saída
                                                    </Button>
                                                }
                                            />
                                        )
                                    case "CLASS_DISTRIBUTION":
                                        return (
                                            <ClassDistributionChart
                                                key={module.id}
                                                data={charts?.expense_by_class || []}
                                                isLoading={false}
                                                className={spanClass}
                                                startDate={charts?.period?.start_date}
                                                endDate={charts?.period?.end_date}
                                            />
                                        )
                                    case "INCOME_SOURCE":
                                        return (
                                            <CategoryDistributionChart
                                                key={module.id}
                                                title="Entradas por categoria"
                                                data={charts?.income_by_category || []}
                                                isLoading={false}
                                                icon={Sparkles}
                                                className={spanClass}
                                                month={selectedMonth}
                                                year={selectedYear}
                                                mostrarZimiEmpty={false}
                                                acaoVazia={
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => handleOpenForm("INCOME")}
                                                    >
                                                        <Plus aria-hidden="true" /> Registrar entrada
                                                    </Button>
                                                }
                                            />
                                        )
                                    case "TAG_EXPENSE_DISTRIBUTION":
                                        return (
                                            <RecursoBloqueado
                                                key={module.id}
                                                chave="analise_por_tag"
                                                titulo="Análise por marcador"
                                                className={spanClass}
                                            >
                                                <TagDistributionChart
                                                    title="Saídas por marcador"
                                                    data={tagCharts?.expense_by_tag || []}
                                                    isLoading={false}
                                                    icon={Tag}
                                                    className={spanClass}
                                                    month={selectedMonth}
                                                    year={selectedYear}
                                                />
                                            </RecursoBloqueado>
                                        )
                                    case "TAG_INCOME_SOURCE":
                                        return (
                                            <RecursoBloqueado
                                                key={module.id}
                                                chave="analise_por_tag"
                                                titulo="Análise por marcador"
                                                className={spanClass}
                                            >
                                                <TagDistributionChart
                                                    title="Entradas por marcador"
                                                    data={tagCharts?.income_by_tag || []}
                                                    isLoading={false}
                                                    icon={Tag}
                                                    className={spanClass}
                                                    month={selectedMonth}
                                                    year={selectedYear}
                                                />
                                            </RecursoBloqueado>
                                        )
                                    case "CREDIT_MANAGEMENT":
                                        return (
                                            <section
                                                key={module.id}
                                                aria-labelledby="titulo-credito"
                                                className={cn(spanClass, "relative flex flex-col")}
                                            >
                                                {renderZimiEm("credito", true, "esquerda")}

                                                <div className="space-y-4">
                                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                                        <div className="flex items-center gap-2">
                                                            <h3 id="titulo-credito" className="display-s text-foreground">
                                                                Gestão de crédito
                                                            </h3>
                                                            <HelpInfo topic="CREDIT_MANAGEMENT" />
                                                        </div>

                                                        <div className="flex items-center gap-2">
                                                            <BotaoChamarZimi
                                                                ativo={zimiPonto === "credito"}
                                                                rotulo="os cartões de crédito"
                                                                onClick={() => chamarZimi("credito")}
                                                            />
                                                            {report.credit_cards && report.credit_cards.length > 0 && (
                                                                <>
                                                                    <Link
                                                                        href="/cartoes"
                                                                        className="inline-flex items-center gap-1 text-sm text-fg-secondary transition-colors duration-fast hover:text-foreground"
                                                                    >
                                                                        Gerenciar <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                                                    </Link>
                                                                    <Button variant="outline" size="sm" onClick={() => setIsCardFormOpen(true)}>
                                                                        <Plus aria-hidden="true" /> Cadastrar cartão
                                                                    </Button>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {!report.credit_cards || report.credit_cards.length === 0 ? (
                                                        <Card>
                                                            <CardContent className="flex flex-col items-center gap-4 px-6 py-10 text-center">
                                                                <CreditCardIcon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                                                                <div className="space-y-1">
                                                                    <h4 className="display-s">Nenhum cartão cadastrado.</h4>
                                                                    <p className="max-w-sm text-sm text-muted-foreground">
                                                                        Cadastre seus cartões para acompanhar faturas e limites num só lugar.
                                                                    </p>
                                                                </div>
                                                                <Button variant="outline" onClick={() => setIsCardFormOpen(true)}>
                                                                    <Plus aria-hidden="true" /> Cadastrar cartão
                                                                </Button>
                                                            </CardContent>
                                                        </Card>
                                                    ) : (
                                                        <div
                                                            className={cn(
                                                                "grid grid-cols-1 gap-4",
                                                                span >= 12
                                                                    ? "md:grid-cols-2 lg:grid-cols-3"
                                                                    : span >= 8
                                                                      ? "md:grid-cols-2"
                                                                      : "md:grid-cols-1"
                                                            )}
                                                        >
                                                            {report.credit_cards.map((card) => {
                                                                const mappedCard = {
                                                                    ...card,
                                                                    current_invoice_total: card.current_invoice,
                                                                    account_id: "",
                                                                    closing_day: 0,
                                                                    created_at: "",
                                                                    updated_at: "",
                                                                } as CreditCard

                                                                return (
                                                                    <div key={card.id} className="w-full">
                                                                        <CreditCardItem card={mappedCard} />
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                    )}
                                                </div>
                                            </section>
                                        )
                                    case "GOALS_JOURNEY": {
                                        if (!report.goals) return null
                                        const progresso = report.goals.average_progress ?? 0
                                        return (
                                            <div key={module.id} className={cn(spanClass, "relative flex flex-col")}>
                                                {renderZimiEm("destinos", true, "esquerda")}
                                                <Card className="flex-1">
                                                    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
                                                        <div className="space-y-1">
                                                            <CardTitle className="flex items-center gap-2">
                                                                <Target className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                                                <h3>Destinos</h3>
                                                            </CardTitle>
                                                            <p className="text-sm text-muted-foreground">Metas de economia</p>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <BotaoChamarZimi
                                                                ativo={zimiPonto === "destinos"}
                                                                rotulo="os destinos"
                                                                onClick={() => chamarZimi("destinos")}
                                                            />
                                                            <Link
                                                                href="/metas"
                                                                className="inline-flex shrink-0 items-center gap-1 text-sm text-fg-secondary transition-colors duration-fast hover:text-foreground"
                                                            >
                                                                Ver destinos <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                                            </Link>
                                                        </div>
                                                    </CardHeader>
                                                    <CardContent>
                                                        {(report.goals.active_count ?? 0) === 0 ? (
                                                            <div className="flex flex-col items-center gap-3 py-8 text-center">
                                                                <Target className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                                                                <div className="space-y-1">
                                                                    <h4 className="text-sm font-semibold">Nenhum destino ativo.</h4>
                                                                    <p className="max-w-sm text-sm text-muted-foreground">
                                                                        Defina um destino para medir a distância até ele.
                                                                    </p>
                                                                </div>
                                                                <Button variant="outline" asChild>
                                                                    <Link href="/metas">
                                                                        <Plus aria-hidden="true" /> Definir destino
                                                                    </Link>
                                                                </Button>
                                                            </div>
                                                        ) : (
                                                            <dl className="flex flex-wrap items-center gap-x-10 gap-y-4">
                                                                <div className="space-y-1">
                                                                    <dt className="label text-muted-foreground">Ativos</dt>
                                                                    <dd className="value-l">{report.goals.active_count ?? 0}</dd>
                                                                </div>
                                                                <div className="flex items-center gap-3">
                                                                    <AnelDeProgresso
                                                                        percentual={progresso}
                                                                        nome="Progresso médio dos destinos"
                                                                    />
                                                                    <div className="space-y-1">
                                                                        <dt className="label text-muted-foreground">Progresso médio</dt>
                                                                        <dd className="value-l">
                                                                            {progresso.toFixed(1).replace(".", ",")}%
                                                                        </dd>
                                                                    </div>
                                                                </div>
                                                            </dl>
                                                        )}
                                                    </CardContent>
                                                </Card>
                                            </div>
                                        )
                                    }
                                    default:
                                        return null
                                }
                            })}
                        </div>
                    </section>
                )}

                {personalizar && (
                    <DashboardCustomizer
                        open={isCustomizerOpen}
                        onOpenChange={setIsCustomizerOpen}
                        config={layoutConfig}
                        onConfigChange={handleLayoutChange}
                    />
                )}

                {/* Diálogos de lançamento */}
                <TransactionFormDialog
                    open={isFormOpen}
                    onOpenChange={setIsFormOpen}
                    type={formType}
                    onSuccess={(criada) => {
                        handleFormSuccess()
                        void conferirSalario(criada)
                    }}
                />
                {avisoDoSalario}

                <TransferFormDialog
                    open={isTransferOpen}
                    onOpenChange={setIsTransferOpen}
                    onSuccess={handleFormSuccess}
                />

                <CardExpenseFormDialog
                    open={isCardExpenseOpen}
                    onOpenChange={setIsCardExpenseOpen}
                    onSuccess={handleFormSuccess}
                />

                <InvoicePaymentDialog
                    open={isInvoicePaymentOpen}
                    onOpenChange={setIsInvoicePaymentOpen}
                    onSuccess={handleFormSuccess}
                />

                <CreditCardFormDialog
                    open={isCardFormOpen}
                    onOpenChange={setIsCardFormOpen}
                    onSuccess={handleFormSuccess}
                />
            </div>
        </LayoutGroup>
    )
}
