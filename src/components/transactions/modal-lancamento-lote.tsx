"use client"

import { useEffect, useMemo, useState } from "react"
import { format, subDays } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CornerDownRight,
  ListPlus,
  Plus,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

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
import { mensagemDeErro } from "@/services/apiClient"
import {
  lerUltimaConta,
  lerUltimoCartao,
  salvarUltimaConta,
  salvarUltimoCartao,
  sugerirCategoriaPeloHistorico,
} from "@/lib/lancamento-rapido"
import { cn } from "@/lib/utils"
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
  const cartoesLiberados = podeUsar("cartoes") !== false
  const parceladasLiberadas = podeUsar("compras_parceladas") === true
  const maxParcelas = limite("limite_parcelas")?.limit ?? 99
  const usoDiario = limite("limite_transacoes_dia")
  const restanteDiario =
    usoDiario && usoDiario.limit !== null ? Math.max(0, usoDiario.limit - (usoDiario.used ?? 0)) : null

  const contasAtivas = useMemo(() => contas.filter((c) => c.is_active !== false), [contas])
  const categoriasDespesa = useMemo(() => achatarPorTipo(categorias, "EXPENSE"), [categorias])
  const categoriasReceita = useMemo(() => achatarPorTipo(categorias, "INCOME"), [categorias])

  const contaPadraoId = useMemo(() => {
    const ultima = lerUltimaConta()
    return contasAtivas.find((c) => c.id === ultima)?.id ?? contasAtivas[0]?.id ?? ""
  }, [contasAtivas])

  const cartaoPadraoId = useMemo(() => {
    const ultimo = lerUltimoCartao()
    return cartoes.find((c) => c.id === ultimo)?.id ?? cartoes[0]?.id ?? ""
  }, [cartoes])

  const novaLinha = (herdarTipo: TipoLinha = "EXPENSE", herdarDestino?: string): LinhaDoLote => {
    const destino =
      herdarDestino ||
      (herdarTipo === "CARD" ? cartaoPadraoId : contaPadraoId)
    return {
      id: criarIdLinha(),
      tipo: herdarTipo,
      description: "",
      amount: "",
      category_id: "",
      destino_id: destino,
      installments: "1",
    }
  }

  const [dataLote, setDataLote] = useState<Date>(dataInicial ?? new Date())
  const [isCalendarOpen, setIsCalendarOpen] = useState(false)
  const [linhas, setLinhas] = useState<LinhaDoLote[]>([])
  const [salvando, setSalvando] = useState(false)
  const [progresso, setProgresso] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setDataLote(dataInicial ?? new Date())
    setSalvando(false)
    setProgresso(null)
    setLinhas([
      novaLinha("EXPENSE", contaPadraoId),
      novaLinha("EXPENSE", contaPadraoId),
      novaLinha("EXPENSE", contaPadraoId),
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dataInicial])

  // Atualiza destino padrão nas linhas vazias quando contas carregarem após abrir
  useEffect(() => {
    if (!open || !contaPadraoId) return
    setLinhas((prev) =>
      prev.map((l) =>
        !l.destino_id && l.tipo !== "CARD" ? { ...l, destino_id: contaPadraoId } : l
      )
    )
  }, [open, contaPadraoId])

  const atualizarLinha = (id: string, parcial: Partial<LinhaDoLote>) => {
    setLinhas((prev) =>
      prev.map((l) => (l.id === id ? { ...l, ...parcial, erro: undefined } : l))
    )
  }

  const alterarTipoLinha = (linha: LinhaDoLote, novoTipo: TipoLinha) => {
    const tipoCatAntigo = linha.tipo === "INCOME" ? "INCOME" : "EXPENSE"
    const tipoCatNovo = novoTipo === "INCOME" ? "INCOME" : "EXPENSE"
    const destinoNovo = novoTipo === "CARD" ? cartaoPadraoId : contaPadraoId
    atualizarLinha(linha.id, {
      tipo: novoTipo,
      destino_id: destinoNovo,
      category_id: tipoCatAntigo === tipoCatNovo ? linha.category_id : "",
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

  const adicionarLinha = (herdarDe?: LinhaDoLote) => {
    const base = herdarDe ?? linhas[linhas.length - 1]
    setLinhas((prev) => [...prev, novaLinha(base?.tipo ?? "EXPENSE", base?.destino_id)])
  }

  const removerLinha = (id: string) => {
    setLinhas((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.id !== id)))
  }

  const linhaPreenchida = (l: LinhaDoLote) =>
    l.description.trim().length > 0 || maiorQueZero(l.amount)

  const linhasPreenchidas = useMemo(
    () => linhas.filter(linhaPreenchida),
    [linhas]
  )

  const somaCentavos = useMemo(
    () =>
      linhasPreenchidas.reduce(
        (acc, l) => acc + (maiorQueZero(l.amount) ? paraCentavos(l.amount) : 0),
        0
      ),
    [linhasPreenchidas]
  )

  const excedeLimiteDiario =
    restanteDiario !== null && linhasPreenchidas.length > restanteDiario

  const salvarTodos = async () => {
    const ativas = linhas.filter(linhaPreenchida)
    if (ativas.length === 0) {
      toast.error("Preencha pelo menos um lançamento antes de salvar.")
      return
    }

    // Validação local
    let temErroLocal = false
    const validadas = linhas.map((l) => {
      if (!linhaPreenchida(l)) return { ...l, erro: undefined }
      if (l.description.trim().length < 3) {
        temErroLocal = true
        return { ...l, erro: "Descrição com pelo menos 3 letras." }
      }
      if (!maiorQueZero(l.amount)) {
        temErroLocal = true
        return { ...l, erro: "Informe um valor maior que zero." }
      }
      if (!l.category_id) {
        temErroLocal = true
        return { ...l, erro: "Selecione uma categoria." }
      }
      if (!l.destino_id) {
        temErroLocal = true
        return { ...l, erro: l.tipo === "CARD" ? "Selecione o cartão." : "Selecione a conta." }
      }
      if (l.tipo === "CARD") {
        const parc = Number(l.installments)
        if (!Number.isFinite(parc) || parc < 1 || parc > maxParcelas) {
          temErroLocal = true
          return { ...l, erro: `Parcelas entre 1 e ${maxParcelas}.` }
        }
      }
      return { ...l, erro: undefined }
    })

    setLinhas(validadas)
    if (temErroLocal) return

    setSalvando(true)
    const dataFormatada = paraApi(dataLote)
    const idsSalvos = new Set<string>()
    const errosPorId = new Map<string, string>()

    try {
      for (let i = 0; i < ativas.length; i++) {
        const linha = ativas[i]
        setProgresso(`Salvando ${i + 1} de ${ativas.length}...`)

        try {
          if (linha.tipo === "CARD") {
            const parc = parceladasLiberadas ? Number(linha.installments) || 1 : 1
            await api.post("/transactions/credit-card-expense/", {
              description: linha.description.trim(),
              amount: linha.amount,
              date: dataFormatada,
              type: "CREDIT_CARD_EXPENSE",
              credit_card: linha.destino_id,
              category: linha.category_id,
              installments: parc,
              tags: [],
            })
            salvarUltimoCartao(linha.destino_id)
          } else {
            await api.post("/transactions/", {
              description: linha.description.trim(),
              amount: linha.amount,
              date: dataFormatada,
              category: linha.category_id,
              account: linha.destino_id,
              type: linha.tipo,
              is_recurring: false,
              tags: [],
            })
            salvarUltimaConta(linha.destino_id)
          }
          idsSalvos.add(linha.id)
        } catch (err) {
          errosPorId.set(
            linha.id,
            mensagemDeErro(err, "Não foi possível salvar esta linha.")
          )
        }
      }

      if (idsSalvos.size > 0) {
        void atualizarUso()
        onConcluido?.()
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
        }
      }

      if (errosPorId.size === 0) {
        toast.success(
          idsSalvos.size === 1
            ? "1 lançamento registrado."
            : `${idsSalvos.size} lançamentos registrados.`
        )
        onOpenChange(false)
      } else {
        setLinhas((prev) =>
          prev
            .filter((l) => !idsSalvos.has(l.id))
            .map((l) => (errosPorId.has(l.id) ? { ...l, erro: errosPorId.get(l.id) } : l))
        )
        toast.warning(
          `${idsSalvos.size} salvos e ${errosPorId.size} com erro. Revise as linhas restantes.`
        )
      }
    } finally {
      setSalvando(false)
      setProgresso(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-hidden p-0 sm:max-w-[980px]">
        <div className="flex max-h-[92vh] flex-col">
          <DialogHeader className="border-b border-border-subtle px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-elevated text-gold-line"
                >
                  <ListPlus className="h-5 w-5" />
                </div>
                <div className="text-left">
                  <DialogTitle>Lançar em lote · Fechar o dia</DialogTitle>
                  <DialogDescription>
                    Registre várias movimentações de uma vez. Enter na última coluna cria a próxima linha.
                  </DialogDescription>
                </div>
              </div>

              {/* Data padrão do lote */}
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={paraApi(dataLote) === paraApi(new Date()) ? "secondary" : "outline"}
                  onClick={() => setDataLote(new Date())}
                >
                  Hoje
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={
                    paraApi(dataLote) === paraApi(subDays(new Date(), 1)) ? "secondary" : "outline"
                  }
                  onClick={() => setDataLote(subDays(new Date(), 1))}
                >
                  Ontem
                </Button>
                <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button type="button" size="sm" variant="outline" className="gap-1.5 font-normal">
                      <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      {format(dataLote, "dd/MM/yyyy", { locale: ptBR })}
                    </Button>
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

          <ScrollArea className="flex-1 px-6 py-4">
            <div className="space-y-3">
              {/* Cabeçalho das colunas no desktop */}
              <div className="hidden grid-cols-[110px_1.3fr_125px_1.1fr_1.1fr_72px_36px] gap-2 px-1 text-xs font-medium text-muted-foreground md:grid">
                <span>Tipo</span>
                <span>Descrição</span>
                <span>Valor</span>
                <span>Categoria</span>
                <span>Conta / Cartão</span>
                <span>Parc.</span>
                <span className="sr-only">Remover</span>
              </div>

              {linhas.map((linha, idx) => {
                const cats = linha.tipo === "INCOME" ? categoriasReceita : categoriasDespesa
                const ehUltima = idx === linhas.length - 1
                return (
                  <div
                    key={linha.id}
                    className={cn(
                      "rounded-lg border p-2.5 md:border-0 md:p-0",
                      linha.erro ? "border-outflow/60 bg-outflow/5 md:bg-transparent" : "border-border-subtle"
                    )}
                  >
                    <div className="grid grid-cols-1 gap-2 md:grid-cols-[110px_1.3fr_125px_1.1fr_1.1fr_72px_36px] md:items-center">
                      <Select
                        value={linha.tipo}
                        onValueChange={(v) => alterarTipoLinha(linha, v as TipoLinha)}
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="EXPENSE">Saída</SelectItem>
                          {cartoesLiberados && <SelectItem value="CARD">Cartão</SelectItem>}
                          <SelectItem value="INCOME">Entrada</SelectItem>
                        </SelectContent>
                      </Select>

                      <Input
                        value={linha.description}
                        onChange={(e) => atualizarLinha(linha.id, { description: e.target.value })}
                        onBlur={() => sugerirAoSairDescricao(linha)}
                        placeholder={`Lançamento ${idx + 1}`}
                        aria-label={`Descrição da linha ${idx + 1}`}
                        className="h-9 text-sm"
                      />

                      <MoneyInput
                        value={linha.amount}
                        onValueChange={(v) => atualizarLinha(linha.id, { amount: v ?? "" })}
                        aria-label={`Valor da linha ${idx + 1}`}
                        className="h-9 text-sm"
                      />

                      <Select
                        value={linha.category_id}
                        onValueChange={(v) => atualizarLinha(linha.id, { category_id: v })}
                      >
                        <SelectTrigger className="h-9 text-xs">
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

                      <Select
                        value={linha.destino_id}
                        onValueChange={(v) => atualizarLinha(linha.id, { destino_id: v })}
                      >
                        <SelectTrigger
                          className="h-9 text-xs"
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && ehUltima && linha.tipo !== "CARD") {
                              e.preventDefault()
                              adicionarLinha(linha)
                            }
                          }}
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

                      {linha.tipo === "CARD" ? (
                        <Input
                          type="number"
                          min={1}
                          max={parceladasLiberadas ? maxParcelas : 1}
                          disabled={!parceladasLiberadas}
                          value={parceladasLiberadas ? linha.installments : "1"}
                          onChange={(e) => atualizarLinha(linha.id, { installments: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && ehUltima) {
                              e.preventDefault()
                              adicionarLinha(linha)
                            }
                          }}
                          aria-label={`Parcelas da linha ${idx + 1}`}
                          className="h-9 text-center font-mono text-xs"
                        />
                      ) : (
                        <div className="hidden h-9 items-center justify-center text-xs text-muted-foreground md:flex">
                          —
                        </div>
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 text-muted-foreground hover:text-outflow"
                        onClick={() => removerLinha(linha.id)}
                        disabled={linhas.length <= 1}
                        aria-label={`Remover linha ${idx + 1}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>

                    {linha.erro && (
                      <p className="mt-1 text-xs text-outflow md:pl-[118px]">{linha.erro}</p>
                    )}
                  </div>
                )
              })}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => adicionarLinha()}
                disabled={salvando}
                className="mt-2"
              >
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Adicionar linha
              </Button>
            </div>
          </ScrollArea>

          <DialogFooter className="flex-col gap-3 border-t border-border-subtle px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 text-left">
              <p className="text-sm text-fg-secondary">
                <span className="font-mono font-semibold text-foreground">{linhasPreenchidas.length}</span>{" "}
                {linhasPreenchidas.length === 1 ? "lançamento" : "lançamentos"} · Total:{" "}
                <span className="font-mono font-semibold text-foreground">
                  {formatarMoeda(deCentavos(somaCentavos))}
                </span>
              </p>
              {excedeLimiteDiario && (
                <p className="flex items-center gap-1.5 text-xs text-warn">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Seu plano permite mais {restanteDiario}{" "}
                  {restanteDiario === 1 ? "lançamento" : "lançamentos"} hoje. Reduza o lote ou veja os planos.
                </p>
              )}
              {progresso && <p className="text-xs text-muted-foreground">{progresso}</p>}
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={salvando}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => void salvarTodos()}
                loading={salvando}
                disabled={salvando || linhasPreenchidas.length === 0 || excedeLimiteDiario}
              >
                Salvar todos
              </Button>
            </div>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
