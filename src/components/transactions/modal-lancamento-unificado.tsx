"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  AlignLeft,
  ArrowDownCircle,
  ArrowRightLeft,
  ArrowUpCircle,
  Calendar as CalendarIcon,
  CornerDownRight,
  CreditCard as CreditCardIcon,
  PlusCircle,
  Repeat,
  Search,
  Sparkles,
  Wallet,
} from "lucide-react"
import { toast } from "sonner"

import { AccountFormDialog } from "@/components/accounts/account-form-dialog"
import { CreditCardFormDialog } from "@/components/cards/credit-card-form-dialog"
import { CategoryForm } from "@/components/categories/CategoryForm"
import { AvisoCompacto } from "@/components/planos/recurso-bloqueado"
import { TagSelector } from "@/components/tags/TagSelector"
import { ZimiDicaRapida } from "@/components/transactions/zimi-dica-rapida"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LucideIcon } from "@/components/ui/icon-picker"
import { MoneyInput } from "@/components/ui/money-input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { usePlan } from "@/hooks/use-plan"
import { paraApi } from "@/lib/datas"
import { formatarMoeda, maiorQueZero } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import {
  type AbaDeLancamento,
  calcularMesFatura,
  lerUltimaConta,
  lerUltimoCartao,
  parsearEntradaRapida,
  salvarUltimaConta,
  salvarUltimoCartao,
} from "@/lib/lancamento-rapido"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { AccountTypeLabels, type Account } from "@/types/accounts"
import type { CreditCard } from "@/types/cards"
import type { Category } from "@/types/categories"
import type { Transaction } from "@/types/transactions"

interface CategoriaOrganizada extends Category {
  isSubcategory: boolean
  parentIcon?: string
  parentColor?: string
}

export interface ValoresIniciaisRegistro {
  description?: string
  amount?: string
  categoryId?: string
  accountId?: string
  cardId?: string
}

interface ModalLancamentoUnificadoProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  abaInicial?: AbaDeLancamento
  recorrentePadrao?: boolean
  dataInicial?: Date
  valoresIniciais?: ValoresIniciaisRegistro
  contas: Account[]
  cartoes: CreditCard[]
  categorias: Category[]
  historico: Transaction[]
  carregandoDependencias?: boolean
  onRecarregarDependencias?: () => void
  onCriado?: (criada?: Transaction) => void
}

type ErrosDeCampo = Partial<
  Record<
    | "description"
    | "amount"
    | "date"
    | "category_id"
    | "account_id"
    | "card_id"
    | "installments"
    | "frequency"
    | "source_account_id"
    | "target_account_id"
    | "tags",
    string
  >
>

function achatarCategorias(rawCats: Category[], tipo: "INCOME" | "EXPENSE"): CategoriaOrganizada[] {
  const filtradas = rawCats.filter((c) => c.type === tipo && c.is_active !== false)
  const lista: CategoriaOrganizada[] = []
  filtradas.forEach((parent) => {
    lista.push({ ...parent, isSubcategory: false })
    if (parent.subcategories) {
      parent.subcategories
        .filter((s) => s.is_active !== false)
        .forEach((child) => {
          lista.push({
            ...child,
            isSubcategory: true,
            parentIcon: parent.icon,
            parentColor: parent.color,
          })
        })
    }
  })
  return lista
}

