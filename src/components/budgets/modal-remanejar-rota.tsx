"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowRightLeft } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { MoneyInput } from "@/components/ui/money-input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { deCentavos, formatarMoeda, maiorQueZero, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { reallocateBudget } from "@/services/budgets"
import type { Budget } from "@/types/budgets"

interface ModalRemanejarRotaProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  rotaEstourada: Budget | null
  todasAsRotas: Budget[]
  onConcluido: () => void
}

export function ModalRemanejarRota({
  open,
  onOpenChange,
  rotaEstourada,
  todasAsRotas,
  onConcluido,
}: ModalRemanejarRotaProps) {
  const rotasComFolga = useMemo(() => {
    if (!rotaEstourada) return []
    return todasAsRotas
      .filter((b) => b.id !== rotaEstourada.id)
      .map((b) => ({
        budget: b,
        folga: Math.max(0, paraCentavos(b.amount_limit) - paraCentavos(b.total_spent)),
      }))
      .filter((item) => item.folga > 0)
      .sort((a, b) => b.folga - a.folga)
  }, [rotaEstourada, todasAsRotas])

  const excessoCentavos = useMemo(() => {
    if (!rotaEstourada) return 0
    return Math.max(0, paraCentavos(rotaEstourada.total_spent) - paraCentavos(rotaEstourada.amount_limit))
  }, [rotaEstourada])

  const [sourceId, setSourceId] = useState("")
  const [valor, setValor] = useState("")
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open || !rotaEstourada) return
    const melhor = rotasComFolga[0]
    setSourceId(melhor?.budget.id ?? "")
    const sugerido = melhor ? Math.min(excessoCentavos, melhor.folga) : excessoCentavos
    setValor(sugerido > 0 ? deCentavos(sugerido) : "")
    setSalvando(false)
  }, [open, rotaEstourada, rotasComFolga, excessoCentavos])

  const origemSelecionada = rotasComFolga.find((r) => r.budget.id === sourceId)
  const valorCentavos = paraCentavos(valor)
  const excedeFolga = origemSelecionada ? valorCentavos > origemSelecionada.folga : false

  const confirmar = async () => {
    if (!rotaEstourada || !sourceId || !maiorQueZero(valor)) return
    setSalvando(true)
    try {
      await reallocateBudget({
        source_budget_id: sourceId,
        target_budget_id: rotaEstourada.id,
        amount: valor,
      })
      toast.success("Desvio coberto entre as rotas.")
      onConcluido()
      onOpenChange(false)
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível remanejar o limite." })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[460px]"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold-line">
              <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="text-left">
              <DialogTitle>Cobrir desvio · {rotaEstourada?.category_detail.name}</DialogTitle>
              <DialogDescription className="text-xs">
                Excesso atual de{" "}
                <span className="font-mono font-semibold text-outflow">
                  {formatarMoeda(deCentavos(excessoCentavos))}
                </span>
                . Transfira folga de outra rota sem mudar o teto total do mês.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {rotasComFolga.length === 0 ? (
          <p className="rounded-lg border border-border-subtle bg-surface p-4 text-sm text-fg-secondary">
            Nenhuma outra rota deste mês tem saldo livre para cobrir o desvio agora.
          </p>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Retirar folga de</Label>
              <Select
                value={sourceId}
                onValueChange={(id) => {
                  setSourceId(id)
                  const escolhida = rotasComFolga.find((r) => r.budget.id === id)
                  if (escolhida) {
                    setValor(deCentavos(Math.min(excessoCentavos, escolhida.folga)))
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Escolha a rota" />
                </SelectTrigger>
                <SelectContent>
                  {rotasComFolga.map(({ budget, folga }) => (
                    <SelectItem key={budget.id} value={budget.id}>
                      {budget.category_detail.name} (livre: {formatarMoeda(deCentavos(folga))})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="valor-remanejamento">Valor a transferir</Label>
              <MoneyInput
                id="valor-remanejamento"
                variante="destaque"
                value={valor}
                onValueChange={(v) => setValor(v ?? "")}
              />
              {excedeFolga && origemSelecionada && (
                <p className="text-xs text-outflow">
                  Máximo livre nesta rota: {formatarMoeda(deCentavos(origemSelecionada.folga))}.
                </p>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={salvando}>
            Cancelar
          </Button>
          {rotasComFolga.length > 0 && (
            <Button
              type="button"
              onClick={() => void confirmar()}
              loading={salvando}
              disabled={salvando || !sourceId || !maiorQueZero(valor)}
            >
              Cobrir desvio
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
