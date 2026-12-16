"use client"

import { useEffect, useMemo, useRef, useState, Fragment } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
    Plus, Download, ArrowUpCircle, ArrowDownCircle, ArrowRightCircle, ArrowRightLeft,
    CreditCard, Receipt, Trash, ChevronDown, ChevronLeft, ChevronRight, Check, CheckCircle, Repeat, Search, X, Inbox, Upload, ListPlus, Tag
} from "lucide-react"
import {
    parseISO,
    startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear,
    addWeeks, subWeeks, addMonths, subMonths, addYears, subYears,
    format
} from "date-fns"
import { toast } from "sonner"
import { ptBR } from "date-fns/locale"
import type { LucideIcon as TipoDeIcone } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { LucideIcon } from "@/components/ui/icon-picker"
import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SeletorCategoriaInline } from "@/components/transactions/seletor-categoria-inline"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Valor } from "@/components/ui/valor"
import { Paginacao } from "@/components/ui/paginacao"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { TransactionFormDialog } from "@/components/transactions/transaction-form-dialog"
import { TransferFormDialog } from "@/components/transactions/transfer-form-dialog"
import { CardExpenseFormDialog } from "@/components/transactions/card-expense-form-dialog"
import { InvoicePaymentDialog } from "@/components/transactions/invoice-payment-dialog"
import { TransactionDeleteDialog } from "@/components/transactions/transaction-delete-dialog"
import { TransactionFilters, FilterState, FiltrosAtivos, ChipDeFiltro } from "@/components/transactions/transaction-filters"
import { DiarioResumo } from "@/components/transactions/diario-resumo"
import { ContaDoLancamento } from "@/components/transactions/conta-do-lancamento"
import {
  ConfirmarEfetivacaoDialog,
  type LancamentoParaEfetivar,
} from "@/components/transactions/confirmar-efetivacao-dialog"
import { DetalheDoLancamento } from "@/components/transactions/detalhe-do-lancamento"
import { SeloDeSugerida } from "@/components/transactions/selo-de-sugerida"
import { MarcadorTag } from "@/components/tags/marcador-tag"
import { getTags } from "@/services/tags"
import { useAvisoDoSalario } from "@/components/salario/AvisoDoSalario"
import { MarcaDoVinculo } from "@/components/transactions/marca-do-vinculo"
import { AcoesDoVinculo, TipoDoGastoRelacionado, VincularTransacaoDialog } from "@/components/transactions/vincular-transacao"
import { usePlan } from "@/hooks/use-plan"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { urlDaPrincipal } from "@/services/vinculos"
import Link from "next/link"

