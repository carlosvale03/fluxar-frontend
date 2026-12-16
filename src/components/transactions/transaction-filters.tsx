"use client"

import { useEffect, useMemo, useState } from "react"
import {
  ArrowDownCircle,
  ArrowRightLeft,
  ArrowUpCircle,
  CalendarIcon,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Filter,
  Layers,
  Link2,
  Lock,
  Receipt,
  Search,
  Shapes,
  Tag as TagIcon,
  Wallet,
  X,
} from "lucide-react"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { MENSAGEM_RECURSO_BLOQUEADO } from "@/components/planos/recurso-bloqueado"
import { TagSelector } from "@/components/tags/TagSelector"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Checkbox } from "@/components/ui/checkbox"
import { LucideIcon } from "@/components/ui/icon-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { usePlan } from "@/hooks/use-plan"
import { COR_SEM_CLASSE, ROTULO_SEM_CLASSE, VALOR_SEM_CLASSE } from "@/lib/classes"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { Account, AccountTypeLabels } from "@/types/accounts"
import { Category, ExpenseClass } from "@/types/categories"

interface TransactionFiltersProps {
  onApplyFilters: (filters: FilterState) => void
  currentFilters: FilterState
}

export interface FilterState {
  startDate: Date | undefined
  endDate: Date | undefined
  type: string
  // CONTRATO-10: várias categorias; a API inclui as subcategorias de cada uma
  categoryIds: string[]
  accountId: string
  tagIds?: string[]
  // CLASSE-34 e CLASSE-35: classes de despesa e `sem_classe`, enviadas como
  // classId repetido
  classIds?: string[]
  // VINCULO-30 e VINCULO-33: só as principais e as dependentes (linked=true)
  linked?: boolean
  without_tag?: boolean
  date_basis?: "date" | "report_date"
  status?: "PENDING" | "COMPLETED"
}

