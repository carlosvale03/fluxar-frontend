"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Copy,
  Info,
  Layers,
  LayoutGrid,
  ListChecks,
  Pencil,
  PlusCircle,
  Search,
} from "lucide-react"
import { toast } from "sonner"

import { BudgetForm } from "@/components/budgets/BudgetForm"
import { ImportBudgetsDialog } from "@/components/budgets/ImportBudgetsDialog"
import { ModalPlanejarRotas } from "@/components/budgets/modal-planejar-rotas"
import { ModalRemanejarRota } from "@/components/budgets/modal-remanejar-rota"
import { classificarSituacaoRota, RotaCard, type SituacaoRota } from "@/components/budgets/rota-card"
import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AvisoDoPlano } from "@/components/planos/recurso-bloqueado"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import { Input } from "@/components/ui/input"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"
import { MonthPicker } from "@/components/ui/month-picker"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { usePlan } from "@/hooks/use-plan"
import { deCentavos, formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { deleteBudget, getBudgets } from "@/services/budgets"
import type { Budget } from "@/types/budgets"

const TITULO = "Rotas"
const APOIO = "Limites de gasto por categoria"

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
]

const GRUPOS_ROTAS: {
  id: string
  titulo: string
  situacao: SituacaoRota
}[] = [
  { id: "estouradas", titulo: "Estouradas", situacao: "OVER_LIMIT" },
  { id: "atencao", titulo: "Em atenção", situacao: "NEAR_LIMIT" },
  { id: "dentro", titulo: "Dentro da rota", situacao: "OK" },
]

// PERM-19: com `orcamentos` fechado, a tela mostra o aviso do plano e /budgets/ não é chamado
export default function BudgetsPage() {
  const { podeUsar } = usePlan()
  const liberado = podeUsar("orcamentos")

  if (liberado === null) return null
  if (liberado) return <TelaDeOrcamentos />

  return (
    <div className="container mx-auto max-w-3xl space-y-6 px-4 py-8 md:px-6">
      <CabecalhoDePagina titulo={TITULO} apoio={APOIO} className="pb-0" />
      <AvisoDoPlano />
    </div>
  )
}