export function ModalLancamentoUnificado({
  open,
  onOpenChange,
  abaInicial = "EXPENSE",
  recorrentePadrao = false,
  dataInicial,
  valoresIniciais,
  contas,
  cartoes,
  categorias,
  historico,
  carregandoDependencias = false,
  onRecarregarDependencias,
  onCriado,
}: ModalLancamentoUnificadoProps) {
  const { podeUsar, limite, limiteAtingido, atualizarUso } = usePlan()
  const cartoesLiberados = podeUsar("cartoes") !== false
  const parceladasLiberadas = podeUsar("compras_parceladas") === true
  const recorrentesLiberadas = podeUsar("transacoes_recorrentes") === true
  const tagsLiberadas = podeUsar("tags") === true
  const maxParcelas = limite("limite_parcelas")?.limit ?? 99
  const limiteCartoesAtingido = limiteAtingido("limite_cartoes")

  const contasAtivas = useMemo(() => contas.filter((c) => c.is_active !== false), [contas])

  const [aba, setAba] = useState<AbaDeLancamento>(abaInicial)
  const [entradaRapida, setEntradaRapida] = useState("")
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState<Date>(dataInicial ?? new Date())
  const [categoryId, setCategoryId] = useState("")
  const [accountId, setAccountId] = useState("")
  const [cardId, setCardId] = useState("")
  const [installments, setInstallments] = useState("1")
  const [sourceAccountId, setSourceAccountId] = useState("")
  const [targetAccountId, setTargetAccountId] = useState("")
  const [isRecurring, setIsRecurring] = useState(recorrentePadrao)
  const [frequency, setFrequency] = useState<"DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY">("MONTHLY")
  const [tags, setTags] = useState<string[]>([])
  const [erros, setErros] = useState<ErrosDeCampo>({})
  const [salvando, setSalvando] = useState(false)

  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [mostrarSugestoes, setMostrarSugestoes] = useState(false)
  const [isCategoryDialogOpen, setIsCategoryDialogOpen] = useState(false)
  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false)
  const [isCardDialogOpen, setIsCardDialogOpen] = useState(false)

  const descricaoInputRef = useRef<HTMLInputElement | null>(null)
  const entradaRapidaInputRef = useRef<HTMLInputElement | null>(null)
  const tipoCategoriaAtual: "INCOME" | "EXPENSE" = aba === "INCOME" ? "INCOME" : "EXPENSE"

  const categoriasDaAba = useMemo(
    () => achatarCategorias(categorias, tipoCategoriaAtual),
    [categorias, tipoCategoriaAtual]
  )

  // Inicializa ao abrir
  useEffect(() => {
    if (!open) return
    setAba(abaInicial)
    setEntradaRapida("")
    setDescription(valoresIniciais?.description ?? "")
    setAmount(valoresIniciais?.amount ?? "")
    setDate(dataInicial ?? new Date())
    setCategoryId(valoresIniciais?.categoryId ?? "")
    if (valoresIniciais?.accountId) setAccountId(valoresIniciais.accountId)
    if (valoresIniciais?.cardId) setCardId(valoresIniciais.cardId)
    setInstallments("1")
    setIsRecurring(recorrentePadrao && recorrentesLiberadas)
    setFrequency("MONTHLY")
    setTags([])
    setErros({})
    setMostrarSugestoes(false)
  }, [open, abaInicial, recorrentePadrao, dataInicial, valoresIniciais, recorrentesLiberadas])

  // Pré-seleciona conta e cartão lembrados quando listas carregam
  useEffect(() => {
    if (!open) return
    if (contasAtivas.length > 0) {
      const ultimaConta = lerUltimaConta()
      const contaPadrao = contasAtivas.find((c) => c.id === ultimaConta)?.id ?? contasAtivas[0].id
      setAccountId((atual) => (atual && contasAtivas.some((c) => c.id === atual) ? atual : contaPadrao))
      setSourceAccountId((atual) => (atual && contasAtivas.some((c) => c.id === atual) ? atual : contaPadrao))
      setTargetAccountId((atual) => {
        if (atual && contasAtivas.some((c) => c.id === atual)) return atual
        return contasAtivas.find((c) => c.id !== contaPadrao)?.id ?? ""
      })
    }
    if (cartoes.length > 0) {
      const ultimoCartao = lerUltimoCartao()
      const cartaoPadrao = cartoes.find((c) => c.id === ultimoCartao)?.id ?? cartoes[0].id
      setCardId((atual) => (atual && cartoes.some((c) => c.id === atual) ? atual : cartaoPadrao))
    }
  }, [open, contasAtivas, cartoes])

  const trocarAba = (novaAba: string) => {
    const proxima = novaAba as AbaDeLancamento
    const tipoAnterior: "INCOME" | "EXPENSE" = aba === "INCOME" ? "INCOME" : "EXPENSE"
    const tipoNovo: "INCOME" | "EXPENSE" = proxima === "INCOME" ? "INCOME" : "EXPENSE"
    if (tipoAnterior !== tipoNovo && categoryId) {
      const categoriasDoNovoTipo = achatarCategorias(categorias, tipoNovo)
      if (!categoriasDoNovoTipo.some((c) => c.id === categoryId)) {
        setCategoryId("")
      }
    }
    setErros({})
    setAba(proxima)
  }

  const sugestoes = useMemo(() => {
    if (aba === "TRANSFER") return []
    const termo = description.trim().toLowerCase()
    if (!termo) return []

    return historico
      .filter((t) => {
        const tipoCompativel =
          aba === "INCOME"
            ? t.type === "INCOME"
            : t.type === "EXPENSE" || t.type === "CREDIT_CARD_EXPENSE" || t.type === "CREDIT_CARD"
        return (
          tipoCompativel &&
          t.description &&
          t.description.toLowerCase().includes(termo) &&
          t.description.toLowerCase() !== termo
        )
      })
      .reduce<Transaction[]>((acc, current) => {
        if (!acc.some((item) => item.description === current.description)) {
          acc.push(current)
        }
        return acc
      }, [])
      .slice(0, 5)
  }, [aba, description, historico])

  const selecionarSugestao = (sugestao: Transaction) => {
    setDescription(sugestao.description)

    const catObj = sugestao.category as unknown
    const catId =
      typeof catObj === "string"
        ? catObj
        : catObj && typeof catObj === "object" && "id" in catObj
          ? String((catObj as { id: unknown }).id)
          : sugestao.category_detail?.id
    if (catId && categoriasDaAba.some((c) => c.id === catId)) {
      setCategoryId(catId)
    }

    if (aba === "CARD") {
      const cId =
        (typeof sugestao.credit_card === "object" ? (sugestao.credit_card as { id?: string })?.id : sugestao.credit_card) ||
        sugestao.credit_card_detail?.id
      if (cId && cartoes.some((c) => c.id === cId)) {
        setCardId(cId)
      }
    } else {
      const aId =
        (typeof sugestao.account === "object" ? (sugestao.account as { id?: string })?.id : sugestao.account) ||
        sugestao.account_detail?.id
      if (aId && contasAtivas.some((a) => a.id === aId)) {
        setAccountId(aId)
      }
    }

    setMostrarSugestoes(false)
    setErros((prev) => ({ ...prev, description: undefined, category_id: undefined }))
    toast.success("Categoria e destino preenchidos pelo histórico.", {
      icon: <Sparkles className="h-4 w-4" />,
      duration: 2000,
    })
  }

  const previewRapido = useMemo(() => {
    if (!entradaRapida.trim()) return null
    const parsed = parsearEntradaRapida(entradaRapida, {
      contas: contasAtivas,
      cartoes,
      historico,
      abaAtual: aba,
    })
    const tipoAlvo: "INCOME" | "EXPENSE" = (parsed.aba ?? aba) === "INCOME" ? "INCOME" : "EXPENSE"
    const categoriaNome = parsed.category_id
      ? achatarCategorias(categorias, tipoAlvo).find((c) => c.id === parsed.category_id)?.name
      : undefined
    const temAlgo =
      parsed.amount ||
      parsed.description ||
      parsed.account_name ||
      parsed.card_name ||
      categoriaNome
    if (!temAlgo) return null
    return { ...parsed, categoriaNome }
  }, [entradaRapida, contasAtivas, cartoes, historico, aba, categorias])

  const aplicarEntradaRapida = () => {
    if (!entradaRapida.trim()) return
    const resultado = parsearEntradaRapida(entradaRapida, {
      contas: contasAtivas,
      cartoes,
      historico,
      abaAtual: aba,
    })

    const novaAba = resultado.aba ?? aba
    if (resultado.aba && resultado.aba !== aba) {
      setAba(resultado.aba)
    }
    if (resultado.amount) setAmount(resultado.amount)
    if (resultado.description) setDescription(resultado.description)
    if (resultado.installments && parceladasLiberadas) {
      setInstallments(String(Math.min(resultado.installments, maxParcelas)))
    }
    if (resultado.card_id) setCardId(resultado.card_id)
    if (resultado.account_id) setAccountId(resultado.account_id)

    if (resultado.category_id) {
      const tipoAlvo: "INCOME" | "EXPENSE" = novaAba === "INCOME" ? "INCOME" : "EXPENSE"
      const catsAlvo = achatarCategorias(categorias, tipoAlvo)
      if (catsAlvo.some((c) => c.id === resultado.category_id)) {
        setCategoryId(resultado.category_id)
      }
    }

    setErros({})
    if (resultado.amount || resultado.description) {
      toast.success("Campos preenchidos pela digitação rápida.", { duration: 1800 })
    }
  }

  const cartaoSelecionado = useMemo(() => cartoes.find((c) => c.id === cardId), [cartoes, cardId])
  const previsaoFatura = useMemo(() => {
    if (aba !== "CARD" || !cartaoSelecionado?.closing_day) return null
    return calcularMesFatura(date, cartaoSelecionado.closing_day)
  }, [aba, cartaoSelecionado, date])

  const validar = (): boolean => {
    const novosErros: ErrosDeCampo = {}
    if (!maiorQueZero(amount)) {
      novosErros.amount = "O valor precisa ser maior que zero."
    }

    if (aba === "TRANSFER") {
      if (!sourceAccountId) novosErros.source_account_id = "Selecione a conta de origem."
      if (!targetAccountId) novosErros.target_account_id = "Selecione a conta que recebe."
      if (sourceAccountId && targetAccountId && sourceAccountId === targetAccountId) {
        novosErros.target_account_id = "A conta que recebe precisa ser diferente da conta de origem."
      }
    } else {
      if (description.trim().length < 3) {
        novosErros.description = "A descrição deve ter pelo menos 3 caracteres."
      }
      if (!categoryId) {
        novosErros.category_id = "Selecione uma categoria."
      }
      if (aba === "CARD") {
        if (!cardId) novosErros.card_id = "Selecione um cartão."
        const parc = Number(installments)
        if (!Number.isFinite(parc) || parc < 1 || parc > maxParcelas) {
          novosErros.installments = `Informe entre 1 e ${maxParcelas} parcelas.`
        }
      } else {
        if (!accountId) novosErros.account_id = "Selecione uma conta."
        if (isRecurring && !frequency) novosErros.frequency = "Selecione a frequência da recorrência."
      }
    }

    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  const salvar = async (manterAberto: boolean) => {
    if (aba === "CARD" && !cartoesLiberados) return
    if (!validar()) return

    setSalvando(true)
    const dataFormatada = paraApi(date)

    try {
      let criada: Transaction | undefined

      if (aba === "EXPENSE" || aba === "INCOME") {
        const res = await api.post<Transaction>("/transactions/", {
          description: description.trim(),
          amount,
          date: dataFormatada,
          category: categoryId,
          account: accountId,
          type: aba,
          is_recurring: recorrentesLiberadas ? isRecurring : false,
          frequency: recorrentesLiberadas && isRecurring ? frequency : undefined,
          tags: tagsLiberadas ? tags : [],
        })
        criada = res.data
        salvarUltimaConta(accountId)
      } else if (aba === "CARD") {
        const parc = parceladasLiberadas ? Number(installments) || 1 : 1
        const res = await api.post<Transaction>("/transactions/credit-card-expense/", {
          description: description.trim(),
          amount,
          date: dataFormatada,
          type: "CREDIT_CARD_EXPENSE",
          credit_card: cardId,
          category: categoryId,
          installments: parc,
          tags: tagsLiberadas ? tags : [],
        })
        criada = res.data
        salvarUltimoCartao(cardId)
      } else {
        const res = await api.post<Transaction>("/transactions/transfer/", {
          description: description.trim() || "Transferência",
          amount,
          date: dataFormatada,
          account_from: sourceAccountId,
          account_to: targetAccountId,
          type: "TRANSFER",
          tags: tagsLiberadas ? tags : [],
        })
        criada = res.data
        salvarUltimaConta(sourceAccountId)
      }

      toast.success(aba === "TRANSFER" ? "Transferência registrada." : "Lançamento registrado.")
      void atualizarUso()
      onCriado?.(criada)

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada", { detail: criada }))
      }

      if (manterAberto) {
        setEntradaRapida("")
        setDescription("")
        setAmount("")
        setCategoryId("")
        setInstallments("1")
        setErros({})
        setTimeout(() => descricaoInputRef.current?.focus(), 40)
      } else {
        onOpenChange(false)
      }
    } catch (error) {
      const formFake = {
        setError: (campo: string, { message }: { type: string; message: string }) => {
          setErros((prev) => ({ ...prev, [campo]: message }))
        },
      }
      tratarErro(error, {
        form: formFake,
        campos: {
          description: "description",
          amount: "amount",
          date: "date",
          purchase_date: "date",
          category: "category_id",
          account: "account_id",
          credit_card: "card_id",
          installments: "installments",
          frequency: "frequency",
          account_from: "source_account_id",
          account_to: "target_account_id",
          tags: "tags",
        },
        mensagemPadrao: "Não foi possível salvar o lançamento. Confira os campos e tente de novo.",
      })
    } finally {
      setSalvando(false)
    }
  }

  const cardBloqueado = aba === "CARD" && !cartoesLiberados
  const semContas = aba !== "CARD" && contasAtivas.length === 0 && !carregandoDependencias
  const semCartoes = aba === "CARD" && cartoes.length === 0 && !carregandoDependencias

  const iconeAba =
    aba === "INCOME" ? (
      <ArrowUpCircle className="h-5 w-5 text-inflow" />
    ) : aba === "CARD" ? (
      <CreditCardIcon className="h-5 w-5 text-outflow" />
    ) : aba === "TRANSFER" ? (
      <ArrowRightLeft className="h-5 w-5 text-info" />
    ) : (
      <ArrowDownCircle className="h-5 w-5 text-outflow" />
    )

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          size="md"
          layout="formulario"
          className="bg-card p-0 text-card-foreground"
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader className="border-b border-border bg-gradient-to-b from-elevated/70 to-card pb-5 pl-6 pr-14 pt-6 sm:rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-elevated"
              >
                {iconeAba}
              </div>
              <div className="flex flex-col gap-0.5 text-left">
                <DialogTitle>Registrar lançamento</DialogTitle>
                <DialogDescription>
                  Troque o tipo sem perder o que você já preencheu.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-6">

            {/* Abas rápidas de tipo */}
            <Tabs value={aba} onValueChange={trocarAba} className="mb-4">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="EXPENSE">Saída</TabsTrigger>
                <TabsTrigger value="CARD">Cartão</TabsTrigger>
                <TabsTrigger value="INCOME">Entrada</TabsTrigger>
                <TabsTrigger value="TRANSFER">Transf.</TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Digitação rápida em 1 linha */}
            <div className="mb-5 rounded-lg border border-border-subtle bg-surface p-3">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="entrada-rapida-input" className="text-xs font-medium text-fg-secondary">
                  Digitação rápida (opcional)
                </Label>
                <ZimiDicaRapida
                  nomeContaExemplo={contasAtivas[0]?.name}
                  nomeCartaoExemplo={cartoes[0]?.name}
                  onSelecionarExemplo={(texto) => {
                    setEntradaRapida(texto)
                    setTimeout(() => entradaRapidaInputRef.current?.focus(), 40)
                  }}
                />
              </div>
              <div className="mt-1.5 flex gap-2">
                <Input
                  id="entrada-rapida-input"
                  ref={entradaRapidaInputRef}
                  value={entradaRapida}
                  onChange={(e) => setEntradaRapida(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      aplicarEntradaRapida()
                    }
                  }}
                  placeholder="Ex.: 45,90 mercado nubank ou 120 tenis 3x inter"
                  className="h-9 text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={aplicarEntradaRapida}
                  disabled={!entradaRapida.trim()}
                >
                  Aplicar
                </Button>
              </div>
              {previewRapido && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                  {previewRapido.amount && (
                    <span className="rounded-md border border-border bg-elevated px-2 py-0.5 font-mono font-medium text-foreground">
                      {formatarMoeda(previewRapido.amount)}
                    </span>
                  )}
                  {previewRapido.description && (
                    <span className="rounded-md border border-border bg-elevated px-2 py-0.5 text-fg-secondary">
                      {previewRapido.description}
                    </span>
                  )}
                  {previewRapido.card_name && (
                    <span className="rounded-md border border-gold/40 bg-gold/10 px-2 py-0.5 font-medium text-foreground">
                      Cartão: {previewRapido.card_name}
                      {previewRapido.installments && previewRapido.installments > 1
                        ? ` (${previewRapido.installments}x)`
                        : ""}
                    </span>
                  )}
                  {previewRapido.account_name && (
                    <span className="rounded-md border border-gold/40 bg-gold/10 px-2 py-0.5 font-medium text-foreground">
                      Conta: {previewRapido.account_name}
                    </span>
                  )}
                  {previewRapido.categoriaNome && (
                    <span className="rounded-md border border-border bg-elevated px-2 py-0.5 text-fg-secondary">
                      Categoria: {previewRapido.categoriaNome}
                    </span>
                  )}
                </div>
              )}
            </div>

            {cardBloqueado ? (
              <div className="space-y-4">
                <AvisoCompacto />
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void salvar(false)
                }}
                className="space-y-4"
              >
                {/* Descrição */}
                <div className="space-y-1.5">
                  <Label htmlFor="lancamento-descricao">
                    {aba === "TRANSFER" ? "Descrição (opcional)" : "Descrição"}
                  </Label>
                  <div className="relative">
                    <AlignLeft
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      id="lancamento-descricao"
                      ref={descricaoInputRef}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value)
                        setMostrarSugestoes(true)
                        if (erros.description) setErros((prev) => ({ ...prev, description: undefined }))
                      }}
                      onFocus={() => setMostrarSugestoes(true)}
                      onBlur={() => setTimeout(() => setMostrarSugestoes(false), 180)}
                      placeholder={
                        aba === "INCOME"
                          ? "Ex.: Salário, Freelance"
                          : aba === "TRANSFER"
                            ? "Ex.: Reserva para cofrinho"
                            : "Ex.: Mercado, Farmácia, Aluguel"
                      }
                      autoComplete="off"
                      className="pl-9"
                    />

                    {mostrarSugestoes && sugestoes.length > 0 && (
                      <div className="absolute left-0 top-[calc(100%+4px)] z-20 w-full overflow-hidden rounded-lg border border-border-strong bg-popover shadow-md">
                        <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
                          <Search className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                          <span className="label text-muted-foreground">Sugestões do histórico</span>
                        </div>
                        <div className="p-1">
                          {sugestoes.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => selecionarSugestao(s)}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-3 py-2 text-left text-sm transition-colors hover:bg-elevated"
                            >
                              <span className="truncate font-medium">{s.description}</span>
                              {s.category_detail?.name && (
                                <span className="shrink-0 text-xs text-muted-foreground">
                                  {s.category_detail.name}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  {erros.description && <p className="text-xs text-outflow">{erros.description}</p>}
                </div>

                {/* Valor em linha própria (destaque) */}
                <div className="space-y-1.5">
                  <Label htmlFor="lancamento-valor">
                    {aba === "CARD" ? "Valor total" : "Valor"}
                  </Label>
                  <MoneyInput
                    id="lancamento-valor"
                    variante="destaque"
                    value={amount}
                    onValueChange={(v) => {
                      setAmount(v ?? "")
                      if (erros.amount) setErros((prev) => ({ ...prev, amount: undefined }))
                    }}
                  />
                  {erros.amount && <p className="text-xs text-outflow">{erros.amount}</p>}
                </div>

                {/* Data */}
                <div className="space-y-1.5">
                  <Label>{aba === "CARD" ? "Data da compra" : "Data"}</Label>
                  <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className={cn("w-full justify-start font-normal", !date && "text-muted-foreground")}
                      >
                        {format(date, "dd 'de' MMM, yyyy", { locale: ptBR })}
                        <CalendarIcon className="ml-auto h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={date}
                        onSelect={(d) => {
                          if (d) setDate(d)
                          setIsCalendarOpen(false)
                        }}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  {previsaoFatura && (
                    <p className="text-xs text-fg-secondary">
                      Entra na fatura de <span className="font-medium text-foreground">{previsaoFatura.label}</span>
                    </p>
                  )}
                </div>

                {/* Campos específicos de Conta / Cartão / Transferência */}
                {aba === "TRANSFER" ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Conta de origem</Label>
                      {semContas ? (
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={() => setIsAccountDialogOpen(true)}
                        >
                          <PlusCircle className="mr-2 h-4 w-4" aria-hidden="true" /> Criar conta
                        </Button>
                      ) : (
                        <Select
                          value={sourceAccountId}
                          onValueChange={(v) => {
                            if (v === "__new_account__") {
                              setIsAccountDialogOpen(true)
                              return
                            }
                            setSourceAccountId(v)
                            setErros((prev) => ({ ...prev, source_account_id: undefined }))
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione a origem" />
                          </SelectTrigger>
                          <SelectContent>
                            {contasAtivas.map((acc) => (
                              <SelectItem key={acc.id} value={acc.id}>
                                <div className="flex items-center gap-2">
                                  <Wallet className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                  <span>{acc.name}</span>
                                </div>
                              </SelectItem>
                            ))}
                            <SelectItem value="__new_account__" className="font-medium text-gold-line">
                              <div className="flex items-center gap-2">
                                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Nova conta</span>
                              </div>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                      {erros.source_account_id && (
                        <p className="text-xs text-outflow">{erros.source_account_id}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label>Conta que recebe</Label>
                      <Select
                        value={targetAccountId}
                        onValueChange={(v) => {
                          if (v === "__new_account__") {
                            setIsAccountDialogOpen(true)
                            return
                          }
                          setTargetAccountId(v)
                          setErros((prev) => ({ ...prev, target_account_id: undefined }))
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione o destino" />
                        </SelectTrigger>
                        <SelectContent>
                          {contasAtivas
                            .filter((acc) => acc.id !== sourceAccountId)
                            .map((acc) => (
                              <SelectItem key={acc.id} value={acc.id}>
                                <div className="flex items-center gap-2">
                                  <Wallet className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                  <span>{acc.name}</span>
                                </div>
                              </SelectItem>
                            ))}
                          <SelectItem value="__new_account__" className="font-medium text-gold-line">
                            <div className="flex items-center gap-2">
                              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Nova conta</span>
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {erros.target_account_id && (
                        <p className="text-xs text-outflow">{erros.target_account_id}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* Categoria */}
                    <div className="space-y-1.5">
                      <Label>Categoria</Label>
                      <Select
                        value={categoryId}
                        onValueChange={(val) => {
                          if (val === "__new_category__") {
                            setIsCategoryDialogOpen(true)
                            return
                          }
                          setCategoryId(val)
                          setErros((prev) => ({ ...prev, category_id: undefined }))
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione a categoria" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__new_category__" className="font-medium text-gold-line">
                            <div className="flex items-center gap-2">
                              <PlusCircle className="h-4 w-4" aria-hidden="true" />
                              <span>Nova categoria</span>
                            </div>
                          </SelectItem>
                          {categoriasDaAba.map((cat) => (
                            <SelectItem
                              key={cat.id}
                              value={cat.id}
                              className={cat.isSubcategory ? "pl-8" : "font-medium"}
                            >
                              <div className="flex items-center gap-2">
                                {cat.isSubcategory && (
                                  <CornerDownRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                )}
                                <LucideIcon
                                  name={cat.icon || cat.parentIcon || "Tag"}
                                  className="h-3.5 w-3.5"
                                  style={{ color: cat.color || cat.parentColor }}
                                />
                                <span>{cat.name}</span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {erros.category_id && <p className="text-xs text-outflow">{erros.category_id}</p>}
                    </div>

                    {/* Cartão ou Conta */}
                    {aba === "CARD" ? (
                      <div className="space-y-1.5">
                        <Label>Cartão</Label>
                        {semCartoes ? (
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={() => setIsCardDialogOpen(true)}
                            disabled={limiteCartoesAtingido}
                          >
                            <PlusCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                            {limiteCartoesAtingido ? "Limite de cartões atingido" : "Novo cartão"}
                          </Button>
                        ) : (
                          <Select
                            value={cardId}
                            onValueChange={(v) => {
                              if (v === "__new_card__") {
                                setIsCardDialogOpen(true)
                                return
                              }
                              setCardId(v)
                              setErros((prev) => ({ ...prev, card_id: undefined }))
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o cartão" />
                            </SelectTrigger>
                            <SelectContent>
                              {cartoes.map((card) => (
                                <SelectItem key={card.id} value={card.id}>
                                  <div className="flex items-center gap-2">
                                    <span
                                      aria-hidden="true"
                                      className={cn("h-2.5 w-2.5 rounded-full", !card.color && "bg-muted-foreground")}
                                      style={card.color ? { backgroundColor: card.color } : undefined}
                                    />
                                    <span>{card.name}</span>
                                  </div>
                                </SelectItem>
                              ))}
                              {!limiteCartoesAtingido && (
                                <SelectItem value="__new_card__" className="font-medium text-gold-line">
                                  <div className="flex items-center gap-2">
                                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Novo cartão</span>
                                  </div>
                                </SelectItem>
                              )}
                            </SelectContent>
                          </Select>
                        )}
                        {erros.card_id && <p className="text-xs text-outflow">{erros.card_id}</p>}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <Label>Conta</Label>
                        {semContas ? (
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={() => setIsAccountDialogOpen(true)}
                          >
                            <PlusCircle className="mr-2 h-4 w-4" aria-hidden="true" /> Criar conta
                          </Button>
                        ) : (
                          <Select
                            value={accountId}
                            onValueChange={(v) => {
                              if (v === "__new_account__") {
                                setIsAccountDialogOpen(true)
                                return
                              }
                              setAccountId(v)
                              setErros((prev) => ({ ...prev, account_id: undefined }))
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione a conta" />
                            </SelectTrigger>
                            <SelectContent>
                              {(Object.keys(AccountTypeLabels) as Array<keyof typeof AccountTypeLabels>).map(
                                (tipoConta) => {
                                  const grupo = contasAtivas.filter((a) => a.type === tipoConta)
                                  if (grupo.length === 0) return null
                                  return (
                                    <SelectGroup key={tipoConta}>
                                      <SelectLabel>{AccountTypeLabels[tipoConta]}</SelectLabel>
                                      {grupo.map((acc) => (
                                        <SelectItem key={acc.id} value={acc.id}>
                                          <div className="flex items-center gap-2">
                                            <span
                                              aria-hidden="true"
                                              className={cn("h-2 w-2 rounded-full", !acc.color && "bg-muted-foreground")}
                                              style={acc.color ? { backgroundColor: acc.color } : undefined}
                                            />
                                            <span>{acc.name}</span>
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </SelectGroup>
                                  )
                                }
                              )}
                              <SelectItem value="__new_account__" className="font-medium text-gold-line">
                                <div className="flex items-center gap-2">
                                  <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Nova conta</span>
                                </div>
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                        {erros.account_id && <p className="text-xs text-outflow">{erros.account_id}</p>}
                      </div>
                    )}
                  </div>
                )}

                {/* Parcelas (Cartão) */}
                {aba === "CARD" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="lancamento-parcelas">Parcelas</Label>
                    {parceladasLiberadas ? (
                      <div className="flex items-center gap-3">
                        <Input
                          id="lancamento-parcelas"
                          type="number"
                          min={1}
                          max={maxParcelas}
                          value={installments}
                          onChange={(e) => {
                            setInstallments(e.target.value)
                            setErros((prev) => ({ ...prev, installments: undefined }))
                          }}
                          className="w-24 font-mono"
                        />
                        <span className="text-xs text-muted-foreground">
                          {Number(installments) > 1
                            ? `Compra dividida em ${installments}x`
                            : "À vista no cartão"}
                        </span>
                      </div>
                    ) : (
                      <AvisoCompacto />
                    )}
                    {erros.installments && <p className="text-xs text-outflow">{erros.installments}</p>}
                  </div>
                )}

                {/* Recorrência (Entrada / Saída) */}
                {(aba === "EXPENSE" || aba === "INCOME") && (
                  <div className="rounded-lg border border-border-subtle p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Repeat className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        <div>
                          <p className="text-sm font-medium">Lançamento recorrente</p>
                          <p className="text-xs text-muted-foreground">
                            Cria 1 regra e gera os próximos lançamentos perto do vencimento
                          </p>
                        </div>
                      </div>
                      {recorrentesLiberadas ? (
                        <Switch checked={isRecurring} onCheckedChange={setIsRecurring} />
                      ) : (
                        <span className="text-xs text-muted-foreground">Plano Essencial+</span>
                      )}
                    </div>

                    {recorrentesLiberadas && isRecurring && (
                      <div className="mt-3 space-y-1.5 border-t border-border-subtle pt-3">
                        <Label>Frequência</Label>
                        <Select
                          value={frequency}
                          onValueChange={(v) => setFrequency(v as "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY")}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DAILY">Diária</SelectItem>
                            <SelectItem value="WEEKLY">Semanal</SelectItem>
                            <SelectItem value="MONTHLY">Mensal</SelectItem>
                            <SelectItem value="YEARLY">Anual</SelectItem>
                          </SelectContent>
                        </Select>
                        {erros.frequency && <p className="text-xs text-outflow">{erros.frequency}</p>}
                      </div>
                    )}
                  </div>
                )}

                {/* Marcadores */}
                {tagsLiberadas && (
                  <div className="space-y-1.5">
                    <Label>Marcadores</Label>
                    <TagSelector selectedTagIds={tags} onChange={setTags} />
                  </div>
                )}

                <DialogFooter className="flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onOpenChange(false)}
                    disabled={salvando}
                  >
                    Cancelar
                  </Button>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={salvando || semContas || semCartoes}
                      onClick={() => void salvar(true)}
                    >
                      Salvar e lançar outro
                    </Button>
                    <Button
                      type="submit"
                      loading={salvando}
                      disabled={salvando || semContas || semCartoes}
                    >
                      Salvar
                    </Button>
                  </div>
                </DialogFooter>
              </form>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Sub-diálogo de criação rápida de categoria */}
      <Dialog open={isCategoryDialogOpen} onOpenChange={setIsCategoryDialogOpen}>
        <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle>Nova categoria</DialogTitle>
          </DialogHeader>
          <CategoryForm
            defaultType={tipoCategoriaAtual}
            onSuccess={(categoriaCriada) => {
              setIsCategoryDialogOpen(false)
              onRecarregarDependencias?.()
              if (categoriaCriada?.id) {
                setCategoryId(categoriaCriada.id)
                setErros((prev) => ({ ...prev, category_id: undefined }))
              }
            }}
            onCancel={() => setIsCategoryDialogOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <AccountFormDialog
        open={isAccountDialogOpen}
        onOpenChange={setIsAccountDialogOpen}
        onSuccess={(conta) => {
          onRecarregarDependencias?.()
          if (!conta?.id) return
          if (aba === "TRANSFER") {
            if (!sourceAccountId) {
              setSourceAccountId(conta.id)
              setErros((prev) => ({ ...prev, source_account_id: undefined }))
            } else {
              setTargetAccountId(conta.id)
              setErros((prev) => ({ ...prev, target_account_id: undefined }))
            }
          } else {
            setAccountId(conta.id)
            setErros((prev) => ({ ...prev, account_id: undefined }))
          }
        }}
      />

      <CreditCardFormDialog
        open={isCardDialogOpen}
        onOpenChange={setIsCardDialogOpen}
        onSuccess={() => onRecarregarDependencias?.()}
      />
    </>
  )
}
