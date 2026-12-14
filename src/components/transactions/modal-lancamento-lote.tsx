"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { format, subDays } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Copy,
  CornerDownRight,
  CreditCard as CreditCardIcon,
  ListPlus,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { ZimiDicaRapida } from "@/components/transactions/zimi-dica-rapida"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { LucideIcon } from "@/components/ui/icon-picker"
import { MoneyInput } from "@/components/ui/money-input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { usePlan } from "@/hooks/use-plan"
import { paraApi } from "@/lib/datas"
import { deCentavos, formatarMoeda, maiorQueZero, paraCentavos } from "@/lib/dinheiro"
import {
  lerUltimaConta,
  lerUltimoCartao,
  parsearEntradaRapida,
  salvarUltimaConta,
  salvarUltimoCartao,
  sugerirCategoriaPeloHistorico,
} from "@/lib/lancamento-rapido"
import { cn } from "@/lib/utils"
import { tratarErro } from "@/lib/erros"
import { api } from "@/services/apiClient"
import type { Account } from "@/types/accounts"
import type { CreditCard } from "@/types/cards"
import type { Category } from "@/types/categories"
import type { Transaction } from "@/types/transactions"

type TipoLinha = "EXPENSE" | "CARD" | "INCOME"

interface LinhaDoLote {
  id: string
  tipo: TipoLinha
  description: string
  amount: string
  category_id: string
  destino_id: string
  installments: string
  erro?: string
  camposInvalidos?: {
    description?: boolean
    amount?: boolean
    category_id?: boolean
    destino_id?: boolean
  }
}

interface CategoriaItem extends Category {
  isSubcategory: boolean
  parentIcon?: string
  parentColor?: string
}

interface ModalLancamentoLoteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  dataInicial?: Date
  contas: Account[]
  cartoes: CreditCard[]
  categorias: Category[]
  historico: Transaction[]
  onConcluido?: () => void
}