import { api } from "@/services/apiClient"
import { PrincipalDoVinculo, Transaction, TransactionType } from "@/types/transactions"
import { Account } from "@/types/accounts"
import { Category } from "@/types/categories"
import { cn } from "@/lib/utils"
import { lerData } from "@/lib/datas"
import { paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { ROTULO_SEM_CLASSE, VALOR_SEM_CLASSE } from "@/lib/classes"

type ViewMode = 'WEEK' | 'MONTH' | 'YEAR'
type Direcao = "entrada" | "saida" | "transferencia"

// O intervalo de datas de cada aba do período
const intervaloDoPeriodo = (viewMode: ViewMode, data: Date) => {
    if (viewMode === 'WEEK') return { inicio: startOfWeek(data, { locale: ptBR }), fim: endOfWeek(data, { locale: ptBR }) }
    if (viewMode === 'YEAR') return { inicio: startOfYear(data), fim: endOfYear(data) }
    return { inicio: startOfMonth(data), fim: endOfMonth(data) }
}

// "2026-10-01" vira uma data local, sem o deslocamento do fuso
const dataLocal = (dia: string) => {
    const [ano, mes, d] = dia.split('-').map(Number)
    return new Date(ano, mes - 1, d)
}

interface ConfiguracaoDoTipo {
    icone: TipoDeIcone
    // Cor do ícone quando a transação não tem categoria
    cor: string
    rotulo: string
    variante: "success" | "destructive" | "info" | "secondary"
}

// Ícone, cor e pílula de cada tipo; a cor sempre vem com o nome do tipo
const configuracaoDoTipo = (type: TransactionType): ConfiguracaoDoTipo => {
    switch (type) {
        case "INCOME":
            return { icone: ArrowUpCircle, cor: "text-inflow", rotulo: "Entrada", variante: "success" }
        case "EXPENSE":
            return { icone: ArrowDownCircle, cor: "text-outflow", rotulo: "Saída", variante: "destructive" }
        case "CREDIT_CARD":
        case "CREDIT_CARD_EXPENSE":
            return { icone: CreditCard, cor: "text-outflow", rotulo: "Compra no cartão", variante: "destructive" }
        case "TRANSFER":
        case "TRANSFER_OUT":
        case "TRANSFER_IN":
            return { icone: ArrowRightLeft, cor: "text-info", rotulo: "Transferência", variante: "info" }
        case "INVOICE_PAYMENT":
            return { icone: Receipt, cor: "text-fg-secondary", rotulo: "Pagamento de fatura", variante: "secondary" }
        default:
            return { icone: ArrowRightCircle, cor: "text-muted-foreground", rotulo: "Outro", variante: "secondary" }
    }
}

// Sinal do valor: saídas com "−", entradas com "+" e transferência com "→"
const direcaoDe = (type: TransactionType): Direcao => {
    if (type === 'EXPENSE' || type === 'CREDIT_CARD' || type === 'CREDIT_CARD_EXPENSE' || type === 'TRANSFER_OUT' || type === 'INVOICE_PAYMENT') return "saida"
    if (type === 'TRANSFER') return "transferencia"
    return "entrada"
}

// Ícone da categoria (cor do usuário) ou, sem categoria, o ícone do tipo
function IconeDoLancamento({ transaction, tamanho }: { transaction: Transaction, tamanho: "sm" | "md" }) {
    const categoria = transaction.category_detail
    const caixa = tamanho === "md" ? "h-9 w-9" : "h-8 w-8"
    if (categoria) {
        return (
            <span
                aria-hidden="true"
                className={cn("flex shrink-0 items-center justify-center rounded-md", caixa)}
                style={{ backgroundColor: `${categoria.color}1f`, color: categoria.color }}
            >
                <LucideIcon name={categoria.icon || "Tag"} className="h-4 w-4" />
            </span>
        )
    }
    const tipo = configuracaoDoTipo(transaction.type)
    const Icone = tipo.icone
    return (
        <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center rounded-md bg-elevated", caixa, tipo.cor)}>
            <Icone className="h-4 w-4" />
        </span>
    )
}

// Ponto com a cor de uma conta, categoria ou tag (dado do usuário)
function PontoDeCor({ cor }: { cor?: string }) {
    return (
        <span
            aria-hidden="true"
            className={cn("h-2 w-2 shrink-0 rounded-full", !cor && "bg-muted-foreground")}
            style={cor ? { backgroundColor: cor } : undefined}
        />
    )
}

export default function TransactionsPage() {
  const [data, setData] = useState<Transaction[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  // CONTRATO-09: total de cada dia, sobre o filtro inteiro, calculado pela API
  const [totaisDoDia, setTotaisDoDia] = useState<Record<string, string>>({})
  const [accounts, setAccounts] = useState<Account[]>([])
  const [categories, setCategories] = useState<Category[]>([])

  // Dialog state
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isTransferOpen, setIsTransferOpen] = useState(false)
  const [isCardExpenseOpen, setIsCardExpenseOpen] = useState(false)
  const [isInvoicePaymentOpen, setIsInvoicePaymentOpen] = useState(false)
  const [formType, setFormType] = useState<"INCOME" | "EXPENSE">("INCOME")

  // Edit/Delete state
  const [transactionToEdit, setTransactionToEdit] = useState<Transaction | null>(null)
  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [abertoId, setAbertoId] = useState<string | null>(null)
  const [executandoLote, setExecutandoLote] = useState(false)
  const [confirmarExclusaoLote, setConfirmarExclusaoLote] = useState(false)
  const [confirmarEfetivacaoLote, setConfirmarEfetivacaoLote] = useState(false)
  const [transacaoParaEfetivar, setTransacaoParaEfetivar] = useState<Transaction | null>(null)
  const [efetivandoUnica, setEfetivandoUnica] = useState(false)
  const [tagsFiltro, setTagsFiltro] = useState<{ id: string; name: string }[]>([])

  const alternarExpandir = (id: string) => {
      setAbertoId((atual) => (atual === id ? null : id))
  }

  const handleOpenForm = (type: "INCOME" | "EXPENSE") => {
      setFormType(type)
      setIsFormOpen(true)
  }

  const handleFormSuccess = () => {
      fetchTransactions()
  }

  // SALARIO-19: lançar ou efetivar um salário recebido abre o aviso da divisão
  const { conferirSalario, avisoDoSalario } = useAvisoDoSalario()
  const { abrirRegistro, abrirLote } = useRegistroGlobal()

  const handleEdit = (transaction: Transaction) => {
      setTransactionToEdit(transaction)

      if (transaction.type === "INCOME" || transaction.type === "EXPENSE") {
          setFormType(transaction.type)
          setIsFormOpen(true)
      } else if (transaction.type === "TRANSFER" || transaction.type === "TRANSFER_OUT" || transaction.type === "TRANSFER_IN") {
          setIsTransferOpen(true)
      } else if (transaction.type === "CREDIT_CARD_EXPENSE" || transaction.type === "CREDIT_CARD") {
          setIsCardExpenseOpen(true)
      } else {
          toast.info("Este tipo de lançamento não pode ser editado pela lista. Abra a fatura do cartão para alterá-lo.")
      }
  }

  // VINCULO-01 e VINCULO-02: o gasto relacionado nasce com a principal; a
  // transação existente é ligada pela busca
  const [principalDoNovo, setPrincipalDoNovo] = useState<PrincipalDoVinculo | null>(null)
  const [transacaoAVincular, setTransacaoAVincular] = useState<Transaction | null>(null)

  const lancarRelacionado = (principal: Transaction, tipo: TipoDoGastoRelacionado) => {
      setTransactionToEdit(null)
      setPrincipalDoNovo({ id: principal.id, description: principal.description, date: principal.purchase_date || principal.date })
      if (tipo === "EXPENSE") {
          setFormType("EXPENSE")
          setIsFormOpen(true)
      } else {
          setIsCardExpenseOpen(true)
      }
  }

  const handleDelete = (transaction: Transaction) => {
      setTransactionToDelete(transaction)
  }

  const fetchCategories = async () => {
      try {
          const response = await api.get("/categories/")
          // O backend pode retornar { results: [...] } ou direto o array
          const catData = response.data
          setCategories(Array.isArray(catData) ? catData : (catData?.results ?? []))
      } catch (error) {
          // CONTRATO-33: nenhuma falha silenciosa
          tratarErro(error, { mensagemPadrao: "Não foi possível carregar as categorias.", tentarDeNovo: fetchCategories })
      }
  }

  useEffect(() => {
      fetchCategories()
  }, [])

  const searchParams = useSearchParams()
  const searchParam = searchParams.get("search")
  const categoryParam = searchParams.get("category")
  const categoryIdParams = searchParams.getAll("categoryId")
  const tagIdParams = [...searchParams.getAll("tagIds"), ...searchParams.getAll("tag")].filter(Boolean)
  const withoutTagParam = searchParams.get("without_tag") === "true" || searchParams.get("has_tags") === "false"
  const linkedParam = searchParams.get("linked") === "true"
  const dateBasisParam = searchParams.get("date_basis") === "report_date" ? "report_date" : undefined
  const statusParam = searchParams.get("status") === "PENDING" || searchParams.get("status") === "COMPLETED"
      ? (searchParams.get("status") as "PENDING" | "COMPLETED")
      : undefined
  const monthParam = searchParams.get("month")
  const yearParam = searchParams.get("year")
  const startDateParam = searchParams.get("startDate")
  const endDateParam = searchParams.get("endDate")
  const router = useRouter()

  // IMPORT-45: o atalho do resultado da importação abre a lista com o lote e
  // só as sugeridas. Com o lote, o período não vale: o extrato pode ser de
  // outros meses.
  const loteParam = searchParams.get("import_batch")
  const sugeridasParam = searchParams.get("suggested_category") === "true"
  const [lote, setLote] = useState<string | null>(loteParam)
  const [soSugeridas, setSoSugeridas] = useState(sugeridasParam)

  useEffect(() => {
      setLote(loteParam)
      setSoSugeridas(sugeridasParam)
      setPage(1)
  }, [loteParam, sugeridasParam])

  // VINCULO-31: o custo total de uma principal abre a lista com a principal
  // e as dependentes. As dependentes podem ter outra data: com a principal,
  // o período não vale.
  const principalParam = searchParams.get("principalId")
  const [principalId, setPrincipalId] = useState<string | null>(principalParam)

  useEffect(() => {
      setPrincipalId(principalParam)
      setPage(1)
  }, [principalParam])

  const { podeUsar, atualizarUso } = usePlan()
  const tagsLiberadas = podeUsar("tags") === true
  // VINCULO-20: com o recurso travado, o filtro da principal não abre
  const vinculosLiberados = podeUsar("vinculos") === true
  const abrirPrincipal = (id: string) => router.push(urlDaPrincipal(id))

  const limparFiltroDaPrincipal = () => {
      setPrincipalId(null)
      setPage(1)
      router.replace("/transacoes")
  }

  const limparFiltroDoLote = () => {
      setLote(null)
      setSoSugeridas(false)
      setPage(1)
      router.replace("/transacoes")
  }

  // Determine initial date from URL or default to current month
  const getInitialDate = () => {
      if (monthParam && yearParam) {
          const m = parseInt(monthParam)
          const y = parseInt(yearParam)
          if (!isNaN(m) && !isNaN(y)) {
              return new Date(y, m - 1, 1)
          }
      }
      return new Date()
  }

  const initialDate = getInitialDate()

  // Filters state
  const [search, setSearch] = useState(searchParam || "")
  // CONTRATO-08: o texto que vai para a API, 300 ms depois da última tecla
  const [buscaComEspera, setBuscaComEspera] = useState(searchParam || "")
  const initialCategories = categoryIdParams.length > 0 ? categoryIdParams : (categoryParam ? [categoryParam] : [])

  // Initialize filters based on default Period (Month) or URL params
  const [filters, setFilters] = useState<FilterState>({
      startDate: startDateParam ? parseISO(startDateParam) : startOfMonth(initialDate),
      endDate: endDateParam ? parseISO(endDateParam) : endOfMonth(initialDate),
      type: "ALL",
      categoryIds: initialCategories,
      accountId: "ALL",
      // CLASSE-33: o clique no gráfico por classe abre a lista com classId
      classIds: searchParams.getAll("classId"),
      tagIds: tagIdParams,
      without_tag: withoutTagParam,
      linked: linkedParam,
      date_basis: dateBasisParam,
      status: statusParam,
  })

  // Period View State
  const [viewMode, setViewMode] = useState<ViewMode>('MONTH')
  const [currentDate, setCurrentDate] = useState(initialDate)

  // Update dates when viewMode or currentDate changes
  useEffect(() => {
      // If we have custom start/end dates from URL, don't overwrite them on first load
      if (startDateParam && endDateParam && filters.startDate?.getTime() === parseISO(startDateParam).getTime()) {
          return
      }

      const { inicio, fim } = intervaloDoPeriodo(viewMode, currentDate)

      if (inicio.getTime() !== filters.startDate?.getTime() ||
          fim.getTime() !== filters.endDate?.getTime()) {
          // CONTRATO-06: filtro novo volta para a página 1 na mesma renderização
          setFilters({ ...filters, startDate: inicio, endDate: fim })
          setPage(1)
      }
  }, [viewMode, currentDate])

  const navigatePeriod = (direction: 'PREV' | 'NEXT') => {
      if (viewMode === 'WEEK') {
          setCurrentDate(prev => direction === 'PREV' ? subWeeks(prev, 1) : addWeeks(prev, 1))
      } else if (viewMode === 'MONTH') {
          setCurrentDate(prev => direction === 'PREV' ? subMonths(prev, 1) : addMonths(prev, 1))
      } else if (viewMode === 'YEAR') {
          setCurrentDate(prev => direction === 'PREV' ? subYears(prev, 1) : addYears(prev, 1))
      }
  }

  const getPeriodLabel = () => {
      if (viewMode === 'WEEK') {
          const start = startOfWeek(currentDate, { locale: ptBR })
          const end = endOfWeek(currentDate, { locale: ptBR })
          if (start.getMonth() === end.getMonth()) {
              return `${format(start, "dd")} a ${format(end, "dd 'de' MMMM", { locale: ptBR })}`
          }
          return `${format(start, "dd/MM")} a ${format(end, "dd/MM")}`
      } else if (viewMode === 'MONTH') {
          const str = format(currentDate, "MMMM yyyy", { locale: ptBR })
          return str.charAt(0).toUpperCase() + str.slice(1)
      } else {
          return format(currentDate, "yyyy")
      }
  }

  const rotuloAnterior = viewMode === "WEEK" ? "Semana anterior" : viewMode === "YEAR" ? "Ano anterior" : "Mês anterior"
  const rotuloSeguinte = viewMode === "WEEK" ? "Próxima semana" : viewMode === "YEAR" ? "Próximo ano" : "Próximo mês"

  // Handle URL parameter changes after initial mount
  const searchParamsKey = searchParams.toString()
  const lastSearchParamsKeyRef = useRef(searchParamsKey)

  useEffect(() => {
      const category = searchParams.get("category")
      const urlCategoryIds = searchParams.getAll("categoryId").filter(Boolean)
      const urlTagIds = [...searchParams.getAll("tagIds"), ...searchParams.getAll("tag")].filter(Boolean)
      const urlClassIds = searchParams.getAll("classId").filter(Boolean)
      const urlWithoutTag = searchParams.get("without_tag") === "true" || searchParams.get("has_tags") === "false"
      const urlLinked = searchParams.get("linked") === "true"
      const urlDateBasis = searchParams.get("date_basis") === "report_date" ? "report_date" : undefined
      const urlStatusRaw = searchParams.get("status")
      const urlStatus = urlStatusRaw === "PENDING" || urlStatusRaw === "COMPLETED" ? urlStatusRaw : undefined
      const searchVal = searchParams.get("search")

      if (lastSearchParamsKeyRef.current !== searchParamsKey) {
          lastSearchParamsKeyRef.current = searchParamsKey
          if (urlTagIds.length > 0 || urlWithoutTag || urlLinked || urlDateBasis || urlStatus || urlCategoryIds.length > 0 || urlClassIds.length > 0) {
              setFilters(prev => ({
                  ...prev,
                  ...(urlCategoryIds.length > 0 ? { categoryIds: urlCategoryIds } : {}),
                  ...(urlClassIds.length > 0 ? { classIds: urlClassIds } : {}),
                  ...(urlTagIds.length > 0 ? { tagIds: urlTagIds } : {}),
                  without_tag: urlWithoutTag,
                  linked: urlLinked,
                  date_basis: urlDateBasis,
                  status: urlStatus,
              }))
              setPage(1)
          }
      }

      if (category && (category === "sem_categoria" || categories.length > 0)) {
          setFilters(prev => ({
              ...prev,
              categoryIds: [category]
          }))
          setPage(1)
          if (!searchVal) {
              setSearch("")
          }
      } else if (searchVal && categories.length > 0) {
          // Fallback: Se não temos ID mas temos busca, tentamos ver se a busca é o nome de uma categoria
          let categoryByName: Category | undefined = undefined

          // Procurar em categorias principais e subcategorias
          for (const cat of categories) {
              if (cat.name.toLowerCase() === searchVal.toLowerCase()) {
                  categoryByName = cat
                  break
              }
              if (cat.subcategories) {
                  const sub = cat.subcategories.find(s => s.name.toLowerCase() === searchVal.toLowerCase())
                  if (sub) {
                      categoryByName = sub
                      break
                  }
              }
          }

          if (categoryByName) {
              setFilters(prev => ({
                  ...prev,
                  categoryIds: [String(categoryByName.id)]
              }))
              setPage(1)
              setSearch("")
          } else {
              setSearch(searchVal)
          }
      } else if (searchVal) {
          setSearch(searchVal)
      }
  }, [searchParamsKey, categories]) // Adicionado categories como dependência para o fallback funcionar

  const handleConfirm = async (transaction: Transaction) => {
      setEfetivandoUnica(true)
      try {
          const resposta = await api.patch<Transaction>(`/transactions/${transaction.id}/`, { status: "COMPLETED" })
          toast.success("Lançamento efetivado.")
          setTransacaoParaEfetivar(null)
          fetchTransactions()
          void conferirSalario(resposta.data)
      } catch (error) {
          // CONTRATO-33: nenhuma falha silenciosa
          tratarErro(error, { mensagemPadrao: "Não foi possível efetivar o lançamento. Tente de novo." })
      } finally {
          setEfetivandoUnica(false)
      }
  }

  const dadosParaEfetivar: LancamentoParaEfetivar | null = useMemo(() => {
      if (!transacaoParaEfetivar) return null
      const contaId = transacaoParaEfetivar.account || transacaoParaEfetivar.account_detail?.id
      const conta = contaId ? accounts.find((a) => a.id === contaId) : undefined
      return {
          id: transacaoParaEfetivar.id,
          description: transacaoParaEfetivar.description,
          amount: transacaoParaEfetivar.amount,
          date: transacaoParaEfetivar.date,
          type: transacaoParaEfetivar.type === "INCOME" ? "INCOME" : "EXPENSE",
          accountName: conta?.name ?? transacaoParaEfetivar.account_detail?.name ?? null,
      }
  }, [transacaoParaEfetivar, accounts])

  // CONTRATO-07: cada busca cancela a anterior, e a resposta dela é descartada
  const buscaAtual = useRef<AbortController | null>(null)

  const fetchTransactions = async () => {
    buscaAtual.current?.abort()
    const controlador = new AbortController()
    buscaAtual.current = controlador
    try {
      setIsLoading(true)

      const params = new URLSearchParams()
      params.append('page', page.toString())
      params.append('page_size', pageSize.toString())

      if (lote) {
          params.append('import_batch', lote)
      } else if (principalId) {
          params.append('principalId', principalId)
      } else {
          if (filters.startDate) params.append('startDate', format(filters.startDate, 'yyyy-MM-dd'))
          if (filters.endDate) params.append('endDate', format(filters.endDate, 'yyyy-MM-dd'))
      }
      if (soSugeridas) params.append('suggested_category', 'true')
      if (filters.type && filters.type !== 'ALL') params.append('type', filters.type)
      // CONTRATO-10 a CONTRATO-12: as categorias escolhidas vão repetidas
      // (categoryId=a&categoryId=b); o backend inclui as subcategorias
      filters.categoryIds.forEach(id => params.append('categoryId', id))
      // CLASSE-34 e CLASSE-35: as classes vão repetidas, com sem_classe
      for (const id of filters.classIds ?? []) params.append('classId', id)
      if (filters.accountId && filters.accountId !== 'ALL') params.append('accountId', filters.accountId)
      // VINCULO-30: só as principais e as dependentes
      if (filters.linked) params.append('linked', 'true')
      if (filters.without_tag) params.append('without_tag', 'true')
      if (filters.date_basis === 'report_date') params.append('date_basis', 'report_date')
      if (filters.status) params.append('status', filters.status)

      if (filters.tagIds && filters.tagIds.length > 0) {
        filters.tagIds.forEach(tagId => {
          params.append('tagIds', tagId)
        })
      }

      if (buscaComEspera) params.append('search', buscaComEspera)

      const response = await api.get(`/transactions/?${params.toString()}`, { signal: controlador.signal })
      if (controlador.signal.aborted) return

      // CONTRATO-02: as transações vêm paginadas
      setData(response.data?.results ?? [])
      setSelectedIds([])
      setAbertoId(null)
      setTotal(response.data?.count ?? 0)
      setTotalPages(response.data?.total_pages ?? 0)
      setTotaisDoDia(response.data?.day_totals ?? {})
    } catch (error) {
      if (controlador.signal.aborted) return
      tratarErro(error, { mensagemPadrao: "Não foi possível carregar os lançamentos.", tentarDeNovo: fetchTransactions })
    } finally {
      if (buscaAtual.current === controlador) setIsLoading(false)
    }
  }

  const fetchAccounts = async () => {
    try {
        const response = await api.get("/accounts/")
        const accData = response.data
        setAccounts(Array.isArray(accData) ? accData : (accData?.results ?? []))
    } catch (error) {
        tratarErro(error, { mensagemPadrao: "Não foi possível carregar as contas.", tentarDeNovo: fetchAccounts })
    }
  }

  useEffect(() => {
    fetchAccounts()
  }, [])

  const tagIdsChave = (filters.tagIds ?? []).join(",")
  useEffect(() => {
    if (!tagsLiberadas || !tagIdsChave) return
    let ativo = true
    void getTags()
      .then((lista) => {
        if (ativo) setTagsFiltro(lista.map((t) => ({ id: t.id, name: t.name })))
      })
      .catch(() => {})
    return () => {
      ativo = false
    }
  }, [tagsLiberadas, tagIdsChave])

  const mapaDeCategorias = useMemo(() => {
    const mapa = new Map<string, { nome: string; paiNome?: string; cor?: string }>()
    const percorrer = (lista: Category[], paiNome?: string) => {
      for (const cat of lista) {
        mapa.set(String(cat.id), { nome: cat.name, paiNome, cor: cat.color })
        if (cat.subcategories?.length) percorrer(cat.subcategories, cat.name)
      }
    }
    percorrer(categories)
    return mapa
  }, [categories])

  const estiloPilulaCategoria = (cor?: string | null) =>
    cor
      ? {
          backgroundColor: `color-mix(in srgb, ${cor} 12%, transparent)`,
          borderColor: `color-mix(in srgb, ${cor} 28%, transparent)`,
          color: `color-mix(in srgb, ${cor} 76%, var(--az-text-primary, currentColor))`,
        }
      : undefined

  // CONTRATO-06 e CONTRATO-08: a busca vai 300 ms depois da última tecla,
  // já na página 1
  useEffect(() => {
    if (search === buscaComEspera) return
    const espera = setTimeout(() => {
      setBuscaComEspera(search)
      setPage(1)
    }, 300)
    return () => clearTimeout(espera)
  }, [search])

  // CONTRATO-05 a CONTRATO-07: um efeito só busca as transações
  useEffect(() => {
    fetchTransactions()
  }, [page, pageSize, filters, buscaComEspera, lote, soSugeridas, principalId])

  useEffect(() => () => buscaAtual.current?.abort(), [])

  const fetchTransactionsRef = useRef(fetchTransactions)
  fetchTransactionsRef.current = fetchTransactions
  useEffect(() => {
    const aoCriar = () => {
      void fetchTransactionsRef.current()
    }
    window.addEventListener("azimute:transacao-criada", aoCriar)
    return () => window.removeEventListener("azimute:transacao-criada", aoCriar)
  }, [])

  // AZ-24: chips dos filtros ativos, cada um removível, e "Limpar filtros"
  const aplicarFiltros = (novos: FilterState) => {
      setFilters(novos)
      setPage(1)
  }

  const nomeDaCategoria = (id: string) => {
      if (id === "sem_categoria") return "Sem Categoria"
      for (const cat of categories) {
          if (String(cat.id) === id) return cat.name
          const sub = cat.subcategories?.find(s => String(s.id) === id)
          if (sub) return sub.name
      }
      return "Categoria"
  }

  const periodoDasAbas = intervaloDoPeriodo(viewMode, currentDate)
  const periodoPersonalizado = !lote && !principalId && (
      filters.startDate?.getTime() !== periodoDasAbas.inicio.getTime() ||
      filters.endDate?.getTime() !== periodoDasAbas.fim.getTime()
  )
  const textoDoPeriodo = () => {
      const inicio = filters.startDate ? format(filters.startDate, "dd/MM/yyyy") : null
      const fim = filters.endDate ? format(filters.endDate, "dd/MM/yyyy") : null
      if (inicio && fim) return `${inicio} a ${fim}`
      if (inicio) return `Desde ${inicio}`
      if (fim) return `Até ${fim}`
      return "Todo o histórico"
  }

  const chips: ChipDeFiltro[] = []
  if (periodoPersonalizado) {
      chips.push({ chave: "periodo", rotulo: textoDoPeriodo(), remover: () => aplicarFiltros({ ...filters, startDate: periodoDasAbas.inicio, endDate: periodoDasAbas.fim }) })
  }
  if (filters.type !== "ALL") {
      const rotuloTipo =
          filters.type === "INCOME"
              ? "Entradas"
              : filters.type === "EXPENSE"
                ? "Saídas"
                : filters.type === "TRANSFER"
                  ? "Transferências"
                  : filters.type === "CREDIT_CARD"
                    ? "Compras no cartão"
                    : filters.type === "INVOICE_PAYMENT"
                      ? "Pagamentos de fatura"
                      : configuracaoDoTipo(filters.type as TransactionType).rotulo
      chips.push({ chave: "tipo", rotulo: rotuloTipo, remover: () => aplicarFiltros({ ...filters, type: "ALL" }) })
  }
  for (const id of filters.categoryIds) {
      chips.push({ chave: `categoria-${id}`, rotulo: nomeDaCategoria(id), remover: () => aplicarFiltros({ ...filters, categoryIds: filters.categoryIds.filter(c => c !== id) }) })
  }
  if (filters.accountId !== "ALL") {
      const conta = accounts.find(a => a.id === filters.accountId)
      chips.push({ chave: "conta", rotulo: `Conta: ${conta?.name ?? "selecionada"}`, remover: () => aplicarFiltros({ ...filters, accountId: "ALL" }) })
  }
  const classes = filters.classIds ?? []
  if (classes.length > 0) {
      const rotulo = classes.length === 1
          ? (classes[0] === VALOR_SEM_CLASSE ? ROTULO_SEM_CLASSE : "1 classe")
          : `${classes.length} classes`
      chips.push({ chave: "classes", rotulo, remover: () => aplicarFiltros({ ...filters, classIds: [] }) })
  }
  const tags = filters.tagIds ?? []
  if (tags.length > 0) {
      const mapaTags = new Map(tagsFiltro.map((t) => [t.id, t.name]))
      const todasResolvidas = tags.every((id) => mapaTags.has(id))
      if (todasResolvidas) {
          for (const id of tags) {
              chips.push({
                  chave: `tag-${id}`,
                  rotulo: `Marcador: ${mapaTags.get(id)}`,
                  remover: () => aplicarFiltros({ ...filters, tagIds: (filters.tagIds ?? []).filter((t) => t !== id) }),
              })
          }
      } else {
          chips.push({ chave: "tags", rotulo: tags.length === 1 ? "1 marcador" : `${tags.length} marcadores`, remover: () => aplicarFiltros({ ...filters, tagIds: [] }) })
      }
  }
  if (filters.linked) {
      chips.push({ chave: "vinculo", rotulo: "Com vínculo", remover: () => aplicarFiltros({ ...filters, linked: false }) })
  }
  if (filters.without_tag) {
      chips.push({ chave: "without_tag", rotulo: "Sem marcador", remover: () => aplicarFiltros({ ...filters, without_tag: false }) })
  }
  if (filters.date_basis === "report_date") {
      chips.push({ chave: "date_basis", rotulo: "Por data da compra", remover: () => aplicarFiltros({ ...filters, date_basis: undefined }) })
  }
  if (filters.status) {
      chips.push({ chave: "status", rotulo: filters.status === "PENDING" ? "Somente pendentes" : "Somente efetivadas", remover: () => aplicarFiltros({ ...filters, status: undefined }) })
  }

  const limparFiltros = () => {
      aplicarFiltros({
          startDate: periodoDasAbas.inicio,
          endDate: periodoDasAbas.fim,
          type: "ALL",
          categoryIds: [],
          accountId: "ALL",
          tagIds: [],
          classIds: [],
          linked: false,
          without_tag: false,
          date_basis: undefined,
          status: undefined,
      })
  }

  const alternarTipoResumo = (tipo: "INCOME" | "EXPENSE" | "ALL") => {
      aplicarFiltros({ ...filters, type: tipo })
  }

  const limparTipoEStatusResumo = () => {
      if (filters.type !== "ALL" || filters.status !== undefined) {
          aplicarFiltros({ ...filters, type: "ALL", status: undefined })
      }
  }

  const resumoPeriodo = useMemo(() => {
      let entradasCentavos = 0
      let saidasCentavos = 0
      let pendentesCentavos = 0
      let entradasQtd = 0
      let saidasQtd = 0
      let pendentesQtd = 0

      for (const transacao of data) {
          const valor = Math.abs(paraCentavos(transacao.amount))
          if (transacao.type === "INCOME") {
              entradasCentavos += valor
              entradasQtd += 1
          } else if (
              transacao.type === "EXPENSE" ||
              transacao.type === "CREDIT_CARD" ||
              transacao.type === "CREDIT_CARD_EXPENSE"
          ) {
              saidasCentavos += valor
              saidasQtd += 1
          }
          if (transacao.status === "PENDING") {
              pendentesCentavos += valor
              pendentesQtd += 1
          }
      }

      return {
          entradasCentavos,
          saidasCentavos,
          balancoCentavos: entradasCentavos - saidasCentavos,
          pendentesCentavos,
          entradasQtd,
          saidasQtd,
          pendentesQtd,
      }
  }, [data])

  const somentePendentes = filters.status === "PENDING"
  const transacoesVisiveis = data

  // Lançamentos agrupados por dia, do mais recente para o mais antigo
  const dias = (() => {
      const grupos: Record<string, Transaction[]> = {}
      for (const transacao of transacoesVisiveis) {
          (grupos[transacao.date] ??= []).push(transacao)
      }
      return Object.keys(grupos)
          .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())
          .map(dia => ({ dia, transacoes: grupos[dia] }))
  })()

  const totalDoDia = (dia: string) => (
      // CONTRATO-09: o total do dia vem de day_totals, não da soma da página
      <span className="flex items-center gap-2 text-xs text-muted-foreground" data-testid="total-do-dia">
          Saldo do dia
          <Valor valor={totaisDoDia[dia] ?? 0} />
      </span>
  )

  const selecionadas = transacoesVisiveis.filter((t) => selectedIds.includes(t.id))
  const todasSelecionadas = transacoesVisiveis.length > 0 && selectedIds.length === transacoesVisiveis.length

  const alternarSelecao = (id: string) => {
      setSelectedIds((prev) =>
          prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      )
  }

  const alternarTodas = () => {
      setSelectedIds(todasSelecionadas ? [] : transacoesVisiveis.map((t) => t.id))
  }

  const pendentesSelecionadasQtd = selecionadas.filter(
      (t) => t.status === "PENDING" && (t.type === "EXPENSE" || t.type === "INCOME")
  ).length
  const pendentesSelecionadas = pendentesSelecionadasQtd > 0

  const tipoCategoriaLote: "INCOME" | "EXPENSE" | null = (() => {
      if (selecionadas.length === 0) return null
      const aceitaCategoria = (t: Transaction) =>
          t.type === "INCOME" || t.type === "EXPENSE" || t.type === "CREDIT_CARD" || t.type === "CREDIT_CARD_EXPENSE"
      if (!selecionadas.every(aceitaCategoria)) return null
      const todasReceitas = selecionadas.every((t) => t.type === "INCOME")
      const todasDespesas = selecionadas.every((t) => t.type !== "INCOME")
      if (todasReceitas) return "INCOME"
      if (todasDespesas) return "EXPENSE"
      return null
  })()

  const trocarCategoriaInline = async (transaction: Transaction, categoryId: string) => {
      try {
          await api.patch(`/transactions/${transaction.id}/`, { category: categoryId })
          toast.success("Categoria atualizada.")
          fetchTransactions()
      } catch (error) {
          tratarErro(error, { mensagemPadrao: "Não foi possível trocar a categoria." })
      }
  }

  const duplicarLancamento = (transaction: Transaction) => {
      const catId =
          (typeof transaction.category === "object"
              ? (transaction.category as { id?: string })?.id
              : transaction.category) || transaction.category_detail?.id
      const accId =
          (typeof transaction.account === "object"
              ? (transaction.account as { id?: string })?.id
              : transaction.account) || transaction.account_detail?.id
      const cardId =
          (typeof transaction.credit_card === "object"
              ? (transaction.credit_card as { id?: string })?.id
              : transaction.credit_card) || transaction.credit_card_detail?.id

      const aba =
          transaction.type === "INCOME"
              ? "INCOME"
              : transaction.type === "CREDIT_CARD" || transaction.type === "CREDIT_CARD_EXPENSE"
                ? "CARD"
                : "EXPENSE"

      abrirRegistro({
          aba,
          dataInicial: new Date(),
          valoresIniciais: {
              description: transaction.description,
              amount: transaction.amount,
              categoryId: catId ?? "",
              accountId: accId,
              cardId,
          },
      })
  }

  const executarAcaoLote = async (
      action: "set_category" | "confirm_pending" | "delete",
      categoryId?: string
  ) => {
      if (selectedIds.length === 0) return
      setExecutandoLote(true)
      try {
          const res = await api.post<{ affected_count: number }>("/transactions/bulk-action/", {
              transaction_ids: selectedIds,
              action,
              ...(categoryId ? { category_id: categoryId } : {}),
          })
          const qtd = res.data?.affected_count ?? selectedIds.length
          if (action === "set_category") {
              toast.success(qtd === 1 ? "Categoria atualizada em 1 lançamento." : `Categoria atualizada em ${qtd} lançamentos.`)
          } else if (action === "confirm_pending") {
              toast.success(qtd === 1 ? "1 lançamento confirmado." : `${qtd} lançamentos confirmados.`)
          } else {
              toast.success(qtd === 1 ? "1 lançamento excluído." : `${qtd} lançamentos excluídos.`)
              void atualizarUso()
          }
          setSelectedIds([])
          fetchTransactions()
      } catch (error) {
          tratarErro(error, { mensagemPadrao: "Não foi possível concluir a ação em lote." })
      } finally {
          setExecutandoLote(false)
      }
  }

  const filtrosAtivos = chips.length > 0 || !!buscaComEspera
  // A busca também sai junto dos filtros, para a lista voltar inteira
  const limparFiltrosEBusca = () => {
      setSearch("")
      setBuscaComEspera("")
      limparFiltros()
  }

  // AZ-34: estado vazio com título, uma linha e uma ação
  const vazio = (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-16 text-center">
          <Inbox className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          {filtrosAtivos ? (
              <>
                  <h2 className="text-sm font-medium">Nenhum lançamento com estes filtros</h2>
                  <p className="text-sm text-fg-secondary">Remova um filtro ou volte para a lista completa.</p>
                  <Button variant="outline" size="sm" className="mt-2" onClick={limparFiltrosEBusca}>
                      <X aria-hidden="true" /> Limpar filtros
                  </Button>
              </>
          ) : (
              <>
                  <h2 className="text-sm font-medium">Nenhum lançamento neste período</h2>
                  <p className="text-sm text-fg-secondary">Registre o primeiro pelo botão Novo lançamento ou importe um extrato.</p>
                  <Button variant="outline" size="sm" className="mt-2" asChild>
                      <Link href="/importar">
                          <Upload aria-hidden="true" /> Importar extrato
                      </Link>
                  </Button>
              </>
          )}
      </div>
  )

  const seletorDePeriodo = (
      <div className="flex flex-wrap items-center gap-2">
          <Tabs value={viewMode} onValueChange={(v: string) => { setViewMode(v as ViewMode); setCurrentDate(new Date()) }} className="w-auto">
              <TabsList aria-label="Agrupar o período por">
                  <TabsTrigger value="WEEK">Semana</TabsTrigger>
                  <TabsTrigger value="MONTH">Mês</TabsTrigger>
                  <TabsTrigger value="YEAR">Ano</TabsTrigger>
              </TabsList>
          </Tabs>
          <div className="flex items-center rounded-md border border-border-strong">
              <Button variant="ghost" size="icon" onClick={() => navigatePeriod('PREV')} aria-label={rotuloAnterior} className="h-8 w-8 rounded-r-none">
                  <ChevronLeft aria-hidden="true" />
              </Button>
              <span className="min-w-[9.5rem] px-2 text-center font-mono text-sm" aria-live="polite">
                  {getPeriodLabel()}
              </span>
              <Button variant="ghost" size="icon" onClick={() => navigatePeriod('NEXT')} aria-label={rotuloSeguinte} className="h-8 w-8 rounded-l-none">
                  <ChevronRight aria-hidden="true" />
              </Button>
          </div>
      </div>
  )

  const acoes = (
      <>
          <Button variant="outline" asChild>
              <Link href="/importar?tab=export">
                  <Download aria-hidden="true" /> Exportar
              </Link>
          </Button>
          <DropdownMenu>
              <DropdownMenuTrigger asChild>
                  <Button>
                      <Plus aria-hidden="true" /> Novo lançamento
                  </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[220px]">
                  <DropdownMenuLabel className="label text-muted-foreground">Tipo de lançamento</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => abrirRegistro({ aba: "INCOME" })}>
                     <ArrowUpCircle className="mr-2 h-4 w-4 text-inflow" aria-hidden="true" /> Nova entrada
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => abrirRegistro({ aba: "EXPENSE" })}>
                     <ArrowDownCircle className="mr-2 h-4 w-4 text-outflow" aria-hidden="true" /> Nova saída
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => abrirRegistro({ aba: "CARD" })}>
                     <CreditCard className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" /> Compra no cartão
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setIsInvoicePaymentOpen(true)}>
                     <Receipt className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" /> Pagar fatura
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => abrirRegistro({ aba: "TRANSFER" })}>
                      <ArrowRightLeft className="mr-2 h-4 w-4 text-info" aria-hidden="true" /> Transferência
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => abrirLote()}>
                      <ListPlus className="mr-2 h-4 w-4 text-gold-line" aria-hidden="true" /> Lançar em lote (L)
                  </DropdownMenuItem>
              </DropdownMenuContent>
          </DropdownMenu>
      </>
  )

  // Filtro que vem de um atalho (importação ou principal), com a opção de limpar
  const filtroDoAtalho = (texto: string, limpar: () => void) => (
      <div role="status" className="flex items-center justify-between gap-3 rounded-md border border-l-[3px] border-border border-l-info bg-card px-4 py-2">
          <span className="text-sm text-fg-secondary">{texto}</span>
          <Button variant="ghost" size="sm" onClick={limpar}>
              <X aria-hidden="true" /> Limpar filtro
          </Button>
      </div>
  )

  return (
    <div className="container mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <CabecalhoDePagina
        titulo="Diário de Bordo"
        apoio="Todas as suas movimentações: entradas, saídas, transferências e pendências"
        periodo={seletorDePeriodo}
        acoes={acoes}
      />

      <DiarioResumo
        entradasCentavos={resumoPeriodo.entradasCentavos}
        saidasCentavos={resumoPeriodo.saidasCentavos}
        balancoCentavos={resumoPeriodo.balancoCentavos}
        pendentesCentavos={resumoPeriodo.pendentesCentavos}
        entradasQtd={resumoPeriodo.entradasQtd}
        saidasQtd={resumoPeriodo.saidasQtd}
        pendentesQtd={resumoPeriodo.pendentesQtd}
        totalLancamentos={total}
        paginaAtualQtd={data.length}
        totalPaginas={totalPages}
        tipoFiltroAtivo={filters.type}
        somentePendentes={somentePendentes}
        filtrosAtivos={filtrosAtivos}
        carregando={isLoading}
        onAlternarTipo={alternarTipoResumo}
        onAlternarPendentes={() => aplicarFiltros({ ...filters, status: filters.status === "PENDING" ? undefined : "PENDING" })}
        onLimparTipoEStatus={limparTipoEStatusResumo}
        onNovoLancamento={() => abrirRegistro({ aba: "EXPENSE" })}
        onLimparFiltros={limparFiltrosEBusca}
      />

      <div className="mb-4 flex items-center gap-2">
        <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
                type="search"
                aria-label="Buscar lançamentos"
                placeholder="Buscar por descrição"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        setBuscaComEspera(search)
                        setPage(1)
                    }
                }}
                className="pl-9"
            />
        </div>
        <TransactionFilters
           currentFilters={filters}
           onApplyFilters={aplicarFiltros}
        />
      </div>

      <FiltrosAtivos chips={chips} onLimpar={limparFiltros} className="mb-4" />

      {/* IMPORT-45: o filtro do atalho da importação, com a opção de limpar */}
      {(lote || soSugeridas) && (
        <div className="mb-4">
          {filtroDoAtalho(
              soSugeridas
                  ? (lote ? "Categorias sugeridas nesta importação" : "Categorias sugeridas pelo seu histórico")
                  : "Lançamentos desta importação",
              limparFiltroDoLote
          )}
        </div>
      )}

      {/* VINCULO-31: a lista da principal, com a opção de limpar */}
      {principalId && !lote && (
        <div className="mb-4">
          {filtroDoAtalho("Gasto principal e os gastos relacionados", limparFiltroDaPrincipal)}
        </div>
      )}

      <TransferFormDialog
        open={isTransferOpen}
        onOpenChange={(open) => {
            setIsTransferOpen(open)
            if (!open) setTransactionToEdit(null)
        }}
        onSuccess={handleFormSuccess}
        initialData={transactionToEdit}
      />
      <CardExpenseFormDialog
        open={isCardExpenseOpen}
        onOpenChange={(open) => {
            setIsCardExpenseOpen(open)
            if (!open) {
                setTransactionToEdit(null)
                setPrincipalDoNovo(null)
            }
        }}
        onSuccess={handleFormSuccess}
        initialData={transactionToEdit}
        principal={principalDoNovo}
      />
      <InvoicePaymentDialog
        open={isInvoicePaymentOpen}
        onOpenChange={setIsInvoicePaymentOpen}
        onSuccess={handleFormSuccess}
      />

      <TransactionDeleteDialog
        open={!!transactionToDelete}
        onOpenChange={(open) => !open && setTransactionToDelete(null)}
        onSuccess={handleFormSuccess}
        transaction={transactionToDelete}
      />

      <TransactionFormDialog
        open={isFormOpen}
        onOpenChange={(open) => {
            setIsFormOpen(open)
            if (!open) {
                setTransactionToEdit(null) // Clear edit state on close
                setPrincipalDoNovo(null)
            }
        }}
        onSuccess={(criada) => {
            handleFormSuccess()
            void conferirSalario(criada)
        }}
        type={formType}
        initialData={transactionToEdit}
        principal={principalDoNovo}
      />
      {avisoDoSalario}

      <VincularTransacaoDialog
        transacao={transacaoAVincular}
        onOpenChange={(open) => !open && setTransacaoAVincular(null)}
        onVinculada={handleFormSuccess}
      />

      {/* Celular: lista de dois níveis (DESIGN.md §5, Tabelas) */}
      <div className="space-y-4 md:hidden">
        {isLoading ? (
            <Card className="divide-y divide-border">
                {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3">
                        <Skeleton className="h-9 w-9 rounded-md" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-3 w-20" />
                        </div>
                        <Skeleton className="h-4 w-20" />
                    </div>
                ))}
            </Card>
        ) : transacoesVisiveis.length === 0 ? (
            <Card className="rounded-2xl border border-border/70 bg-card/80">{vazio}</Card>
        ) : dias.map(({ dia, transacoes }) => (
            <section key={dia} aria-label={format(dataLocal(dia), "dd 'de' MMMM", { locale: ptBR })} className="space-y-2">
                <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 items-center rounded-md border border-border-subtle bg-elevated px-2 font-mono text-xs font-semibold text-foreground">
                            {format(dataLocal(dia), "dd MMM", { locale: ptBR })}
                        </span>
                        <span className="text-xs capitalize text-muted-foreground">
                            {format(dataLocal(dia), "EEEE", { locale: ptBR })}
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {totalDoDia(dia)}
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-fg-muted hover:text-foreground"
                            title="Lançar neste dia"
                            aria-label={`Lançar em ${format(dataLocal(dia), "dd 'de' MMMM", { locale: ptBR })}`}
                            onClick={() => abrirRegistro({ aba: "EXPENSE", dataInicial: dataLocal(dia) })}
                        >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                    </div>
                </div>

                <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border/70 bg-card/80">
                    {transacoes.map((transaction) => {
                        const tipo = configuracaoDoTipo(transaction.type)
                        const isPending = transaction.status === 'PENDING'
                        const isExpanded = abertoId === transaction.id
                        const podeEfetivar = isPending && (transaction.type === "INCOME" || transaction.type === "EXPENSE")
                        const aceitaCategoria =
                            transaction.type === "INCOME" ||
                            transaction.type === "EXPENSE" ||
                            transaction.type === "CREDIT_CARD" ||
                            transaction.type === "CREDIT_CARD_EXPENSE"
                        const podeDuplicar = aceitaCategoria
                        const catIdAtual =
                            (typeof transaction.category === "object"
                                ? (transaction.category as { id?: string })?.id
                                : transaction.category) || transaction.category_detail?.id
                        const infoCat = catIdAtual ? mapaDeCategorias.get(String(catIdAtual)) : undefined
                        const tituloCat = transaction.category_detail
                            ? (infoCat?.paiNome ? `${infoCat.paiNome} › ${transaction.category_detail.name}` : transaction.category_detail.name)
                            : undefined

                        return (
                            <li
                                key={transaction.id}
                                data-testid="lancamento-no-celular"
                                className={cn("transition-colors duration-fast", isExpanded && "bg-elevated/40")}
                            >
                                <div
                                    onClick={() => alternarExpandir(transaction.id)}
                                    className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors duration-fast hover:bg-elevated"
                                >
                                    <IconeDoLancamento transaction={transaction} tamanho="md" />

                                    <div className="min-w-0 flex-1 space-y-1">
                                        <button
                                            type="button"
                                            aria-expanded={isExpanded}
                                            aria-controls={`detalhe-lancamento-mobile-${transaction.id}`}
                                            aria-label={
                                                isExpanded
                                                    ? `Ocultar detalhes de ${transaction.description}`
                                                    : `Mostrar detalhes de ${transaction.description}`
                                            }
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                alternarExpandir(transaction.id)
                                            }}
                                            title={transaction.description}
                                            className={cn("block max-w-full cursor-pointer truncate rounded-sm text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", isPending && "text-fg-secondary")}
                                        >
                                            {transaction.description}
                                        </button>

                                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                                            <ContaDoLancamento
                                                transaction={transaction}
                                                accounts={accounts}
                                                maxWidthClassName="max-w-[120px]"
                                            />

                                            {transaction.category_detail && (
                                                <span
                                                    className="inline-flex max-w-[120px] items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium"
                                                    style={estiloPilulaCategoria(transaction.category_detail.color)}
                                                >
                                                    <PontoDeCor cor={transaction.category_detail.color} />
                                                    <span className="truncate">{transaction.category_detail.name}</span>
                                                </span>
                                            )}

                                            {/* FATURA-16: a linha fica no vencimento; a data da compra aparece aqui */}
                                            {transaction.type === 'CREDIT_CARD' && transaction.purchase_date && (
                                                <span>
                                                    Compra em {format(lerData(transaction.purchase_date), "dd/MM")}
                                                </span>
                                            )}

                                            {/* Tags */}
                                            {transaction.tags_detail && transaction.tags_detail.length > 0 && (
                                                <span className="inline-flex max-w-full flex-wrap items-center gap-1">
                                                    {transaction.tags_detail.slice(0, 2).map(tag => (
                                                        <MarcadorTag key={tag.id} nome={tag.name} cor={tag.color} tamanho="xs" />
                                                    ))}
                                                    {transaction.tags_detail.length > 2 && (
                                                        <span className="rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                            +{transaction.tags_detail.length - 2}
                                                        </span>
                                                    )}
                                                </span>
                                            )}

                                            {isPending && <Badge variant="warning">Pendente</Badge>}

                                            {/* IMPORT-46 */}
                                            {transaction.category_suggested && <SeloDeSugerida />}
                                        </div>

                                        {/* VINCULO-24 e VINCULO-25 */}
                                        <MarcaDoVinculo
                                            transacao={transaction}
                                            onAbrirPrincipal={vinculosLiberados ? abrirPrincipal : undefined}
                                        />
                                    </div>

                                    <Valor valor={transaction.amount} direcao={direcaoDe(transaction.type)} className="shrink-0" />

                                    {podeEfetivar && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 shrink-0 text-inflow"
                                            onClick={(e) => {
                                                e.stopPropagation()
                                                setTransacaoParaEfetivar(transaction)
                                            }}
                                            title="Efetivar lançamento"
                                            aria-label={`Efetivar ${transaction.description}`}
                                        >
                                            <CheckCircle className="h-4 w-4" aria-hidden="true" />
                                        </Button>
                                    )}

                                    {/* VINCULO-01 a VINCULO-04 */}
                                    <AcoesDoVinculo
                                        transacao={transaction}
                                        liberado={vinculosLiberados}
                                        onLancarRelacionado={lancarRelacionado}
                                        onVincular={setTransacaoAVincular}
                                        onAlterado={handleFormSuccess}
                                        className="shrink-0"
                                    />

                                    <ChevronDown
                                        className={cn(
                                            "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
                                            isExpanded && "rotate-180 text-foreground"
                                        )}
                                        aria-hidden="true"
                                    />
                                </div>

                                {isExpanded && (
                                    <div className="border-t border-border-subtle px-4 pb-4 pt-2">
                                        <DetalheDoLancamento
                                            id={`detalhe-lancamento-mobile-${transaction.id}`}
                                            transaction={transaction}
                                            accounts={accounts}
                                            categories={categories}
                                            tipo={tipo}
                                            caminhoCategoria={tituloCat}
                                            aceitaCategoria={aceitaCategoria}
                                            catIdAtual={catIdAtual}
                                            podeEfetivar={podeEfetivar}
                                            podeDuplicar={podeDuplicar}
                                            vinculosLiberados={vinculosLiberados}
                                            onTrocarCategoria={(catId) => trocarCategoriaInline(transaction, catId)}
                                            onEfetivar={() => setTransacaoParaEfetivar(transaction)}
                                            onDuplicar={() => duplicarLancamento(transaction)}
                                            onEditar={() => handleEdit(transaction)}
                                            onExcluir={() => handleDelete(transaction)}
                                            onLancarRelacionado={lancarRelacionado}
                                            onVincular={setTransacaoAVincular}
                                            onAbrirPrincipal={vinculosLiberados ? abrirPrincipal : undefined}
                                            onAlterado={handleFormSuccess}
                                        />
                                    </div>
                                )}
                            </li>
                        )
                    })}
                </ul>
            </section>
        ))}
      </div>

      {/* Desktop: tabela master-detail sem scroll lateral */}
      <Card className="hidden overflow-hidden rounded-2xl border border-border/70 bg-card/80 md:block">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-11 pr-0">
                  <Checkbox
                    checked={todasSelecionadas}
                    onCheckedChange={alternarTodas}
                    aria-label="Selecionar todos os lançamentos desta página"
                    disabled={isLoading || transacoesVisiveis.length === 0}
                  />
                </TableHead>
                <TableHead className="w-auto">Lançamento</TableHead>
                <TableHead className="w-[140px] xl:w-[168px]">Categoria</TableHead>
                <TableHead className="w-[165px] xl:w-[215px]">Conta</TableHead>
                <TableHead className="w-[152px] text-right xl:w-[176px]">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
                {isLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                        <TableRow key={i} className="hover:bg-transparent">
                            <TableCell className="pr-0"><Skeleton className="h-4 w-4" /></TableCell>
                            <TableCell>
                                <div className="flex items-center gap-3">
                                    <Skeleton className="h-8 w-8 rounded-md" />
                                    <Skeleton className="h-4 w-40" />
                                </div>
                            </TableCell>
                            <TableCell><Skeleton className="h-5 w-24 rounded-full" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                            <TableCell><Skeleton className="ml-auto h-4 w-20" /></TableCell>
                        </TableRow>
                    ))
                ) : transacoesVisiveis.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={5} className="p-0">{vazio}</TableCell>
                    </TableRow>
                ) : dias.map(({ dia, transacoes }) => (
                    <Fragment key={dia}>
                        {/* Cabeçalho do dia */}
                        <TableRow className="border-border-subtle bg-surface/90 hover:bg-surface/90">
                            <TableCell colSpan={5} className="py-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-4">
                                    <div className="flex items-center gap-2.5">
                                        <span className="inline-flex h-6 items-center rounded-md border border-border-subtle bg-elevated px-2 font-mono text-xs font-semibold text-foreground">
                                            {format(dataLocal(dia), "dd MMM", { locale: ptBR })}
                                        </span>
                                        <span className="text-xs font-medium capitalize text-fg-secondary">
                                            {format(dataLocal(dia), "EEEE", { locale: ptBR })}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            · {transacoes.length} {transacoes.length === 1 ? "lançamento" : "lançamentos"}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {totalDoDia(dia)}
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="h-7 w-7 text-fg-muted hover:text-foreground"
                                            title="Lançar neste dia"
                                            aria-label={`Lançar em ${format(dataLocal(dia), "dd 'de' MMMM", { locale: ptBR })}`}
                                            onClick={() => abrirRegistro({ aba: "EXPENSE", dataInicial: dataLocal(dia) })}
                                        >
                                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                        </Button>
                                    </div>
                                </div>
                            </TableCell>
                        </TableRow>

                        {transacoes.map((transaction) => {
                            const tipo = configuracaoDoTipo(transaction.type)
                            const isPending = transaction.status === 'PENDING'
                            const isExpanded = abertoId === transaction.id
                            const podeEfetivar = isPending && (transaction.type === "INCOME" || transaction.type === "EXPENSE")
                            const selecionada = selectedIds.includes(transaction.id)
                            const aceitaCategoria =
                                transaction.type === "INCOME" ||
                                transaction.type === "EXPENSE" ||
                                transaction.type === "CREDIT_CARD" ||
                                transaction.type === "CREDIT_CARD_EXPENSE"
                            const podeDuplicar = aceitaCategoria
                            const catIdAtual =
                                (typeof transaction.category === "object"
                                    ? (transaction.category as { id?: string })?.id
                                    : transaction.category) || transaction.category_detail?.id
                            const infoCat = catIdAtual ? mapaDeCategorias.get(String(catIdAtual)) : undefined
                            const tituloCat = transaction.category_detail
                                ? (infoCat?.paiNome ? `${infoCat.paiNome} › ${transaction.category_detail.name}` : transaction.category_detail.name)
                                : undefined
                            const tagsVisiveis = transaction.tags_detail ?? []
                            const temLinhaSecundaria =
                                (transaction.type === 'CREDIT_CARD' && Boolean(transaction.purchase_date)) ||
                                tagsVisiveis.length > 0 ||
                                Boolean(transaction.category_suggested) ||
                                Boolean(transaction.principal_detail) ||
                                Boolean(transaction.total_cost)

                            return (
                                <Fragment key={transaction.id}>
                                    <TableRow
                                        onClick={() => alternarExpandir(transaction.id)}
                                        className={cn(
                                            "group cursor-pointer select-none",
                                            selecionada && !isExpanded && "bg-gold/5",
                                            isExpanded && "bg-elevated/70 hover:bg-elevated/70"
                                        )}
                                    >
                                        <TableCell className="w-11 pr-0" onClick={(e) => e.stopPropagation()}>
                                            <Checkbox
                                                checked={selecionada}
                                                onCheckedChange={() => alternarSelecao(transaction.id)}
                                                aria-label={`Selecionar ${transaction.description}`}
                                            />
                                        </TableCell>
                                        <TableCell className="min-w-0">
                                            <div className="flex min-w-0 items-center gap-3">
                                                <IconeDoLancamento transaction={transaction} tamanho="sm" />
                                                <div className="flex min-w-0 flex-1 flex-col gap-1">
                                                    <div className="flex min-w-0 items-center gap-1.5">
                                                        <span
                                                            title={transaction.description}
                                                            className={cn("min-w-0 truncate text-sm font-medium", isPending && "text-fg-secondary")}
                                                        >
                                                            {transaction.description}
                                                        </span>
                                                        {(transaction.is_recurring || transaction.recurring_source) && (
                                                            <Repeat className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Recorrente" />
                                                        )}
                                                        {isPending && <Badge variant="warning" className="shrink-0">Pendente</Badge>}
                                                    </div>
                                                    {temLinhaSecundaria && (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            {/* FATURA-16: a linha fica no vencimento; a data da compra aparece aqui */}
                                                            {transaction.type === 'CREDIT_CARD' && transaction.purchase_date && (
                                                                <span className="text-xs text-muted-foreground">
                                                                    Compra em {format(lerData(transaction.purchase_date), "dd/MM")}
                                                                </span>
                                                            )}
                                                            {tagsVisiveis.slice(0, 2).map(tag => (
                                                                <MarcadorTag key={tag.id} nome={tag.name} cor={tag.color} tamanho="xs" />
                                                            ))}
                                                            {tagsVisiveis.length > 2 && (
                                                                <span className="rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                                    +{tagsVisiveis.length - 2}
                                                                </span>
                                                            )}
                                                            {/* IMPORT-46 */}
                                                            {transaction.category_suggested && <SeloDeSugerida />}
                                                            {/* VINCULO-24 e VINCULO-25 */}
                                                            <MarcaDoVinculo
                                                                transacao={transaction}
                                                                onAbrirPrincipal={vinculosLiberados ? abrirPrincipal : undefined}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell onClick={(e) => e.stopPropagation()}>
                                            {aceitaCategoria ? (
                                                <SeletorCategoriaInline
                                                    categorias={categories}
                                                    tipo={transaction.type === "INCOME" ? "INCOME" : "EXPENSE"}
                                                    categoriaAtualId={catIdAtual}
                                                    onSelecionar={(catId) => trocarCategoriaInline(transaction, catId)}
                                                    trigger={
                                                        <button
                                                            type="button"
                                                            title={transaction.category_detail ? `${tituloCat} · Trocar categoria` : "Definir categoria"}
                                                            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-fg-secondary transition-colors hover:border-border-strong hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                            style={transaction.category_detail ? estiloPilulaCategoria(transaction.category_detail.color) : undefined}
                                                        >
                                                            {transaction.category_detail ? (
                                                                <>
                                                                    <PontoDeCor cor={transaction.category_detail.color} />
                                                                    <span className="truncate">{transaction.category_detail.name}</span>
                                                                </>
                                                            ) : (
                                                                <span className="truncate text-muted-foreground">Sem categoria</span>
                                                            )}
                                                        </button>
                                                    }
                                                />
                                            ) : transaction.category_detail ? (
                                                <span
                                                    title={tituloCat}
                                                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium text-fg-secondary"
                                                    style={estiloPilulaCategoria(transaction.category_detail.color)}
                                                >
                                                    <PontoDeCor cor={transaction.category_detail.color} />
                                                    <span className="truncate">{transaction.category_detail.name}</span>
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center rounded-full border border-border-subtle bg-surface px-2.5 py-0.5 text-xs text-muted-foreground">
                                                    Geral
                                                </span>
                                            )}
                                        </TableCell>
                                        <TableCell className="min-w-0">
                                            <ContaDoLancamento
                                                transaction={transaction}
                                                accounts={accounts}
                                                maxWidthClassName="max-w-full"
                                                className="text-sm text-fg-secondary"
                                            />
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <Valor valor={transaction.amount} direcao={direcaoDe(transaction.type)} className="shrink-0" />
                                                {podeEfetivar && (
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-7 w-7 shrink-0 text-inflow"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            setTransacaoParaEfetivar(transaction)
                                                        }}
                                                        title="Efetivar lançamento"
                                                        aria-label={`Efetivar ${transaction.description}`}
                                                    >
                                                        <CheckCircle className="h-4 w-4" aria-hidden="true" />
                                                    </Button>
                                                )}
                                                <button
                                                    type="button"
                                                    aria-expanded={isExpanded}
                                                    aria-controls={`detalhe-lancamento-${transaction.id}`}
                                                    aria-label={
                                                        isExpanded
                                                            ? `Ocultar detalhes de ${transaction.description}`
                                                            : `Mostrar detalhes de ${transaction.description}`
                                                    }
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        alternarExpandir(transaction.id)
                                                    }}
                                                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                >
                                                    <ChevronDown
                                                        className={cn(
                                                            "h-4 w-4 transition-transform duration-200",
                                                            isExpanded && "rotate-180 text-foreground"
                                                        )}
                                                        aria-hidden="true"
                                                    />
                                                </button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                    {isExpanded && (
                                        <TableRow className="bg-surface/90 hover:bg-surface/90">
                                            <TableCell colSpan={5} className="border-t border-border-subtle px-5 py-4">
                                                <DetalheDoLancamento
                                                    transaction={transaction}
                                                    accounts={accounts}
                                                    categories={categories}
                                                    tipo={tipo}
                                                    caminhoCategoria={tituloCat}
                                                    aceitaCategoria={aceitaCategoria}
                                                    catIdAtual={catIdAtual}
                                                    podeEfetivar={podeEfetivar}
                                                    podeDuplicar={podeDuplicar}
                                                    vinculosLiberados={vinculosLiberados}
                                                    onTrocarCategoria={(catId) => trocarCategoriaInline(transaction, catId)}
                                                    onEfetivar={() => setTransacaoParaEfetivar(transaction)}
                                                    onDuplicar={() => duplicarLancamento(transaction)}
                                                    onEditar={() => handleEdit(transaction)}
                                                    onExcluir={() => handleDelete(transaction)}
                                                    onLancarRelacionado={lancarRelacionado}
                                                    onVincular={setTransacaoAVincular}
                                                    onAbrirPrincipal={vinculosLiberados ? abrirPrincipal : undefined}
                                                    onAlterado={handleFormSuccess}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </Fragment>
                            )
                        })}
                    </Fragment>
                ))}
            </TableBody>
          </Table>
      </Card>

      <div className="mt-4 flex flex-col items-center gap-2 sm:flex-row sm:justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <label htmlFor="itens-por-pagina">Itens por página</label>
            <select
                id="itens-por-pagina"
                value={pageSize}
                onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setPage(1)
                }}
                className="h-8 cursor-pointer rounded-md border border-input bg-card px-2 font-mono text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
            </select>
        </div>
        <div className="w-full sm:w-auto [&>div]:border-t-0 [&>div]:p-0">
            <Paginacao
                pagina={page}
                totalDePaginas={totalPages}
                total={total}
                rotulo="lançamentos"
                carregando={isLoading}
                onMudarPagina={setPage}
            />
        </div>
      </div>
      {/* Barra flutuante de ações em lote */}
      {selectedIds.length > 0 && (
        <div
          role="region"
          aria-label="Ações em lote"
          className="fixed bottom-6 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-2 rounded-xl border border-border-strong bg-elevated px-4 py-2.5 shadow-[0_14px_34px_rgba(11,18,32,0.2)] md:flex dark:shadow-[0_14px_34px_rgba(0,0,0,0.55)]"
        >
          <span className="text-xs font-semibold text-foreground">
            {selectedIds.length} {selectedIds.length === 1 ? "selecionado" : "selecionados"}
          </span>
          <div className="h-4 w-px bg-border" />

          {tipoCategoriaLote ? (
            <SeletorCategoriaInline
              categorias={categories}
              tipo={tipoCategoriaLote}
              align="center"
              disabled={executandoLote}
              onSelecionar={(catId) => executarAcaoLote("set_category", catId)}
              trigger={
                <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" disabled={executandoLote}>
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                  Trocar categoria
                </Button>
              }
            />
          ) : (
            <span className="text-[11px] text-muted-foreground" title="Selecione apenas entradas ou apenas saídas para trocar categoria em lote">
              Tipos mistos
            </span>
          )}

          {pendentesSelecionadas && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 cursor-pointer gap-1.5 text-xs text-inflow"
              disabled={executandoLote}
              onClick={() => setConfirmarEfetivacaoLote(true)}
            >
              <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Confirmar pendentes
            </Button>
          )}

          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={executandoLote}
            onClick={() => setConfirmarExclusaoLote(true)}
          >
            <Trash className="h-3.5 w-3.5" aria-hidden="true" />
            Excluir
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs text-muted-foreground"
            disabled={executandoLote}
            onClick={() => setSelectedIds([])}
          >
            Limpar
          </Button>
        </div>
      )}

      <ConfirmarEfetivacaoDialog
        open={transacaoParaEfetivar !== null}
        onOpenChange={(aberto) => {
          if (!aberto && !efetivandoUnica) setTransacaoParaEfetivar(null)
        }}
        lancamento={dadosParaEfetivar}
        carregando={efetivandoUnica}
        onConfirmar={async () => {
          if (transacaoParaEfetivar) await handleConfirm(transacaoParaEfetivar)
        }}
      />

      <Dialog
        open={confirmarEfetivacaoLote}
        onOpenChange={(aberto) => {
          if (!aberto && !executandoLote) setConfirmarEfetivacaoLote(false)
        }}
      >
        <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle>
              {pendentesSelecionadasQtd === 1
                ? "Efetivar 1 lançamento pendente?"
                : `Efetivar ${pendentesSelecionadasQtd} lançamentos pendentes?`}
            </DialogTitle>
            <DialogDescription>
              Todos os lançamentos pendentes selecionados passarão para concluído, atualizando os
              saldos das contas e os relatórios do mês.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmarEfetivacaoLote(false)}
              disabled={executandoLote}
              className="cursor-pointer"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              loading={executandoLote}
              onClick={async () => {
                await executarAcaoLote("confirm_pending")
                setConfirmarEfetivacaoLote(false)
              }}
              className="cursor-pointer"
            >
              <Check aria-hidden="true" />
              Confirmar efetivação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmacaoDestrutiva
        aberta={confirmarExclusaoLote}
        onAbertaChange={setConfirmarExclusaoLote}
        titulo={`Excluir ${selectedIds.length} ${selectedIds.length === 1 ? "lançamento" : "lançamentos"}?`}
        descricao="Todos os lançamentos selecionados serão excluídos e os saldos recalculados. Isso não pode ser desfeito."
        rotuloConfirmar="Excluir selecionados"
        palavraConfirmacao="EXCLUIR"
        onConfirmar={() => executarAcaoLote("delete")}
      />
    </div>
  )
}