function TelaDeOrcamentos() {
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingBudget, setEditingBudget] = useState<Budget | undefined>(undefined)
  const [deletingBudget, setDeletingBudget] = useState<Budget | null>(null)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [isPlanejarLoteOpen, setIsPlanejarLoteOpen] = useState(false)
  const [rotaParaCobrir, setRotaParaCobrir] = useState<Budget | null>(null)
  const [salvandoRota, setSalvandoRota] = useState(false)

  const currentDate = new Date()
  const [selectedMonth, setSelectedMonth] = useState<number>(currentDate.getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState<number>(currentDate.getFullYear())
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<"ALL" | SituacaoRota>("ALL")
  const [modoVisao, setModoVisao] = useState<"agrupado" | "grade">("agrupado")

  const ultimaBusca = useRef(0)

  const fetchBudgets = useCallback(async () => {
    const busca = ++ultimaBusca.current
    setIsLoading(true)
    try {
      const data = await getBudgets({ month: selectedMonth, year: selectedYear })
      if (busca === ultimaBusca.current) {
        setBudgets(data ?? [])
      }
    } catch (error) {
      if (busca === ultimaBusca.current) {
        tratarErro(error, {
          mensagemPadrao: "Não foi possível carregar as rotas.",
          tentarDeNovo: fetchBudgets,
        })
      }
    } finally {
      if (busca === ultimaBusca.current) {
        setIsLoading(false)
      }
    }
  }, [selectedMonth, selectedYear])

  useEffect(() => {
    void fetchBudgets()
  }, [fetchBudgets])

  useEffect(() => {
    const aoCriar = () => {
      void fetchBudgets()
    }
    window.addEventListener("azimute:transacao-criada", aoCriar)
    return () => window.removeEventListener("azimute:transacao-criada", aoCriar)
  }, [fetchBudgets])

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

  const handleDelete = async () => {
    if (!deletingBudget) return
    try {
      await deleteBudget(deletingBudget.id)
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível excluir a rota. Tente de novo." })
      // A confirmação continua aberta
      throw error
    }
    toast.success("Rota excluída.")
    void fetchBudgets()
  }

  const nomeDoPeriodo = (budget: Budget) => `${MESES[budget.month - 1] ?? ""} de ${budget.year}`

  const resumo = useMemo(() => {
    let totalPlanejado = 0
    let totalGasto = 0
    const estouradas: Budget[] = []
    const emAtencao: Budget[] = []
    const emDia: Budget[] = []
    let temFolgaParaCobrir = false

    for (const budget of budgets) {
      const planejado = paraCentavos(budget.amount_limit)
      const gasto = paraCentavos(budget.total_spent)
      totalPlanejado += planejado
      totalGasto += gasto
      if (planejado > gasto) {
        temFolgaParaCobrir = true
      }

      const situacao = classificarSituacaoRota(budget)
      if (situacao === "OVER_LIMIT") estouradas.push(budget)
      else if (situacao === "NEAR_LIMIT") emAtencao.push(budget)
      else emDia.push(budget)
    }

    const disponivel = totalPlanejado - totalGasto
    const percentualGeral = totalPlanejado > 0 ? (totalGasto / totalPlanejado) * 100 : 0

    return {
      totalPlanejado,
      totalGasto,
      disponivel,
      percentualGeral,
      estouradas,
      emAtencao,
      emDia,
      temFolgaParaCobrir,
    }
  }, [budgets])

  const leituraZimi = useMemo((): {
    estado: ZimiEstado
    titulo: string
    fala: string
    rotaParaCobrir: Budget | null
  } => {
    if (budgets.length === 0) {
      return {
        estado: "boas-vindas",
        titulo: "Nenhuma rota neste mês",
        fala: "Trace uma rota por categoria ou planeje em lote para acompanhar o desvio.",
        rotaParaCobrir: null,
      }
    }
    if (resumo.estouradas.length > 0) {
      const nomes = resumo.estouradas
        .slice(0, 2)
        .map((b) => b.category_detail.name)
        .join(", ")
      const extra = resumo.estouradas.length > 2 ? ` e mais ${resumo.estouradas.length - 2}` : ""
      return {
        estado: "desvio",
        titulo:
          resumo.estouradas.length === 1
            ? "1 rota acima do limite"
            : `${resumo.estouradas.length} rotas acima do limite`,
        fala: resumo.temFolgaParaCobrir
          ? `Desvio em ${nomes}${extra}. Você pode cobrir com a folga de outras rotas.`
          : `Desvio em ${nomes}${extra}. Vale revisar os lançamentos da categoria.`,
        rotaParaCobrir: resumo.temFolgaParaCobrir ? resumo.estouradas[0] : null,
      }
    }
    if (resumo.emAtencao.length > 0) {
      const nomes = resumo.emAtencao
        .slice(0, 2)
        .map((b) => b.category_detail.name)
        .join(", ")
      const extra = resumo.emAtencao.length > 2 ? ` e mais ${resumo.emAtencao.length - 2}` : ""
      return {
        estado: "analisando",
        titulo:
          resumo.emAtencao.length === 1
            ? "1 rota perto do limite"
            : `${resumo.emAtencao.length} rotas perto do limite`,
        fala: `${nomes}${extra} já consumiram boa parte do planejado. Acompanhe os próximos gastos.`,
        rotaParaCobrir: null,
      }
    }
    return {
      estado: "no-rumo",
      titulo: "Rotas dentro do planejado",
      fala: "Todas as categorias seguem dentro do limite definido para este mês.",
      rotaParaCobrir: null,
    }
  }, [budgets.length, resumo])

  const filteredBudgets = useMemo(() => {
    const termo = searchTerm.trim().toLowerCase()
    return budgets.filter((budget) => {
      const correspondeBusca =
        termo === "" ||
        budget.category_detail.name.toLowerCase().includes(termo) ||
        budget.category_detail.parent_name?.toLowerCase().includes(termo)
      const situacao = classificarSituacaoRota(budget)
      const correspondeSituacao = statusFilter === "ALL" || situacao === statusFilter
      return correspondeBusca && correspondeSituacao
    })
  }, [budgets, searchTerm, statusFilter])

  const gruposFiltrados = useMemo(() => {
    return GRUPOS_ROTAS.map((grupo) => {
      const itens = filteredBudgets.filter((b) => classificarSituacaoRota(b) === grupo.situacao)
      const subtotalPlanejado = itens.reduce((acc, b) => acc + paraCentavos(b.amount_limit), 0)
      const subtotalGasto = itens.reduce((acc, b) => acc + paraCentavos(b.total_spent), 0)
      return { ...grupo, itens, subtotalPlanejado, subtotalGasto }
    }).filter((g) => g.itens.length > 0)
  }, [filteredBudgets])

  const alternarSituacao = (alvo: "ALL" | SituacaoRota) => {
    if (alvo === "ALL") {
      setStatusFilter("ALL")
      return
    }
    setStatusFilter((prev) => (prev === alvo ? "ALL" : alvo))
  }

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8 md:px-6">
      <CabecalhoDePagina
        titulo={TITULO}
        apoio={APOIO}
        periodo={
          <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={handlePrevMonth}
              aria-label="Mês anterior"
              title="Mês anterior"
            >
              <ChevronLeft aria-hidden="true" />
            </Button>

            <MonthPicker
              currentMonth={selectedMonth}
              currentYear={selectedYear}
              onSelect={(month, year) => {
                setSelectedMonth(month)
                setSelectedYear(year)
              }}
            />

            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={handleNextMonth}
              aria-label="Próximo mês"
              title="Próximo mês"
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        }
        acoes={
          <>
            <Button variant="outline" onClick={() => setIsPlanejarLoteOpen(true)}>
              <ListChecks aria-hidden="true" />
              Planejar em lote
            </Button>

            <Button variant="outline" onClick={() => setIsImportOpen(true)}>
              <Copy aria-hidden="true" />
              Copiar rotas
            </Button>

            <Button onClick={() => setIsCreateOpen(true)}>
              <PlusCircle aria-hidden="true" />
              Nova rota
            </Button>
          </>
        }
      />

      {/* Faixa de Resumo Consolidado do Mês + Zimi contextual */}
      {!isLoading && budgets.length > 0 && (
        <section aria-label="Resumo das rotas" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
            <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
                  <div>
                    <p className="label text-muted-foreground">Total planejado</p>
                    <Valor
                      valor={deCentavos(resumo.totalPlanejado)}
                      direcao="neutro"
                      tamanho="l"
                      className="mt-1 block text-2xl sm:text-3xl"
                    />
                  </div>
                  <div>
                    <p className="label text-muted-foreground">Total gasto</p>
                    <Valor
                      valor={deCentavos(resumo.totalGasto)}
                      direcao={resumo.totalGasto > resumo.totalPlanejado ? "saida" : "neutro"}
                      tamanho="m"
                      className="mt-1 block text-lg font-semibold"
                    />
                  </div>
                  <div>
                    <p className="label text-muted-foreground">Disponível</p>
                    <Valor
                      valor={deCentavos(resumo.disponivel)}
                      direcao={resumo.disponivel < 0 ? "saida" : "neutro"}
                      tamanho="m"
                      className="mt-1 block text-lg font-semibold"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="font-mono text-xs">
                    {budgets.length} {budgets.length === 1 ? "rota" : "rotas"}
                  </Badge>
                  {resumo.estouradas.length > 0 && (
                    <Badge variant="destructive" className="gap-1 text-xs">
                      <AlertCircle className="h-3 w-3" aria-hidden="true" />
                      {resumo.estouradas.length} {resumo.estouradas.length === 1 ? "estourada" : "estouradas"}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Consumo geral do mês</span>
                  <span className="font-mono font-medium text-fg-secondary">
                    {formatarPercentual(resumo.percentualGeral)} do planejado
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-fast",
                      resumo.disponivel < 0
                        ? "bg-outflow"
                        : resumo.emAtencao.length > 0
                          ? "bg-warn"
                          : "bg-inflow"
                    )}
                    style={{
                      width: `${Math.min(100, Math.max(resumo.totalGasto > 0 ? 3 : 0, Math.round(resumo.percentualGeral)))}%`,
                    }}
                  />
                </div>
              </div>

              <div
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                role="group"
                aria-label="Filtrar por situação"
              >
                <button
                  type="button"
                  onClick={() => alternarSituacao("ALL")}
                  aria-pressed={statusFilter === "ALL"}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast",
                    statusFilter === "ALL"
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Todas</p>
                  <p className="mt-1 font-mono text-base font-semibold text-foreground">{budgets.length}</p>
                </button>

                <button
                  type="button"
                  onClick={() => alternarSituacao("OK")}
                  aria-pressed={statusFilter === "OK"}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast",
                    statusFilter === "OK"
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Em dia</p>
                  <p className="mt-1 font-mono text-base font-semibold text-inflow">
                    {resumo.emDia.length}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => alternarSituacao("NEAR_LIMIT")}
                  aria-pressed={statusFilter === "NEAR_LIMIT"}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast",
                    statusFilter === "NEAR_LIMIT"
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Em atenção</p>
                  <p className="mt-1 font-mono text-base font-semibold text-warn">
                    {resumo.emAtencao.length}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => alternarSituacao("OVER_LIMIT")}
                  aria-pressed={statusFilter === "OVER_LIMIT"}
                  className={cn(
                    "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast",
                    statusFilter === "OVER_LIMIT"
                      ? "border-gold-line bg-elevated"
                      : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                  )}
                >
                  <p className="label text-muted-foreground">Estouradas</p>
                  <p className="mt-1 font-mono text-base font-semibold text-outflow">
                    {resumo.estouradas.length}
                  </p>
                </button>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border-subtle bg-surface lg:col-span-4">
            <CardContent className="flex h-full items-center gap-3.5 p-5">
              <div className="shrink-0">
                <Zimi estado={leituraZimi.estado} tamanho={60} interativo ignorarPreferencia />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-semibold text-foreground">{leituraZimi.titulo}</p>
                <p className="text-xs leading-relaxed text-fg-secondary">{leituraZimi.fala}</p>
                {leituraZimi.rotaParaCobrir && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRotaParaCobrir(leituraZimi.rotaParaCobrir)}
                    className="mt-1 h-7 px-2.5 text-xs"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Cobrir desvio
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Barra de busca, alternância Agrupado|Grade e contagem */}
      <div className="mb-6 flex flex-col items-stretch gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label="Filtrar rotas por categoria"
            placeholder="Filtrar por categoria"
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            disabled={budgets.length === 0}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
          <span className="text-sm text-muted-foreground">
            {filteredBudgets.length} {filteredBudgets.length === 1 ? "rota definida" : "rotas definidas"}
          </span>

          <div
            role="group"
            aria-label="Modo de visualização"
            className="inline-flex rounded-lg border border-border bg-surface p-0.5"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={modoVisao === "agrupado"}
              onClick={() => setModoVisao("agrupado")}
              className={cn(
                "h-8 gap-1.5 rounded-md px-2.5 text-xs",
                modoVisao === "agrupado" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Agrupado
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={modoVisao === "grade"}
              onClick={() => setModoVisao("grade")}
              className={cn(
                "h-8 gap-1.5 rounded-md px-2.5 text-xs",
                modoVisao === "grade" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              Grade
            </Button>
          </div>
        </div>
      </div>

      {isLoading && budgets.length === 0 ? (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Carregando rotas"
        >
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex h-52 flex-col gap-5 rounded-2xl border border-border p-5" aria-hidden="true">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-6 w-36" />
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton className="mt-auto h-3 w-24" />
            </div>
          ))}
        </div>
      ) : !isLoading && budgets.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center">
          <div className="mb-3">
            <Zimi estado="boas-vindas" tamanho={72} interativo ignorarPreferencia />
          </div>
          <h2 className="display-s">Nenhuma rota neste mês</h2>
          <p className="mx-auto mb-6 mt-2 max-w-sm text-sm text-muted-foreground">
            Trace uma rota para cada área de gasto e acompanhe o desvio.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button onClick={() => setIsCreateOpen(true)}>
              <PlusCircle aria-hidden="true" />
              Traçar rota
            </Button>
            <Button variant="outline" onClick={() => setIsPlanejarLoteOpen(true)}>
              <ListChecks aria-hidden="true" />
              Planejar em lote
            </Button>
          </div>
        </div>
      ) : !isLoading && filteredBudgets.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-16 text-center">
          <Search className="mb-4 h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <h2 className="display-s">Nenhuma rota com estes filtros</h2>
          <p className="mx-auto mb-6 mt-2 max-w-sm text-sm text-muted-foreground">
            {searchTerm
              ? `Nenhuma categoria com "${searchTerm}". Limpe os filtros para ver todas as rotas.`
              : "Nenhuma rota nesta situação neste mês."}
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setSearchTerm("")
              setStatusFilter("ALL")
            }}
          >
            Limpar filtros
          </Button>
        </div>
      ) : (
        <section aria-labelledby="lista-de-rotas" className="pb-10">
          {/* AZ-36: o título da lista mantém a hierarquia (h1 > h2 > h3 do card) */}
          <h2 id="lista-de-rotas" className="sr-only">
            Rotas do mês
          </h2>

          {modoVisao === "agrupado" ? (
            <div className="space-y-8">
              {gruposFiltrados.map((grupo) => (
                <div key={grupo.id} className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-subtle pb-2">
                    <div className="flex items-baseline gap-2.5">
                      <h3 className="display-s text-foreground">{grupo.titulo}</h3>
                      <span className="text-xs text-muted-foreground">
                        {grupo.itens.length} {grupo.itens.length === 1 ? "rota" : "rotas"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="label text-muted-foreground">Subtotal</span>
                      <span className="flex items-baseline gap-1 text-xs text-muted-foreground">
                        <Valor
                          valor={deCentavos(grupo.subtotalGasto)}
                          direcao={grupo.subtotalGasto > grupo.subtotalPlanejado ? "saida" : "neutro"}
                          className="text-sm font-semibold"
                        />
                        <span>/</span>
                        <Valor
                          valor={deCentavos(grupo.subtotalPlanejado)}
                          direcao="neutro"
                          className="text-xs text-muted-foreground"
                        />
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {grupo.itens.map((budget) => (
                      <RotaCard
                        key={budget.id}
                        budget={budget}
                        nomePeriodo={nomeDoPeriodo(budget)}
                        podeCobrir={resumo.temFolgaParaCobrir}
                        onEdit={setEditingBudget}
                        onDelete={setDeletingBudget}
                        onCobrir={setRotaParaCobrir}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredBudgets.map((budget) => (
                <RotaCard
                  key={budget.id}
                  budget={budget}
                  nomePeriodo={nomeDoPeriodo(budget)}
                  podeCobrir={resumo.temFolgaParaCobrir}
                  onEdit={setEditingBudget}
                  onDelete={setDeletingBudget}
                  onCobrir={setRotaParaCobrir}
                />
              ))}
            </div>
          )}

          {/* Alerta informativo com a listra lateral (DESIGN.md §5, Alertas) */}
          <div className="mt-8 flex items-start gap-3 rounded-r-lg border border-border border-l-[3px] border-l-info bg-card p-4">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">Controle informativo</p>
              <p className="max-w-2xl text-sm text-fg-secondary">
                O limite é uma ferramenta de planejamento: definir um limite{" "}
                <strong className="font-semibold text-foreground">não bloqueia</strong> novas saídas, só ajuda a
                acompanhar o gasto de cada categoria.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Nova rota */}
      <ModalDeFormulario
        aberto={isCreateOpen}
        onFechar={() => setIsCreateOpen(false)}
        titulo="Nova rota"
        descricao="Defina um limite de gastos para uma categoria no mês."
        icone={PlusCircle}
        tamanho="md"
        acoes={
          <>
            <Button type="button" variant="ghost" onClick={() => setIsCreateOpen(false)} disabled={salvandoRota}>
              Cancelar
            </Button>
            <Button type="submit" form="form-nova-rota" loading={salvandoRota}>
              Traçar rota
            </Button>
          </>
        }
      >
        <BudgetForm
          emModal
          formId="form-nova-rota"
          onLoadingChange={setSalvandoRota}
          onSuccess={() => {
            setIsCreateOpen(false)
            void fetchBudgets()
          }}
          onCancel={() => setIsCreateOpen(false)}
          defaultMonth={selectedMonth}
          defaultYear={selectedYear}
        />
      </ModalDeFormulario>

      {/* Editar rota */}
      <ModalDeFormulario
        aberto={!!editingBudget}
        onFechar={() => setEditingBudget(undefined)}
        titulo="Editar rota"
        descricao="Ajuste o limite de gastos desta categoria."
        icone={Pencil}
        tamanho="md"
        acoes={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditingBudget(undefined)}
              disabled={salvandoRota}
            >
              Cancelar
            </Button>
            <Button type="submit" form="form-editar-rota" loading={salvandoRota}>
              Salvar alterações
            </Button>
          </>
        }
      >
        {editingBudget && (
          <BudgetForm
            emModal
            formId="form-editar-rota"
            budget={editingBudget}
            onLoadingChange={setSalvandoRota}
            onSuccess={() => {
              setEditingBudget(undefined)
              void fetchBudgets()
            }}
            onCancel={() => setEditingBudget(undefined)}
          />
        )}
      </ModalDeFormulario>

      {/* AZ-26: confirmação destrutiva padrão, com o impacto */}
      <ConfirmacaoDestrutiva
        aberta={!!deletingBudget}
        onAbertaChange={(aberta) => !aberta && setDeletingBudget(null)}
        titulo={`Excluir a rota de ${deletingBudget?.category_detail.name ?? ""}?`}
        descricao={
          deletingBudget
            ? `O limite de ${formatarMoeda(deletingBudget.amount_limit)} em ${nomeDoPeriodo(deletingBudget)} será excluído. Os lançamentos da categoria não são afetados. Isso não pode ser desfeito.`
            : ""
        }
        rotuloConfirmar="Excluir rota"
        onConfirmar={handleDelete}
      />

      <ImportBudgetsDialog
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onSuccess={() => void fetchBudgets()}
        targetMonth={selectedMonth}
        targetYear={selectedYear}
      />

      <ModalPlanejarRotas
        open={isPlanejarLoteOpen}
        onOpenChange={setIsPlanejarLoteOpen}
        month={selectedMonth}
        year={selectedYear}
        onSalvo={() => void fetchBudgets()}
      />

      <ModalRemanejarRota
        open={!!rotaParaCobrir}
        onOpenChange={(aberto) => !aberto && setRotaParaCobrir(null)}
        rotaEstourada={rotaParaCobrir}
        todasAsRotas={budgets}
        onConcluido={() => void fetchBudgets()}
      />
    </div>
  )
}
