"use client"

import { useEffect, useMemo, useState } from "react"
import { ListChecks, Search, Sparkles } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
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
import { ScrollArea } from "@/components/ui/scroll-area"
import { nomeDoMes } from "@/lib/datas"
import { deCentavos, formatarMoeda, maiorQueZero, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import {
  bulkUpsertBudgets,
  getBudgetSuggestions,
  type BudgetSuggestionItem,
} from "@/services/budgets"

interface ModalPlanejarRotasProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  month: number
  year: number
  onSalvo: () => void
}

export function ModalPlanejarRotas({
  open,
  onOpenChange,
  month,
  year,
  onSalvo,
}: ModalPlanejarRotasProps) {
  const [itens, setItens] = useState<BudgetSuggestionItem[]>([])
  const [limites, setLimites] = useState<Record<string, string>>({})
  const [busca, setBusca] = useState("")
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open) return
    setBusca("")
    setCarregando(true)
    getBudgetSuggestions(month, year)
      .then((res) => {
        setItens(res.items || [])
        const mapa: Record<string, string> = {}
        for (const item of res.items || []) {
          mapa[item.category_id] = item.current_limit ?? ""
        }
        setLimites(mapa)
      })
      .catch((error) => {
        tratarErro(error, {
          mensagemPadrao: "Não foi possível carregar as categorias para planejar.",
        })
      })
      .finally(() => setCarregando(false))
  }, [open, month, year])

  const preencherVaziasComMedia = () => {
    setLimites((prev) => {
      const proximo = { ...prev }
      let alteradas = 0
      for (const item of itens) {
        if (!maiorQueZero(proximo[item.category_id]) && maiorQueZero(item.avg_3m)) {
          proximo[item.category_id] = item.avg_3m
          alteradas += 1
        }
      }
      if (alteradas > 0) {
        toast.success(
          alteradas === 1
            ? "1 rota preenchida com a média."
            : `${alteradas} rotas preenchidas com a média.`
        )
      }
      return proximo
    })
  }

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    if (!termo) return itens
    return itens.filter(
      (i) =>
        i.category_name.toLowerCase().includes(termo) ||
        (i.parent_name && i.parent_name.toLowerCase().includes(termo))
    )
  }, [itens, busca])

  const itensComLimite = useMemo(
    () =>
      itens
        .filter((i) => maiorQueZero(limites[i.category_id]))
        .map((i) => ({
          category_id: i.category_id,
          amount_limit: limites[i.category_id],
        })),
    [itens, limites]
  )

  const totalPlanejadoCentavos = useMemo(
    () => itensComLimite.reduce((acc, i) => acc + paraCentavos(i.amount_limit), 0),
    [itensComLimite]
  )

  const salvar = async () => {
    if (itensComLimite.length === 0) {
      toast.error("Informe pelo menos um limite maior que zero.")
      return
    }
    setSalvando(true)
    try {
      const res = await bulkUpsertBudgets({
        month,
        year,
        items: itensComLimite,
      })
      const total = res.created_count + res.updated_count
      toast.success(total === 1 ? "1 rota salva." : `${total} rotas salvas.`)
      onSalvo()
      onOpenChange(false)
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível salvar as rotas." })
    } finally {
      setSalvando(false)
    }
  }

  const mesNome = nomeDoMes(month)
  const tituloMes = `${mesNome.charAt(0).toUpperCase()}${mesNome.slice(1)} de ${year}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[92vh] overflow-hidden p-0 sm:max-w-[780px]"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="flex max-h-[92vh] flex-col">
          <DialogHeader className="border-b border-border-subtle bg-surface px-6 py-4">
            <div className="flex items-center gap-3 pr-6">
              <div
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold-line"
              >
                <ListChecks className="h-4 w-4" />
              </div>
              <div className="text-left">
                <DialogTitle className="text-base">Planejar rotas em lote · {tituloMes}</DialogTitle>
                <DialogDescription className="text-xs">
                  Defina vários limites de uma vez usando a média real dos últimos 3 meses como referência.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface/50 px-6 py-3">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Filtrar categoria"
                className="h-8 bg-surface pl-8 text-xs"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={preencherVaziasComMedia}
              disabled={carregando || itens.every((i) => maiorQueZero(limites[i.category_id]) || !maiorQueZero(i.avg_3m))}
            >
              <Sparkles className="h-3.5 w-3.5 text-gold-line" aria-hidden="true" />
              Preencher vazias com a média
            </Button>
          </div>

          <ScrollArea className="flex-1">
            {carregando ? (
              <p className="py-12 text-center text-sm text-muted-foreground">Calculando médias dos últimos 3 meses...</p>
            ) : (
              <div className="px-4 py-2 sm:px-6">
                <div className="hidden grid-cols-[1.4fr_150px_170px] items-center gap-3 border-b border-border-subtle px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:grid">
                  <span>Categoria</span>
                  <span className="text-right">Média 3 meses</span>
                  <span className="text-right">Limite do mês</span>
                </div>

                <div className="divide-y divide-border-subtle">
                  {filtrados.map((item) => {
                    const temMedia = maiorQueZero(item.avg_3m)
                    return (
                      <div
                        key={item.category_id}
                        className="grid grid-cols-1 gap-2 py-2.5 sm:grid-cols-[1.4fr_150px_170px] sm:items-center sm:gap-3 sm:px-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-elevated"
                            style={{ color: item.color }}
                          >
                            <LucideIcon name={item.icon || "Tag"} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            {item.parent_name && (
                              <p className="truncate text-[11px] text-muted-foreground">{item.parent_name}</p>
                            )}
                            <p className="truncate text-sm font-medium text-foreground">{item.category_name}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end sm:gap-1.5">
                          <span className="text-xs text-muted-foreground sm:hidden">Média 3m</span>
                          {temMedia ? (
                            <button
                              type="button"
                              onClick={() =>
                                setLimites((prev) => ({ ...prev, [item.category_id]: item.avg_3m }))
                              }
                              title="Aplicar média como limite"
                              className="cursor-pointer rounded-md border border-border-subtle bg-elevated/60 px-2 py-1 font-mono text-xs text-fg-secondary transition-colors hover:border-gold/40 hover:text-foreground"
                            >
                              {formatarMoeda(item.avg_3m)}
                            </button>
                          ) : (
                            <span className="font-mono text-xs text-muted-foreground">—</span>
                          )}
                        </div>

                        <MoneyInput
                          variante="compacto"
                          value={limites[item.category_id] ?? ""}
                          onValueChange={(v) =>
                            setLimites((prev) => ({ ...prev, [item.category_id]: v ?? "" }))
                          }
                          aria-label={`Limite para ${item.category_name}`}
                          className="h-9 text-sm tabular-nums"
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </ScrollArea>

          <div className="flex flex-col gap-3 border-t border-border-subtle bg-surface px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-fg-secondary sm:text-sm">
              <span className="font-mono font-semibold text-foreground">{itensComLimite.length}</span>{" "}
              {itensComLimite.length === 1 ? "rota definida" : "rotas definidas"} · Total:{" "}
              <span className="font-mono font-semibold text-foreground">
                {formatarMoeda(deCentavos(totalPlanejadoCentavos))}
              </span>
            </p>

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={salvando}>
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => void salvar()}
                loading={salvando}
                disabled={salvando || itensComLimite.length === 0}
              >
                Salvar rotas
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