function achatarPorTipo(categorias: Category[], tipo: "INCOME" | "EXPENSE"): CategoriaItem[] {
  const lista: CategoriaItem[] = []
  categorias
    .filter((c) => c.type === tipo && c.is_active !== false)
    .forEach((parent) => {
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

function criarIdLinha(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const MAX_ITENS_LOTE = 100

const BADGE_TIPO: Record<TipoLinha, { rotulo: string; prefixo: string; classe: string }> = {
  EXPENSE: {
    rotulo: "Saída",
    prefixo: "−",
    classe: "border-outflow/25 bg-outflow/10 text-outflow hover:bg-outflow/15",
  },
  CARD: {
    rotulo: "Cartão",
    prefixo: "",
    classe: "border-border-strong bg-elevated text-foreground hover:bg-surface",
  },
  INCOME: {
    rotulo: "Entrada",
    prefixo: "+",
    classe: "border-inflow/25 bg-inflow/10 text-inflow hover:bg-inflow/15",
  },
}

export function ModalLancamentoLote({
  open,
  onOpenChange,
  dataInicial,
  contas,
  cartoes,
  categorias,
  historico,
  onConcluido,
}: ModalLancamentoLoteProps) {
  const { podeUsar, limite, atualizarUso } = usePlan()
  const cartoesLiberados = podeUsar("cartoes") !== false && cartoes.length > 0
  const parceladasLiberadas = podeUsar("compras_parceladas") === true
  const maxParcelas = limite("limite_parcelas")?.limit ?? 99
  const usoDiario = limite("limite_transacoes_dia")
  const restanteDiario =
    usoDiario && usoDiario.limit !== null ? Math.max(0, usoDiario.limit - (usoDiario.used ?? 0)) : null

  const contasAtivas = useMemo(() => contas.filter((c) => c.is_active !== false), [contas])
  const categoriasDespesa = useMemo(() => achatarPorTipo(categorias, "EXPENSE"), [categorias])
  const categoriasReceita = useMemo(() => achatarPorTipo(categorias, "INCOME"), [categorias])

  const contaPadraoInicial = useMemo(() => {
    const ultima = lerUltimaConta()
    return contasAtivas.find((c) => c.id === ultima)?.id ?? contasAtivas[0]?.id ?? ""
  }, [contasAtivas])

  const cartaoPadraoInicial = useMemo(() => {
    const ultimo = lerUltimoCartao()
    return cartoes.find((c) => c.id === ultimo)?.id ?? cartoes[0]?.id ?? ""
  }, [cartoes])

  const [tipoPadrao, setTipoPadrao] = useState<TipoLinha>("EXPENSE")
  const [destinoPadrao, setDestinoPadrao] = useState<string>("")
  const [dataLote, setDataLote] = useState<Date>(dataInicial ?? new Date())
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [entradaRapida, setEntradaRapida] = useState("")
  const [linhas, setLinhas] = useState<LinhaDoLote[]>([])
  const [salvando, setSalvando] = useState(false)
  const [progresso, setProgresso] = useState<string | null>(null)
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false)

  const rapidaInputRef = useRef<HTMLInputElement | null>(null)

  const criarLinhaVazia = (tipo: TipoLinha, destino?: string): LinhaDoLote => {
    const destinoResolvido =
      destino ?? (tipo === "CARD" ? cartaoPadraoInicial : contaPadraoInicial)
    return {
      id: criarIdLinha(),
      tipo,
      description: "",
      amount: "",
      category_id: "",
      destino_id: destinoResolvido,
      installments: "1",
    }
  }

  const linhaPreenchida = (l: LinhaDoLote) =>
    l.description.trim().length > 0 || maiorQueZero(l.amount)

  useEffect(() => {
    if (!open) return
    setDataLote(dataInicial ?? new Date())
    setTipoPadrao("EXPENSE")
    setDestinoPadrao(contaPadraoInicial)
    setEntradaRapida("")
    setSalvando(false)
    setProgresso(null)
    setConfirmandoDescarte(false)
    setLinhas([
      criarLinhaVazia("EXPENSE", contaPadraoInicial),
      criarLinhaVazia("EXPENSE", contaPadraoInicial),
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dataInicial])

  // Atualiza destinos vazios quando contas terminarem de carregar
  useEffect(() => {
    if (!open || !contaPadraoInicial) return
    setDestinoPadrao((atual) => atual || contaPadraoInicial)
    setLinhas((prev) =>
      prev.map((l) =>
        !l.destino_id && l.tipo !== "CARD" ? { ...l, destino_id: contaPadraoInicial } : l
      )
    )
  }, [open, contaPadraoInicial])

  const garantirLinhaVaziaNoFim = (lista: LinhaDoLote[]): LinhaDoLote[] => {
    const ultima = lista[lista.length - 1]
    if (!ultima || linhaPreenchida(ultima)) {
      return [...lista, criarLinhaVazia(tipoPadrao, destinoPadrao)]
    }
    return lista
  }

  const trocarTipoPadrao = (novoTipo: TipoLinha) => {
    const novoDestino = novoTipo === "CARD" ? cartaoPadraoInicial : contaPadraoInicial
    setTipoPadrao(novoTipo)
    setDestinoPadrao(novoDestino)
    // Atualiza linhas que ainda estão totalmente em branco
    setLinhas((prev) =>
      prev.map((l) =>
        !linhaPreenchida(l) && !l.category_id
          ? { ...l, tipo: novoTipo, destino_id: novoDestino, installments: "1" }
          : l
      )
    )
  }

  const trocarDestinoPadrao = (novoDestino: string) => {
    setDestinoPadrao(novoDestino)
    setLinhas((prev) =>
      prev.map((l) =>
        !linhaPreenchida(l) && l.tipo === tipoPadrao ? { ...l, destino_id: novoDestino } : l
      )
    )
  }

  const atualizarLinha = (id: string, parcial: Partial<LinhaDoLote>) => {
    setConfirmandoDescarte(false)
    setLinhas((prev) => {
      const atualizadas = prev.map((l) =>
        l.id === id ? { ...l, ...parcial, erro: undefined, camposInvalidos: undefined } : l
      )
      return garantirLinhaVaziaNoFim(atualizadas)
    })
  }

  const alternarTipoLinha = (linha: LinhaDoLote) => {
    const ordem: TipoLinha[] = cartoesLiberados
      ? ["EXPENSE", "CARD", "INCOME"]
      : ["EXPENSE", "INCOME"]
    const proximo = ordem[(ordem.indexOf(linha.tipo) + 1) % ordem.length]
    const catAntigo = linha.tipo === "INCOME" ? "INCOME" : "EXPENSE"
    const catNovo = proximo === "INCOME" ? "INCOME" : "EXPENSE"
    const novoDestino =
      proximo === "CARD"
        ? cartaoPadraoInicial
        : linha.tipo === "CARD"
          ? contaPadraoInicial
          : linha.destino_id || contaPadraoInicial

    atualizarLinha(linha.id, {
      tipo: proximo,
      destino_id: novoDestino,
      category_id: catAntigo === catNovo ? linha.category_id : "",
      installments: "1",
    })
  }

  const sugerirAoSairDescricao = (linha: LinhaDoLote) => {
    if (linha.category_id || linha.description.trim().length < 2) return
    const tipoCat: "INCOME" | "EXPENSE" = linha.tipo === "INCOME" ? "INCOME" : "EXPENSE"
    const sugerida = sugerirCategoriaPeloHistorico(linha.description, tipoCat, historico)
    if (sugerida) {
      atualizarLinha(linha.id, { category_id: sugerida })
    }
  }

  const duplicarLinha = (linha: LinhaDoLote) => {
    setConfirmandoDescarte(false)
    const copia: LinhaDoLote = {
      ...linha,
      id: criarIdLinha(),
      erro: undefined,
      camposInvalidos: undefined,
    }
    setLinhas((prev) => {
      const idx = prev.findIndex((l) => l.id === linha.id)
      const proxima = [...prev]
      proxima.splice(idx + 1, 0, copia)
      return garantirLinhaVaziaNoFim(proxima)
    })
  }

  const removerLinha = (id: string) => {
    setConfirmandoDescarte(false)
    setLinhas((prev) => {
      const filtradas = prev.filter((l) => l.id !== id)
      return garantirLinhaVaziaNoFim(filtradas)
    })
  }

  // Preview ao vivo da barra rápida do lote
  const previewRapido = useMemo(() => {
    if (!entradaRapida.trim()) return null
    const parsed = parsearEntradaRapida(entradaRapida, {
      contas: contasAtivas,
      cartoes,
      historico,
      abaAtual: tipoPadrao === "CARD" ? "CARD" : tipoPadrao === "INCOME" ? "INCOME" : "EXPENSE",
    })
    const tipoResolvido: TipoLinha =
      parsed.aba === "INCOME"
        ? "INCOME"
        : parsed.aba === "CARD" && cartoesLiberados
          ? "CARD"
          : tipoPadrao
    const tipoCat: "INCOME" | "EXPENSE" = tipoResolvido === "INCOME" ? "INCOME" : "EXPENSE"
    const categoriaNome = parsed.category_id
      ? achatarPorTipo(categorias, tipoCat).find((c) => c.id === parsed.category_id)?.name
      : undefined
    return { ...parsed, tipoResolvido, categoriaNome }
  }, [entradaRapida, contasAtivas, cartoes, historico, tipoPadrao, cartoesLiberados, categorias])

  const inserirViaEntradaRapida = () => {
    if (!entradaRapida.trim() || !previewRapido) return
    const tipoNovo = previewRapido.tipoResolvido
    const destinoNovo =
      tipoNovo === "CARD"
        ? previewRapido.card_id ?? (tipoPadrao === "CARD" ? destinoPadrao : cartaoPadraoInicial)
        : previewRapido.account_id ?? (tipoPadrao !== "CARD" ? destinoPadrao : contaPadraoInicial)

    const linhaPreenchidaNova: LinhaDoLote = {
      id: criarIdLinha(),
      tipo: tipoNovo,
      description: previewRapido.description ?? "",
      amount: previewRapido.amount ?? "",
      category_id: previewRapido.category_id ?? "",
      destino_id: destinoNovo,
      installments:
        tipoNovo === "CARD" && previewRapido.installments && parceladasLiberadas
          ? String(Math.min(previewRapido.installments, maxParcelas))
          : "1",
    }

    setConfirmandoDescarte(false)
    setLinhas((prev) => {
      const idxVazia = prev.findIndex((l) => !linhaPreenchida(l))
      const proxima = [...prev]
      if (idxVazia >= 0) {
        proxima[idxVazia] = { ...linhaPreenchidaNova, id: prev[idxVazia].id }
      } else {
        proxima.push(linhaPreenchidaNova)
      }
      return garantirLinhaVaziaNoFim(proxima)
    })

    setEntradaRapida("")
    rapidaInputRef.current?.focus()
  }

  const linhasPreenchidas = useMemo(() => linhas.filter(linhaPreenchida), [linhas])

  const resumo = useMemo(() => {
    let totalSaidas = 0
    let qtdSaidas = 0
    let totalEntradas = 0
    let qtdEntradas = 0

    for (const l of linhasPreenchidas) {
      const valor = maiorQueZero(l.amount) ? paraCentavos(l.amount) : 0
      if (l.tipo === "INCOME") {
        totalEntradas += valor
        qtdEntradas += 1
      } else {
        totalSaidas += valor
        qtdSaidas += 1
      }
    }

    return {
      qtdSaidas,
      totalSaidas,
      qtdEntradas,
      totalEntradas,
      qtdTotal: linhasPreenchidas.length,
    }
  }, [linhasPreenchidas])

  const excedeLimiteDiario =
    restanteDiario !== null && linhasPreenchidas.length > restanteDiario
  const excedeMaximoLote = linhasPreenchidas.length > MAX_ITENS_LOTE

  const tentarFechar = (proximoAberto: boolean) => {
    if (proximoAberto) {
      onOpenChange(true)
      return
    }
    if (salvando) return
    if (linhasPreenchidas.length > 0 && !confirmandoDescarte) {
      setConfirmandoDescarte(true)
      return
    }
    setConfirmandoDescarte(false)
    onOpenChange(false)
  }

  const salvarTodos = async () => {
    const ativas = linhas.filter(linhaPreenchida)
    if (ativas.length === 0) {
      toast.error("Preencha pelo menos um lançamento antes de salvar.")
      return
    }

    let temErroLocal = false
    const validadas = linhas.map((l) => {
      if (!linhaPreenchida(l)) return { ...l, erro: undefined, camposInvalidos: undefined }

      const invalidos: NonNullable<LinhaDoLote["camposInvalidos"]> = {}
      const mensagens: string[] = []

      if (l.description.trim().length < 3) {
        invalidos.description = true
        mensagens.push("Descrição mínima de 3 letras")
      }
      if (!maiorQueZero(l.amount)) {
        invalidos.amount = true
        mensagens.push("Valor maior que zero")
      }
      if (!l.category_id) {
        invalidos.category_id = true
        mensagens.push("Escolha a categoria")
      }
      if (!l.destino_id) {
        invalidos.destino_id = true
        mensagens.push(l.tipo === "CARD" ? "Escolha o cartão" : "Escolha a conta")
      }

      if (mensagens.length > 0) {
        temErroLocal = true
        return { ...l, erro: `${mensagens.join(" · ")}.`, camposInvalidos: invalidos }
      }
      return { ...l, erro: undefined, camposInvalidos: undefined }
    })

    setLinhas(validadas)
    if (temErroLocal) return

    setSalvando(true)
    setConfirmandoDescarte(false)
    setProgresso(`Registrando ${ativas.length} ${ativas.length === 1 ? "lançamento" : "lançamentos"}...`)
    const dataFormatada = paraApi(dataLote)

    const items = ativas.map((linha) => {
      if (linha.tipo === "CARD") {
        return {
          type: "CREDIT_CARD_EXPENSE",
          description: linha.description.trim(),
          amount: linha.amount,
          date: dataFormatada,
          category: linha.category_id,
          credit_card: linha.destino_id,
          installments: parceladasLiberadas ? Number(linha.installments) || 1 : 1,
        }
      }
      return {
        type: linha.tipo,
        description: linha.description.trim(),
        amount: linha.amount,
        date: dataFormatada,
        category: linha.category_id,
        account: linha.destino_id,
      }
    })

    try {
      await api.post("/transactions/bulk-create/", { items })

      const ultimaConta = [...ativas].reverse().find((l) => l.tipo !== "CARD")
      const ultimoCartao = [...ativas].reverse().find((l) => l.tipo === "CARD")
      if (ultimaConta?.destino_id) salvarUltimaConta(ultimaConta.destino_id)
      if (ultimoCartao?.destino_id) salvarUltimoCartao(ultimoCartao.destino_id)

      void atualizarUso()
      onConcluido?.()
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }

      toast.success(
        ativas.length === 1
          ? "1 lançamento registrado."
          : `${ativas.length} lançamentos registrados.`
      )
      onOpenChange(false)
    } catch (error) {
      const dataErro = (error as { response?: { data?: { item_errors?: Record<string, string> } } } | null)
        ?.response?.data
      const itemErrors = dataErro?.item_errors

      if (itemErrors && typeof itemErrors === "object") {
        const errosPorId = new Map<string, string>()
        Object.entries(itemErrors).forEach(([idxStr, msg]) => {
          const linhaAlvo = ativas[Number(idxStr)]
          if (linhaAlvo && typeof msg === "string") {
            errosPorId.set(linhaAlvo.id, msg)
          }
        })
        if (errosPorId.size > 0) {
          setLinhas((prev) =>
            prev.map((l) => (errosPorId.has(l.id) ? { ...l, erro: errosPorId.get(l.id) } : l))
          )
        }
        toast.error("Revise as linhas marcadas com erro antes de salvar.")
      } else {
        tratarErro(error, {
          mensagemPadrao: "Não foi possível registrar o lote. Confira os lançamentos e tente de novo.",
        })
      }
    } finally {
      setSalvando(false)
      setProgresso(null)
    }
  }

  const ehHoje = paraApi(dataLote) === paraApi(new Date())
  const ehOntem = paraApi(dataLote) === paraApi(subDays(new Date(), 1))

  return (
    <Dialog open={open} onOpenChange={tentarFechar}>
      <DialogContent
        className="max-h-[92vh] overflow-hidden p-0 sm:max-w-[960px]"
        onEscapeKeyDown={(e) => {
          if (linhasPreenchidas.length > 0 && !confirmandoDescarte) {
            e.preventDefault()
            setConfirmandoDescarte(true)
          }
        }}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="flex max-h-[92vh] flex-col">
          {/* Cabeçalho */}
          <DialogHeader className="border-b border-border-subtle bg-surface px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-7">
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold-line"
                >
                  <ListPlus className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <DialogTitle className="text-base">Fechar o dia · Lançamento em lote</DialogTitle>
                  <DialogDescription className="text-xs">
                    Registre várias movimentações em sequência. Clique na pílula de tipo para alternar.
                  </DialogDescription>
                </div>
              </div>

              {/* Cápsula segmentada de data */}
              <div
                role="group"
                aria-label="Data dos lançamentos"
                className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-elevated p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setDataLote(new Date())}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-fast",
                    ehHoje
                      ? "border border-border-strong bg-surface text-foreground shadow-sm"
                      : "border border-transparent text-fg-secondary hover:text-foreground"
                  )}
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={() => setDataLote(subDays(new Date(), 1))}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-fast",
                    ehOntem
                      ? "border border-border-strong bg-surface text-foreground shadow-sm"
                      : "border border-transparent text-fg-secondary hover:text-foreground"
                  )}
                >
                  Ontem
                </button>
                <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-xs transition-colors duration-fast",
                        !ehHoje && !ehOntem
                          ? "border border-border-strong bg-surface text-foreground shadow-sm"
                          : "border border-transparent text-fg-secondary hover:text-foreground"
                      )}
                    >
                      <CalendarIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {format(dataLote, "dd/MM/yyyy", { locale: ptBR })}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <Calendar
                      mode="single"
                      selected={dataLote}
                      onSelect={(d) => {
                        if (d) setDataLote(d)
                        setIsCalendarOpen(false)
                      }}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
          </DialogHeader>

          {/* Barra de padrão do lote + Adição rápida por texto */}
          <div className="flex flex-col gap-3 border-b border-border-subtle bg-surface/50 px-6 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Padrão:</span>
              <div className="inline-flex items-center rounded-lg border border-border bg-elevated p-0.5">
                {(["EXPENSE", ...(cartoesLiberados ? ["CARD"] : []), "INCOME"] as TipoLinha[]).map(
                  (t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => trocarTipoPadrao(t)}
                      className={cn(
                        "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-fast",
                        tipoPadrao === t
                          ? "border border-border-strong bg-surface text-foreground shadow-sm"
                          : "border border-transparent text-fg-secondary hover:text-foreground"
                      )}
                    >
                      {BADGE_TIPO[t].rotulo}
                    </button>
                  )
                )}
              </div>

              <Select value={destinoPadrao} onValueChange={trocarDestinoPadrao}>
                <SelectTrigger className="h-8 w-[165px] bg-surface text-xs">
                  <SelectValue placeholder={tipoPadrao === "CARD" ? "Cartão padrão" : "Conta padrão"} />
                </SelectTrigger>
                <SelectContent>
                  {tipoPadrao === "CARD"
                    ? cartoes.map((card) => (
                        <SelectItem key={card.id} value={card.id}>
                          {card.name}
                        </SelectItem>
                      ))
                    : contasAtivas.map((acc) => (
                        <SelectItem key={acc.id} value={acc.id}>
                          {acc.name}
                        </SelectItem>
                      ))}
                </SelectContent>
              </Select>
            </div>

            {/* Adição rápida por texto para a grade */}
            <div className="flex flex-1 flex-col gap-1 lg:max-w-[430px]">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Sparkles
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gold-line"
                    aria-hidden="true"
                  />
                  <Input
                    ref={rapidaInputRef}
                    value={entradaRapida}
                    onChange={(e) => setEntradaRapida(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        inserirViaEntradaRapida()
                      }
                    }}
                    placeholder="Adicionar rápido: 40 mercado nubank + Enter"
                    aria-label="Adicionar lançamento rápido ao lote"
                    className="h-8 bg-surface pl-8 text-xs"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 text-xs"
                  onClick={inserirViaEntradaRapida}
                  disabled={!entradaRapida.trim()}
                >
                  Inserir
                </Button>
                <ZimiDicaRapida
                  nomeContaExemplo={contasAtivas[0]?.name}
                  nomeCartaoExemplo={cartoes[0]?.name}
                  onSelecionarExemplo={(texto) => {
                    setEntradaRapida(texto)
                    setTimeout(() => rapidaInputRef.current?.focus(), 40)
                  }}
                />
              </div>
              {previewRapido && (previewRapido.amount || previewRapido.description) && (
                <div className="flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-fg-secondary">
                  {previewRapido.amount && (
                    <span className="font-mono font-medium text-foreground">
                      {formatarMoeda(previewRapido.amount)}
                    </span>
                  )}
                  {previewRapido.description && <span>· {previewRapido.description}</span>}
                  {(previewRapido.card_name || previewRapido.account_name) && (
                    <span className="text-gold-line">
                      · {previewRapido.card_name ?? previewRapido.account_name}
                    </span>
                  )}
                  {previewRapido.categoriaNome && (
                    <span className="text-muted-foreground">· {previewRapido.categoriaNome}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Tabela Ledger */}
          <ScrollArea className="flex-1">
            <div className="px-4 py-2 sm:px-6">
              {/* Cabeçalho desktop */}
              <div className="hidden grid-cols-[96px_1.35fr_1.05fr_1.15fr_130px_68px] items-center gap-2 border-b border-border-subtle px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground md:grid">
                <span>Tipo</span>
                <span>Descrição</span>
                <span>Categoria</span>
                <span>Conta / Cartão</span>
                <span className="text-right">Valor</span>
                <span className="sr-only">Ações</span>
              </div>

              <div className="divide-y divide-border-subtle">
                {linhas.map((linha, idx) => {
                  const cats = linha.tipo === "INCOME" ? categoriasReceita : categoriasDespesa
                  const badge = BADGE_TIPO[linha.tipo]
                  const invalido = linha.camposInvalidos ?? {}
                  const podeExcluir = linhas.length > 1 || linhaPreenchida(linha)

                  return (
                    <div
                      key={linha.id}
                      className={cn(
                        "group py-2.5 transition-colors md:rounded-md md:px-2 md:py-1.5 md:hover:bg-surface/60",
                        linha.erro && "bg-outflow/5"
                      )}
                    >
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-[96px_1.35fr_1.05fr_1.15fr_130px_68px] md:items-center">
                        {/* Tipo (pílula clicável) + ações rápidas no mobile */}
                        <div className="flex items-center justify-between md:block">
                          <button
                            type="button"
                            onClick={() => alternarTipoLinha(linha)}
                            title="Clique para alternar entre Saída, Cartão e Entrada"
                            className={cn(
                              "inline-flex h-8 w-full max-w-[92px] cursor-pointer items-center justify-center gap-1 rounded-md border px-2 text-xs font-medium transition-colors duration-fast",
                              badge.classe
                            )}
                          >
                            {linha.tipo === "CARD" ? (
                              <CreditCardIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <span className="font-mono">{badge.prefixo}</span>
                            )}
                            <span>{badge.rotulo}</span>
                          </button>

                          <div className="flex items-center gap-1 md:hidden">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground"
                              onClick={() => duplicarLinha(linha)}
                              aria-label={`Duplicar linha ${idx + 1}`}
                            >
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-outflow"
                              onClick={() => removerLinha(linha.id)}
                              disabled={!podeExcluir}
                              aria-label={`Remover linha ${idx + 1}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>

                        {/* Descrição */}
                        <Input
                          value={linha.description}
                          onChange={(e) => atualizarLinha(linha.id, { description: e.target.value })}
                          onBlur={() => sugerirAoSairDescricao(linha)}
                          placeholder={`Lançamento ${idx + 1}`}
                          aria-label={`Descrição da linha ${idx + 1}`}
                          className={cn(
                            "h-9 text-sm md:border-transparent md:bg-transparent md:hover:border-border-subtle md:hover:bg-surface/80 md:focus:border-gold-line md:focus:bg-surface",
                            invalido.description && "border-outflow/70 bg-outflow/5"
                          )}
                        />

                        {/* Categoria */}
                        <Select
                          value={linha.category_id}
                          onValueChange={(v) => atualizarLinha(linha.id, { category_id: v })}
                        >
                          <SelectTrigger
                            className={cn(
                              "h-9 text-xs md:border-transparent md:bg-transparent md:hover:border-border-subtle md:hover:bg-surface/80 md:focus:border-gold-line md:focus:bg-surface",
                              !linha.category_id && "text-muted-foreground",
                              invalido.category_id && "border-outflow/70 bg-outflow/5"
                            )}
                          >
                            <SelectValue placeholder="Categoria" />
                          </SelectTrigger>
                          <SelectContent>
                            {cats.map((cat) => (
                              <SelectItem
                                key={cat.id}
                                value={cat.id}
                                className={cat.isSubcategory ? "pl-7" : "font-medium"}
                              >
                                <div className="flex items-center gap-1.5">
                                  {cat.isSubcategory && (
                                    <CornerDownRight className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                                  )}
                                  <LucideIcon
                                    name={cat.icon || cat.parentIcon || "Tag"}
                                    className="h-3.5 w-3.5 shrink-0"
                                    style={{ color: cat.color || cat.parentColor }}
                                  />
                                  <span className="truncate">{cat.name}</span>
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        {/* Conta / Cartão (+ parcelas inline apenas quando Cartão) */}
                        <div className="flex items-center gap-1">
                          <Select
                            value={linha.destino_id}
                            onValueChange={(v) => atualizarLinha(linha.id, { destino_id: v })}
                          >
                            <SelectTrigger
                              className={cn(
                                "h-9 min-w-0 flex-1 text-xs md:border-transparent md:bg-transparent md:hover:border-border-subtle md:hover:bg-surface/80 md:focus:border-gold-line md:focus:bg-surface",
                                invalido.destino_id && "border-outflow/70 bg-outflow/5"
                              )}
                            >
                              <SelectValue placeholder={linha.tipo === "CARD" ? "Cartão" : "Conta"} />
                            </SelectTrigger>
                            <SelectContent>
                              {linha.tipo === "CARD"
                                ? cartoes.map((card) => (
                                    <SelectItem key={card.id} value={card.id}>
                                      {card.name}
                                    </SelectItem>
                                  ))
                                : contasAtivas.map((acc) => (
                                    <SelectItem key={acc.id} value={acc.id}>
                                      {acc.name}
                                    </SelectItem>
                                  ))}
                            </SelectContent>
                          </Select>

                          {linha.tipo === "CARD" && parceladasLiberadas && (
                            <Select
                              value={linha.installments}
                              onValueChange={(v) => atualizarLinha(linha.id, { installments: v })}
                            >
                              <SelectTrigger
                                aria-label={`Parcelas da linha ${idx + 1}`}
                                className="h-9 w-[62px] shrink-0 font-mono text-xs md:border-transparent md:bg-transparent md:hover:border-border-subtle md:hover:bg-surface/80"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Array.from({ length: Math.min(24, maxParcelas) }, (_, n) => n + 1).map(
                                  (n) => (
                                    <SelectItem key={n} value={String(n)}>
                                      {n}x
                                    </SelectItem>
                                  )
                                )}
                              </SelectContent>
                            </Select>
                          )}
                        </div>

                        {/* Valor */}
                        <MoneyInput
                          variante="compacto"
                          value={linha.amount}
                          onValueChange={(v) => atualizarLinha(linha.id, { amount: v ?? "" })}
                          aria-label={`Valor da linha ${idx + 1}`}
                          className={cn(
                            "h-9 text-sm tabular-nums md:border-transparent md:bg-transparent md:hover:border-border-subtle md:hover:bg-surface/80 md:focus:border-gold-line md:focus:bg-surface",
                            invalido.amount && "border-outflow/70 bg-outflow/5"
                          )}
                        />

                        {/* Ações no desktop (discretas no hover) */}
                        <div className="hidden items-center justify-end gap-0.5 md:flex">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground opacity-40 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                            onClick={() => duplicarLinha(linha)}
                            title="Duplicar linha"
                            aria-label={`Duplicar linha ${idx + 1}`}
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground opacity-40 transition-opacity hover:text-outflow group-hover:opacity-100 focus-visible:opacity-100"
                            onClick={() => removerLinha(linha.id)}
                            disabled={!podeExcluir}
                            title="Remover linha"
                            aria-label={`Remover linha ${idx + 1}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>

                      {linha.erro && (
                        <p className="mt-1 text-xs text-outflow md:pl-[104px]">{linha.erro}</p>
                      )}
                    </div>
                  )
                })}
              </div>

              <div className="py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setLinhas((prev) => [...prev, criarLinhaVazia(tipoPadrao, destinoPadrao)])
                  }
                  disabled={salvando || linhas.length >= MAX_ITENS_LOTE}
                  className="text-xs text-fg-secondary hover:text-foreground"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Nova linha
                </Button>
              </div>
            </div>
          </ScrollArea>

          {/* Rodapé fixo */}
          <div className="border-t border-border-subtle bg-surface px-6 py-3.5">
            {confirmandoDescarte ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-foreground">
                  Descartar{" "}
                  <span className="font-mono font-semibold">{resumo.qtdTotal}</span>{" "}
                  {resumo.qtdTotal === 1 ? "lançamento não salvo" : "lançamentos não salvos"}?
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmandoDescarte(false)}
                  >
                    Continuar editando
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      setConfirmandoDescarte(false)
                      onOpenChange(false)
                    }}
                  >
                    Descartar
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1 text-left">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
                    <span className="text-fg-secondary">
                      <span className="font-mono font-semibold text-foreground">{resumo.qtdTotal}</span>{" "}
                      {resumo.qtdTotal === 1 ? "pronto" : "prontos"}
                    </span>
                    {resumo.qtdSaidas > 0 && (
                      <span className="font-mono tabular-nums text-outflow">
                        −{formatarMoeda(deCentavos(resumo.totalSaidas))}
                      </span>
                    )}
                    {resumo.qtdEntradas > 0 && (
                      <span className="font-mono tabular-nums text-inflow">
                        +{formatarMoeda(deCentavos(resumo.totalEntradas))}
                      </span>
                    )}
                  </div>
                  {excedeLimiteDiario && (
                    <p className="flex items-center gap-1.5 text-xs text-warn">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Seu plano permite mais {restanteDiario}{" "}
                      {restanteDiario === 1 ? "lançamento" : "lançamentos"} hoje.
                    </p>
                  )}
                  {excedeMaximoLote && (
                    <p className="flex items-center gap-1.5 text-xs text-outflow">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      O limite por envio é de {MAX_ITENS_LOTE} lançamentos.
                    </p>
                  )}
                  {progresso && <p className="text-xs text-muted-foreground">{progresso}</p>}
                </div>

                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => tentarFechar(false)}
                    disabled={salvando}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void salvarTodos()}
                    loading={salvando}
                    disabled={
                      salvando || resumo.qtdTotal === 0 || excedeLimiteDiario || excedeMaximoLote
                    }
                  >
                    {resumo.qtdTotal <= 1
                      ? "Registrar lançamento"
                      : `Registrar ${resumo.qtdTotal} lançamentos`}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
