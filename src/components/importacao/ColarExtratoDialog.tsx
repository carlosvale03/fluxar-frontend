"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, ClipboardPaste, CornerDownRight, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { achatarCategoriasPorTipo } from "@/components/transactions/seletor-categoria-inline"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LucideIcon } from "@/components/ui/icon-picker"
import { MoneyInput } from "@/components/ui/money-input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { usePlan } from "@/hooks/use-plan"
import { parsearLinhasColadas, type LinhaColada } from "@/lib/colar-extrato"
import { lerData } from "@/lib/datas"
import { deCentavos, formatarMoeda, maiorQueZero, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { lerUltimaConta, lerUltimoCartao } from "@/lib/lancamento-rapido"
import { api } from "@/services/apiClient"
import type { Account } from "@/types/accounts"
import type { CreditCard } from "@/types/cards"
import type { Category } from "@/types/categories"
import type { Transaction } from "@/types/transactions"

interface ColarExtratoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConcluido?: () => void
}

export function ColarExtratoDialog({
  open,
  onOpenChange,
  onConcluido,
}: ColarExtratoDialogProps) {
  const { podeUsar, atualizarUso } = usePlan()
  const cartoesLiberados = podeUsar("cartoes") !== false

  const [etapa, setEtapa] = useState<"colar" | "revisar">("colar")
  const [texto, setTexto] = useState("")
  const [modoDestino, setModoDestino] = useState<"ACCOUNT" | "CARD">("ACCOUNT")
  const [destinoId, setDestinoId] = useState("")
  const [contas, setContas] = useState<Account[]>([])
  const [cartoes, setCartoes] = useState<CreditCard[]>([])
  const [categorias, setCategorias] = useState<Category[]>([])
  const [historico, setHistorico] = useState<Transaction[]>([])
  const [linhas, setLinhas] = useState<LinhaColada[]>([])
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open) return
    setEtapa("colar")
    setTexto("")
    setLinhas([])
    setSalvando(false)

    Promise.allSettled([
      api.get<Account[]>("/accounts/"),
      api.get<CreditCard[]>("/credit-cards/"),
      api.get<Category[]>("/categories/"),
      api.get<{ results?: Transaction[] }>("/transactions/", { params: { page_size: 50 } }),
    ]).then(([accRes, cardRes, catRes, histRes]) => {
      const contasAtivas =
        accRes.status === "fulfilled"
          ? (accRes.value.data || []).filter((a) => a.is_active !== false)
          : []
      const cartoesLista = cardRes.status === "fulfilled" ? cardRes.value.data || [] : []
      setContas(contasAtivas)
      setCartoes(cartoesLista)
      if (catRes.status === "fulfilled") setCategorias(catRes.value.data || [])
      if (histRes.status === "fulfilled") setHistorico(histRes.value.data?.results ?? [])

      const ultimaConta = lerUltimaConta()
      setDestinoId(contasAtivas.find((a) => a.id === ultimaConta)?.id ?? contasAtivas[0]?.id ?? "")
      setModoDestino("ACCOUNT")
    })
  }, [open])

  const categoriasDespesa = useMemo(() => achatarCategoriasPorTipo(categorias, "EXPENSE"), [categorias])
  const categoriasReceita = useMemo(() => achatarCategoriasPorTipo(categorias, "INCOME"), [categorias])

  const trocarModoDestino = (novo: "ACCOUNT" | "CARD") => {
    setModoDestino(novo)
    if (novo === "CARD") {
      const ultimo = lerUltimoCartao()
      setDestinoId(cartoes.find((c) => c.id === ultimo)?.id ?? cartoes[0]?.id ?? "")
    } else {
      const ultima = lerUltimaConta()
      setDestinoId(contas.find((a) => a.id === ultima)?.id ?? contas[0]?.id ?? "")
    }
  }

  const interpretar = () => {
    const interpretadas = parsearLinhasColadas(texto, {
      historico,
      modoPadrao: modoDestino === "CARD" ? "CARD" : "EXPENSE",
    })
    if (interpretadas.length === 0) {
      toast.error("Nenhuma linha com valor foi reconhecida. Confira o formato e tente de novo.")
      return
    }
    if (interpretadas.length > 100) {
      toast.warning("Mostrando as primeiras 100 linhas (limite por envio).")
      setLinhas(interpretadas.slice(0, 100))
    } else {
      setLinhas(interpretadas)
    }
    setEtapa("revisar")
  }

  const atualizarLinha = (id: string, parcial: Partial<LinhaColada>) => {
    setLinhas((prev) => prev.map((l) => (l.id === id ? { ...l, ...parcial } : l)))
  }

  const removerLinha = (id: string) => {
    setLinhas((prev) => prev.filter((l) => l.id !== id))
  }

  const totalCentavos = useMemo(
    () => linhas.reduce((acc, l) => acc + (maiorQueZero(l.amount) ? paraCentavos(l.amount) : 0), 0),
    [linhas]
  )

  const salvarTudo = async () => {
    if (!destinoId) {
      toast.error(modoDestino === "CARD" ? "Selecione o cartão." : "Selecione a conta.")
      return
    }
    if (linhas.length === 0) return

    const faltaCategoria = linhas.some((l) => !l.category_id)
    if (faltaCategoria) {
      toast.error("Escolha a categoria de todas as linhas antes de importar.")
      return
    }

    setSalvando(true)
    try {
      const items = linhas.map((l) => {
        if (modoDestino === "CARD") {
          return {
            type: "CREDIT_CARD_EXPENSE",
            description: l.description.trim(),
            amount: l.amount,
            date: l.date,
            category: l.category_id,
            credit_card: destinoId,
            installments: 1,
          }
        }
        return {
          type: l.type,
          description: l.description.trim(),
          amount: l.amount,
          date: l.date,
          category: l.category_id,
          account: destinoId,
        }
      })

      await api.post("/transactions/bulk-create/", { source: "PASTE", items })
      void atualizarUso()
      onConcluido?.()
      window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      toast.success(
        items.length === 1
          ? "1 lançamento importado do texto."
          : `${items.length} lançamentos importados do texto.`
      )
      onOpenChange(false)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível importar as linhas. Confira os dados e tente de novo.",
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        layout="formulario"
        className="bg-card p-0 text-card-foreground"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="flex flex-col">
          <DialogHeader className="border-b border-border bg-gradient-to-b from-elevated/70 to-card pb-5 pl-6 pr-14 pt-6 sm:rounded-t-2xl">
            <div className="flex items-center gap-3 pr-6">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold-line">
                <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="text-left">
                <DialogTitle className="text-base">Colar extrato ou fatura</DialogTitle>
                <DialogDescription className="text-xs">
                  {etapa === "colar"
                    ? "Copie as linhas do app do banco ou da fatura e cole abaixo."
                    : `Revise os ${linhas.length} lançamentos reconhecidos antes de salvar.`}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {etapa === "colar" ? (
            <div className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Destino dos lançamentos</Label>
                  <div className="inline-flex w-full rounded-lg border border-border bg-elevated p-0.5">
                    <button
                      type="button"
                      onClick={() => trocarModoDestino("ACCOUNT")}
                      className={`flex-1 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        modoDestino === "ACCOUNT"
                          ? "border border-border-strong bg-surface text-foreground shadow-sm"
                          : "text-fg-secondary hover:text-foreground"
                      }`}
                    >
                      Conta bancária
                    </button>
                    {cartoesLiberados && cartoes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => trocarModoDestino("CARD")}
                        className={`flex-1 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          modoDestino === "CARD"
                            ? "border border-border-strong bg-surface text-foreground shadow-sm"
                            : "text-fg-secondary hover:text-foreground"
                        }`}
                      >
                        Fatura de cartão
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>{modoDestino === "CARD" ? "Cartão" : "Conta"}</Label>
                  <Select value={destinoId} onValueChange={setDestinoId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {modoDestino === "CARD"
                        ? cartoes.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))
                        : contas.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.name}
                            </SelectItem>
                          ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="texto-extrato">Linhas do extrato ou fatura (uma por linha)</Label>
                <Textarea
                  id="texto-extrato"
                  rows={8}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder={"12/12 Mercado Central 145,90\n12/12 Uber Trip -28,50\n10/12 Salário +4500,00"}
                  className="font-mono text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
                <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={interpretar}
                  disabled={!texto.trim() || !destinoId}
                >
                  Interpretar linhas
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="px-6 py-3">
                <div className="divide-y divide-border-subtle">
                  {linhas.map((linha) => {
                    const cats = linha.type === "INCOME" ? categoriasReceita : categoriasDespesa
                    return (
                      <div
                        key={linha.id}
                        className="grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[105px_1.3fr_1.1fr_120px_36px] sm:items-center"
                      >
                        <span className="font-mono text-xs text-muted-foreground">
                          {lerData(linha.date).toLocaleDateString("pt-BR")}
                        </span>

                        <Input
                          value={linha.description}
                          onChange={(e) => atualizarLinha(linha.id, { description: e.target.value })}
                          className="h-8 text-xs"
                        />

                        <Select
                          value={linha.category_id}
                          onValueChange={(v) => atualizarLinha(linha.id, { category_id: v })}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Escolha a categoria" />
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

                        <MoneyInput
                          variante="compacto"
                          value={linha.amount}
                          onValueChange={(v) => atualizarLinha(linha.id, { amount: v ?? "" })}
                          className="h-8 text-xs"
                        />

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-outflow"
                          onClick={() => removerLinha(linha.id)}
                          aria-label={`Remover ${linha.description}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle bg-surface px-6 py-3.5">
                <div className="flex items-center gap-3">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setEtapa("colar")}>
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Voltar
                  </Button>
                  <span className="text-xs text-fg-secondary">
                    <span className="font-mono font-semibold text-foreground">{linhas.length}</span> linhas ·{" "}
                    <span className="font-mono font-semibold text-foreground">
                      {formatarMoeda(deCentavos(totalCentavos))}
                    </span>
                  </span>
                </div>

                <Button
                  type="button"
                  onClick={() => void salvarTudo()}
                  loading={salvando}
                  disabled={salvando || linhas.length === 0}
                >
                  Importar {linhas.length} {linhas.length === 1 ? "lançamento" : "lançamentos"}
                </Button>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