function normalizarTexto(valor: string): string {
  return valor
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

function ordenarCategorias(nos: Category[]): Category[] {
  return [...nos]
    .filter((c) => c.is_active !== false)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .map((c) => ({
      ...c,
      subcategories: c.subcategories?.length ? ordenarCategorias(c.subcategories) : [],
    }))
}

function coletarIdsDescendentes(cat: Category): string[] {
  const ids: string[] = []
  for (const sub of cat.subcategories ?? []) {
    if (sub.is_active === false) continue
    ids.push(String(sub.id), ...coletarIdsDescendentes(sub))
  }
  return ids
}

function filtrarArvoreCategorias(nos: Category[], termoNormalizado: string): Category[] {
  if (!termoNormalizado) return nos
  const resultado: Category[] = []
  for (const no of nos) {
    const filhosFiltrados = filtrarArvoreCategorias(no.subcategories ?? [], termoNormalizado)
    const casaNo = normalizarTexto(no.name).includes(termoNormalizado)
    if (casaNo || filhosFiltrados.length > 0) {
      resultado.push({
        ...no,
        subcategories: filhosFiltrados.length > 0 ? filhosFiltrados : (no.subcategories ?? []),
      })
    }
  }
  return resultado
}

interface NoDeCategoriaProps {
  cat: Category
  nivel: number
  parentIcon?: string
  parentColor?: string
  cobertaPelaMae: boolean
  categoryIds: string[]
  termoBusca: string
  expandidas: Record<string, boolean>
  onAlternarExpandir: (id: string) => void
  onAlternarCategoria: (cat: Category, marcada: boolean) => void
}

function NoDeCategoria({
  cat,
  nivel,
  parentIcon,
  parentColor,
  cobertaPelaMae,
  categoryIds,
  termoBusca,
  expandidas,
  onAlternarExpandir,
  onAlternarCategoria,
}: NoDeCategoriaProps) {
  const id = String(cat.id)
  const filhos = (cat.subcategories ?? []).filter((s) => s.is_active !== false)
  const temFilhos = filhos.length > 0
  const descendentesIds = useMemo(() => coletarIdsDescendentes(cat), [cat])
  const marcada = categoryIds.includes(id)
  const selecionadosNosDescendentes = descendentesIds.filter((d) => categoryIds.includes(d)).length
  const parcial = !cobertaPelaMae && !marcada && selecionadosNosDescendentes > 0
  const estadoCheckbox: boolean | "indeterminate" =
    cobertaPelaMae || marcada ? true : parcial ? "indeterminate" : false

  const buscaAtiva = termoBusca.length > 0
  const casaProprioNome = buscaAtiva && normalizarTexto(cat.name).includes(termoBusca)
  const expandirNaBusca = buscaAtiva && temFilhos && !casaProprioNome
  const aberta = temFilhos && (expandidas[id] ?? (expandirNaBusca || selecionadosNosDescendentes > 0))

  const corEfetiva = cat.color || parentColor || "#64748b"
  const iconeEfetivo = cat.icon || parentIcon || "Tag"

  return (
    <div className="space-y-0.5">
      <div
        className={cn(
          "flex items-center gap-1 rounded-md px-1.5 py-1 text-sm transition-colors duration-fast hover:bg-elevated",
          (marcada || cobertaPelaMae) && "bg-elevated/80"
        )}
      >
        {temFilhos ? (
          <button
            type="button"
            onClick={() => onAlternarExpandir(id)}
            aria-label={aberta ? `Recolher subcategorias de ${cat.name}` : `Expandir subcategorias de ${cat.name}`}
            aria-expanded={aberta}
            className="inline-flex h-6 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {aberta ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        ) : (
          <span className="w-5 shrink-0" aria-hidden="true" />
        )}

        <label
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2 py-0.5",
            cobertaPelaMae ? "cursor-default opacity-75" : "cursor-pointer"
          )}
        >
          <Checkbox
            checked={estadoCheckbox}
            disabled={cobertaPelaMae}
            onCheckedChange={(valor) => onAlternarCategoria(cat, valor === true)}
            aria-label={cat.name}
            className="data-[state=indeterminate]:border-gold data-[state=indeterminate]:bg-gold/25 data-[state=indeterminate]:text-foreground"
          />
          <span
            aria-hidden="true"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
            style={{ backgroundColor: `${corEfetiva}1f`, color: corEfetiva }}
          >
            <LucideIcon name={iconeEfetivo} className="h-3.5 w-3.5" />
          </span>
          <span className={cn("min-w-0 flex-1 truncate", nivel > 0 ? "text-fg-secondary" : "font-medium text-foreground")}>
            {cat.name}
          </span>
          {cobertaPelaMae ? (
            <span className="shrink-0 rounded-full border border-border-subtle bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              via mãe
            </span>
          ) : parcial ? (
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
              {selecionadosNosDescendentes}/{descendentesIds.length}
            </span>
          ) : null}
        </label>
      </div>

      {temFilhos && aberta ? (
        <div className="ml-3.5 space-y-0.5 border-l border-border-subtle pl-2">
          {filhos.map((filha) => (
            <NoDeCategoria
              key={filha.id}
              cat={filha}
              nivel={nivel + 1}
              parentIcon={iconeEfetivo}
              parentColor={corEfetiva}
              cobertaPelaMae={cobertaPelaMae || marcada}
              categoryIds={categoryIds}
              termoBusca={termoBusca}
              expandidas={expandidas}
              onAlternarExpandir={onAlternarExpandir}
              onAlternarCategoria={onAlternarCategoria}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function TransactionFilters({ onApplyFilters, currentFilters }: TransactionFiltersProps) {
  // PERM-19: o filtro por tags some com `tags` fechado
  const { podeUsar } = usePlan()
  const tagsLiberadas = podeUsar("tags") === true
  // VINCULO-20: o filtro "Com vínculo" fica travado com `vinculos` fechado
  const vinculosLiberados = podeUsar("vinculos") === true
  const [isOpen, setIsOpen] = useState(false)

  // Local state for the filter form (not applied yet)
  const [startDate, setStartDate] = useState<Date | undefined>(currentFilters.startDate)
  const [endDate, setEndDate] = useState<Date | undefined>(currentFilters.endDate)
  const [status, setStatus] = useState<"ALL" | "COMPLETED" | "PENDING">(currentFilters.status ?? "ALL")
  const [type, setType] = useState<string>(currentFilters.type)
  const [categoryIds, setCategoryIds] = useState<string[]>(currentFilters.categoryIds)
  const [accountId, setAccountId] = useState<string>(currentFilters.accountId)
  const [tagIds, setTagIds] = useState<string[]>(currentFilters.tagIds || [])
  const [classIds, setClassIds] = useState<string[]>(currentFilters.classIds || [])
  const [linked, setLinked] = useState<boolean>(currentFilters.linked ?? false)
  const [withoutTag, setWithoutTag] = useState<boolean | undefined>(currentFilters.without_tag)
  const [dateBasis, setDateBasis] = useState<"date" | "report_date" | undefined>(currentFilters.date_basis)

  // Tree UI state
  const [buscaCategoria, setBuscaCategoria] = useState("")
  const [expandidas, setExpandidas] = useState<Record<string, boolean>>({})

  // Dependencies
  const [categoriesTree, setCategoriesTree] = useState<Category[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [classes, setClasses] = useState<ExpenseClass[]>([])

  // As classes vêm à parte: uma falha aqui não tira os outros filtros
  const fetchClasses = async () => {
    try {
      const resposta = await api.get("/expense-classes/")
      setClasses(Array.isArray(resposta?.data) ? resposta.data : [])
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar as classes.", tentarDeNovo: fetchClasses })
    }
  }

  useEffect(() => {
    if (isOpen) {
      // Sync with current applied filters when opening
      setStartDate(currentFilters.startDate)
      setEndDate(currentFilters.endDate)
      setStatus(currentFilters.status ?? "ALL")
      setType(currentFilters.type)
      setCategoryIds(currentFilters.categoryIds)
      setAccountId(currentFilters.accountId)
      setTagIds(currentFilters.tagIds || [])
      setClassIds(currentFilters.classIds || [])
      setLinked(currentFilters.linked ?? false)
      setWithoutTag(currentFilters.without_tag)
      setDateBasis(currentFilters.date_basis)
      setBuscaCategoria("")

      fetchDependencies()
      fetchClasses()
    }
  }, [isOpen, currentFilters])

  const fetchDependencies = async () => {
    try {
      const [catRes, accRes] = await Promise.all([
        api.get("/categories/"),
        api.get("/accounts/"),
      ])

      const rawCats: Category[] = Array.isArray(catRes.data)
        ? catRes.data
        : (catRes.data?.results ?? [])
      const rawAccs: Account[] = Array.isArray(accRes.data)
        ? accRes.data
        : (accRes.data?.results ?? [])

      setCategoriesTree(ordenarCategorias(rawCats.filter((c) => !c.parent)))
      setAccounts(rawAccs)
    } catch (error) {
      // CONTRATO-33: nenhuma falha silenciosa
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar os filtros.", tentarDeNovo: fetchDependencies })
    }
  }

  const handleApply = () => {
    onApplyFilters({
      startDate,
      endDate,
      type,
      categoryIds,
      accountId,
      tagIds,
      classIds,
      linked: vinculosLiberados && linked,
      status: status === "ALL" ? undefined : status,
      without_tag: withoutTag,
      date_basis: dateBasis,
    })
    setIsOpen(false)
  }

  const alternarCategoria = (cat: Category, marcada: boolean) => {
    const id = String(cat.id)
    setCategoryIds((prev) => {
      if (marcada) {
        const descendentes = new Set(coletarIdsDescendentes(cat))
        const limpos = prev.filter((item) => item !== id && !descendentes.has(item))
        return [...limpos, id]
      }
      return prev.filter((item) => item !== id)
    })
  }

  const alternarExpandir = (id: string) => {
    setExpandidas((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? false),
    }))
  }

  const alternarClasse = (id: string, marcada: boolean) => {
    setClassIds((prev) => (marcada ? [...prev, id] : prev.filter((c) => c !== id)))
  }

  // CLASSE-35: "Sem classe" é sempre uma opção, em cinza
  const opcoesDeClasse = [
    ...classes.map((c) => ({ id: c.id, nome: c.name, cor: c.color })),
    { id: VALOR_SEM_CLASSE, nome: ROTULO_SEM_CLASSE, cor: COR_SEM_CLASSE },
  ]

  const handleClear = () => {
    setStartDate(undefined)
    setEndDate(undefined)
    setStatus("ALL")
    setType("ALL")
    setCategoryIds([])
    setAccountId("ALL")
    setTagIds([])
    setClassIds([])
    setLinked(false)
    setWithoutTag(undefined)
    setDateBasis(undefined)
    setBuscaCategoria("")
  }

  const termoNormalizado = useMemo(() => normalizarTexto(buscaCategoria.trim()), [buscaCategoria])

  const secoesDeCategorias = useMemo(() => {
    const filtrarTipo =
      type === "INCOME"
        ? (["INCOME"] as const)
        : type === "EXPENSE" || type === "CREDIT_CARD"
          ? (["EXPENSE"] as const)
          : (["EXPENSE", "INCOME"] as const)

    return filtrarTipo
      .map((tipoCat) => {
        const doTipo = categoriesTree.filter((c) => c.type === tipoCat)
        const filtradas = filtrarArvoreCategorias(doTipo, termoNormalizado)
        return {
          tipo: tipoCat,
          rotulo: tipoCat === "EXPENSE" ? "Saídas" : "Entradas",
          itens: filtradas,
        }
      })
      .filter((secao) => secao.itens.length > 0)
  }, [categoriesTree, type, termoNormalizado])

  const mostrarCabecalhoDeTipoNaCategoria = secoesDeCategorias.length > 1

  const activeFilterCount = [
    startDate || endDate,
    status !== "ALL",
    type !== "ALL",
    categoryIds.length > 0,
    accountId !== "ALL",
    tagIds.length > 0,
    classIds.length > 0,
    linked,
  ].filter(Boolean).length

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" className="relative shrink-0 px-3 md:px-4">
          <Filter aria-hidden="true" />
          <span className="sr-only md:not-sr-only">Filtrar</span>
          {activeFilterCount > 0 && (
            <Badge className="absolute -right-1.5 -top-1.5 h-5 min-w-5 justify-center px-1 md:static">
              {activeFilterCount}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="border-b border-border pb-4">
          <SheetTitle className="display-m">Filtrar lançamentos</SheetTitle>
          <SheetDescription>
            Escolha o que aparece na lista. Os filtros ativos ficam visíveis acima dela.
          </SheetDescription>
        </SheetHeader>

        <div className="grid gap-6 py-6">
          {/* Period Filter */}
          <fieldset className="space-y-2">
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <CalendarIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Período
            </legend>
            <div className="grid grid-cols-2 gap-3">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    aria-label={startDate ? `Início: ${format(startDate, "dd/MM/yyyy")}` : "Escolher o início"}
                    className={cn("w-full justify-between gap-2 font-mono font-normal", !startDate && "text-muted-foreground")}
                  >
                    <span className="truncate">{startDate ? format(startDate, "dd/MM/yyyy") : "Início"}</span>
                    <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={startDate} onSelect={setStartDate} initialFocus locale={ptBR} />
                </PopoverContent>
              </Popover>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    aria-label={endDate ? `Fim: ${format(endDate, "dd/MM/yyyy")}` : "Escolher o fim"}
                    className={cn("w-full justify-between gap-2 font-mono font-normal", !endDate && "text-muted-foreground")}
                  >
                    <span className="truncate">{endDate ? format(endDate, "dd/MM/yyyy") : "Fim"}</span>
                    <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={endDate} onSelect={setEndDate} initialFocus locale={ptBR} />
                </PopoverContent>
              </Popover>
            </div>
          </fieldset>

          {/* Status Filter (Pagas/Efetivadas vs Pendentes) */}
          <fieldset className="space-y-2">
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Situação
            </legend>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-border bg-surface p-1">
              <button
                type="button"
                aria-pressed={status === "ALL"}
                onClick={() => setStatus("ALL")}
                className={cn(
                  "flex h-9 cursor-pointer items-center justify-center rounded-md px-2 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  status === "ALL"
                    ? "bg-card text-foreground shadow-xs ring-1 ring-border-strong"
                    : "text-muted-foreground hover:bg-elevated/60 hover:text-foreground"
                )}
              >
                Todas
              </button>
              <button
                type="button"
                aria-pressed={status === "COMPLETED"}
                title="Contas pagas e receitas recebidas"
                onClick={() => setStatus("COMPLETED")}
                className={cn(
                  "flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  status === "COMPLETED"
                    ? "bg-card text-foreground shadow-xs ring-1 ring-border-strong"
                    : "text-muted-foreground hover:bg-elevated/60 hover:text-foreground"
                )}
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-inflow" aria-hidden="true" />
                Efetivadas
              </button>
              <button
                type="button"
                aria-pressed={status === "PENDING"}
                title="Lançamentos aguardando pagamento ou recebimento"
                onClick={() => setStatus("PENDING")}
                className={cn(
                  "flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  status === "PENDING"
                    ? "bg-card text-foreground shadow-xs ring-1 ring-border-strong"
                    : "text-muted-foreground hover:bg-elevated/60 hover:text-foreground"
                )}
              >
                <Clock className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
                Pendentes
              </button>
            </div>
          </fieldset>

          {/* Type Filter */}
          <div className="space-y-2">
            <Label htmlFor="filtro-tipo" className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Tipo de lançamento
            </Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger id="filtro-tipo">
                <SelectValue placeholder="Todos os tipos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Todos os tipos</SelectItem>
                <SelectItem value="INCOME">
                  <span className="inline-flex items-center gap-2">
                    <ArrowUpCircle className="h-4 w-4 text-inflow" aria-hidden="true" /> Entradas
                  </span>
                </SelectItem>
                <SelectItem value="EXPENSE">
                  <span className="inline-flex items-center gap-2">
                    <ArrowDownCircle className="h-4 w-4 text-outflow" aria-hidden="true" /> Saídas
                  </span>
                </SelectItem>
                <SelectItem value="TRANSFER">
                  <span className="inline-flex items-center gap-2">
                    <ArrowRightLeft className="h-4 w-4 text-info" aria-hidden="true" /> Transferências
                  </span>
                </SelectItem>
                <SelectItem value="CREDIT_CARD">
                  <span className="inline-flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-outflow" aria-hidden="true" /> Compras no cartão
                  </span>
                </SelectItem>
                <SelectItem value="INVOICE_PAYMENT">
                  <span className="inline-flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> Pagamentos de fatura
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Account Filter */}
          <div className="space-y-2">
            <Label htmlFor="filtro-conta" className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Conta
            </Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger id="filtro-conta">
                <SelectValue placeholder="Todas as contas" />
              </SelectTrigger>
              <SelectContent className="max-h-[400px]">
                <SelectItem value="ALL">Todas as contas</SelectItem>

                {["WALLET", "CHECKING", "VOUCHER", "SAVINGS", "PIGGY_BANK", "INVESTMENT"].map((accType, typeIndex) => {
                  const groupAccounts = accounts.filter((acc) => acc.is_active && acc.type === accType)
                  if (groupAccounts.length === 0) return null

                  return (
                    <div key={accType}>
                      {typeIndex > 0 && <Separator className="my-1" />}
                      <div className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {AccountTypeLabels[accType as keyof typeof AccountTypeLabels]}
                      </div>
                      {groupAccounts.map((acc: Account) => {
                        const instituicao = resolverInstituicao(acc.institution, acc.name)
                        return (
                          <SelectItem key={acc.id} value={acc.id}>
                            <span className="inline-flex min-w-0 items-center gap-2">
                              <LogoInstituicao
                                instituicao={instituicao}
                                corFallback={acc.color}
                                tipoConta={acc.type}
                                tamanho="xs"
                              />
                              <span className="truncate">{acc.name}</span>
                            </span>
                          </SelectItem>
                        )
                      })}
                    </div>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Category Filter */}
          <fieldset className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <legend className="flex items-center gap-2 text-sm font-medium">
                <Layers className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                Categoria
              </legend>
              {categoryIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="h-5 px-1.5 font-mono text-[11px]">
                    {categoryIds.length}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => setCategoryIds([])}
                    className="cursor-pointer text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Limpar
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Buscar categoria"
                placeholder="Buscar categoria..."
                value={buscaCategoria}
                onChange={(e) => setBuscaCategoria(e.target.value)}
                className="h-8 pl-8 pr-8 text-xs"
              />
              {buscaCategoria && (
                <button
                  type="button"
                  aria-label="Limpar busca de categoria"
                  onClick={() => setBuscaCategoria("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* CONTRATO-10: seleção recursiva de categorias; marcar a mãe inclui todas as filhas na API */}
            <div className="max-h-[300px] space-y-2 overflow-y-auto rounded-lg border border-border bg-surface/50 p-1.5">
              {secoesDeCategorias.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">Nenhuma categoria encontrada.</p>
              ) : (
                secoesDeCategorias.map((secao) => (
                  <div key={secao.tipo} className="space-y-1">
                    {mostrarCabecalhoDeTipoNaCategoria && (
                      <div className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {secao.rotulo}
                      </div>
                    )}
                    <div className="space-y-0.5">
                      {secao.itens.map((cat) => (
                        <NoDeCategoria
                          key={cat.id}
                          cat={cat}
                          nivel={0}
                          cobertaPelaMae={false}
                          categoryIds={categoryIds}
                          termoBusca={termoNormalizado}
                          expandidas={expandidas}
                          onAlternarExpandir={alternarExpandir}
                          onAlternarCategoria={alternarCategoria}
                        />
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </fieldset>

          {/* CLASSE-34 e CLASSE-35: várias classes e "Sem classe"; só saídas e compras no cartão */}
          <fieldset className="space-y-2">
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <Shapes className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Classe da saída
            </legend>
            <div className="space-y-0.5 rounded-md border border-border p-1">
              {opcoesDeClasse.map((classe) => {
                const marcada = classIds.includes(classe.id)
                return (
                  <label
                    key={classe.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors duration-fast hover:bg-elevated",
                      marcada && "bg-elevated"
                    )}
                  >
                    <Checkbox
                      checked={marcada}
                      onCheckedChange={(valor) => alternarClasse(classe.id, valor === true)}
                      aria-label={`Classe ${classe.nome}`}
                    />
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: classe.cor }} aria-hidden="true" />
                    <span>{classe.nome}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          {/* VINCULO-30: só os lançamentos com vínculo; travado pelo plano (VINCULO-20) */}
          <fieldset className="space-y-2">
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <Link2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Vínculo
            </legend>
            <label
              className={cn(
                "flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm transition-colors duration-fast",
                vinculosLiberados ? "cursor-pointer hover:bg-elevated" : "cursor-not-allowed opacity-70",
                vinculosLiberados && linked && "bg-elevated"
              )}
              title={vinculosLiberados ? undefined : MENSAGEM_RECURSO_BLOQUEADO}
            >
              <Checkbox
                checked={vinculosLiberados && linked}
                disabled={!vinculosLiberados}
                onCheckedChange={(valor) => setLinked(valor === true)}
                aria-label="Com vínculo"
              />
              <span>Com vínculo</span>
              {!vinculosLiberados && (
                <Lock className="ml-auto h-4 w-4 text-warn" aria-label="Travado pelo plano" />
              )}
            </label>
          </fieldset>

          {/* Tags Filter: só com `tags` aberto (PERM-19) */}
          {tagsLiberadas && (
            <div role="group" aria-labelledby="filtro-marcadores" className="space-y-2">
              <div id="filtro-marcadores" className="flex items-center gap-2 text-sm font-medium">
                <TagIcon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                Marcadores
              </div>
              <TagSelector selectedTagIds={tagIds} onChange={setTagIds} />
            </div>
          )}
        </div>

        <SheetFooter className="flex-col gap-2 border-t border-border pt-4 sm:flex-col">
          <Button className="w-full" onClick={handleApply}>
            Aplicar filtros
          </Button>
          <Button variant="ghost" className="w-full" onClick={handleClear}>
            Limpar todos os filtros
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

export interface ChipDeFiltro {
  chave: string
  // O valor do filtro em texto: "Saídas", "Conta: Nubank"
  rotulo: string
  remover: () => void
}

interface FiltrosAtivosProps {
  chips: ChipDeFiltro[]
  onLimpar: () => void
  className?: string
}

// AZ-24 (DESIGN.md §5, Pílulas): os filtros ativos ficam à vista, cada um com
// "×" para remover, e "Limpar filtros" no fim da lista
export function FiltrosAtivos({ chips, onLimpar, className }: FiltrosAtivosProps) {
  if (chips.length === 0) return null

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <span className="sr-only">Filtros ativos:</span>
      <ul className="contents">
        {chips.map((chip) => (
          <li
            key={chip.chave}
            className="inline-flex items-center gap-1 rounded-full border border-border-strong py-0.5 pl-3 pr-1 text-sm text-fg-secondary"
          >
            {chip.rotulo}
            <button
              type="button"
              onClick={chip.remover}
              aria-label={`Remover o filtro ${chip.rotulo}`}
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors duration-fast hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <Button variant="link" size="sm" className="h-7 px-1" onClick={onLimpar}>
        Limpar filtros
      </Button>
    </div>
  )
}
