"use client"

import { useEffect, useMemo, useState } from "react"
import { CheckCircle2, Scale, Wallet } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { MoneyInput } from "@/components/ui/money-input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { AccountTypeLabels, type Account } from "@/types/accounts"

interface ModalConferirSaldosProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  contas: Account[]
  onConcluido?: () => void
}

export function ModalConferirSaldos({
  open,
  onOpenChange,
  contas,
  onConcluido,
}: ModalConferirSaldosProps) {
  const contasAtivas = useMemo(() => contas.filter((c) => c.is_active !== false), [contas])
  const [valores, setValores] = useState<Record<string, string>>({})
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open) return
    const inicial: Record<string, string> = {}
    for (const conta of contasAtivas) {
      inicial[conta.id] = conta.balance
    }
    setValores(inicial)
    setSalvando(false)
  }, [open, contasAtivas])

  const alteracoes = useMemo(() => {
    const lista: Array<{ account_id: string; new_balance: string; diferenca: number }> = []
    for (const conta of contasAtivas) {
      const digitado = valores[conta.id] ?? conta.balance
      const novoCentavos = paraCentavos(digitado)
      const atualCentavos = paraCentavos(conta.balance)
      if (!Number.isFinite(novoCentavos)) continue
      const diferenca = novoCentavos - atualCentavos
      if (diferenca !== 0) {
        lista.push({
          account_id: conta.id,
          new_balance: deCentavos(novoCentavos),
          diferenca,
        })
      }
    }
    return lista
  }, [contasAtivas, valores])

  const salvar = async () => {
    if (alteracoes.length === 0) {
      onOpenChange(false)
      return
    }

    setSalvando(true)
    try {
      await api.post("/accounts/bulk-adjust-balance/", {
        adjustments: alteracoes.map(({ account_id, new_balance }) => ({
          account_id,
          new_balance,
        })),
      })

      toast.success(
        alteracoes.length === 1
          ? "1 saldo conferido e ajustado."
          : `${alteracoes.length} saldos conferidos e ajustados.`
      )
      onConcluido?.()
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }
      onOpenChange(false)
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível ajustar os saldos. Tente de novo.",
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-hidden p-0 sm:max-w-[740px]"
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="flex max-h-[90vh] flex-col">
          <DialogHeader className="border-b border-border-subtle bg-surface px-6 py-4">
            <div className="flex items-center gap-3 pr-6">
              <div
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold-line"
              >
                <Scale className="h-4 w-4" />
              </div>
              <div className="text-left">
                <DialogTitle className="text-base">Conferir saldos</DialogTitle>
                <DialogDescription className="text-xs">
                  Informe quanto cada conta tem hoje no banco. A diferença vira um ajuste automático sem contar como receita ou despesa.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <ScrollArea className="flex-1">
            {contasAtivas.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
                <Wallet className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm font-medium">Nenhuma conta ativa</p>
                <p className="text-xs text-fg-secondary">Crie uma conta para conferir o saldo por aqui.</p>
              </div>
            ) : (
              <div className="px-4 py-2 sm:px-6">
                <div className="hidden grid-cols-[1.4fr_130px_165px_120px] items-center gap-3 border-b border-border-subtle px-2 py-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground md:grid">
                  <span>Conta</span>
                  <span className="text-right">No Azimute</span>
                  <span className="text-right">Saldo real hoje</span>
                  <span className="text-right">Diferença</span>
                </div>

                <div className="divide-y divide-border-subtle">
                  {contasAtivas.map((conta) => {
                    const digitado = valores[conta.id] ?? conta.balance
                    const novoCentavos = paraCentavos(digitado)
                    const atualCentavos = paraCentavos(conta.balance)
                    const diferenca = Number.isFinite(novoCentavos) ? novoCentavos - atualCentavos : 0

                    return (
                      <div
                        key={conta.id}
                        className="grid grid-cols-1 gap-2.5 py-3 md:grid-cols-[1.4fr_130px_165px_120px] md:items-center md:gap-3 md:px-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            aria-hidden="true"
                            className={cn("h-2.5 w-2.5 shrink-0 rounded-full", !conta.color && "bg-muted-foreground")}
                            style={conta.color ? { backgroundColor: conta.color } : undefined}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">{conta.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {AccountTypeLabels[conta.type] ?? conta.type}
                              {conta.institution ? ` · ${conta.institution}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between md:justify-end">
                          <span className="text-xs text-muted-foreground md:hidden">No Azimute</span>
                          <span className="font-mono text-sm tabular-nums text-fg-secondary">
                            {formatarMoeda(conta.balance)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 md:block">
                          <span className="text-xs text-muted-foreground md:hidden">Saldo real</span>
                          <MoneyInput
                            variante="compacto"
                            value={digitado}
                            onValueChange={(v) =>
                              setValores((prev) => ({ ...prev, [conta.id]: v ?? "" }))
                            }
                            permitirNegativo
                            aria-label={`Saldo real de ${conta.name}`}
                            className="h-9 max-w-[170px] text-sm tabular-nums md:max-w-none"
                          />
                        </div>

                        <div className="flex items-center justify-between md:justify-end">
                          <span className="text-xs text-muted-foreground md:hidden">Diferença</span>
                          {diferenca === 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <CheckCircle2 className="h-3.5 w-3.5 text-inflow" aria-hidden="true" />
                              Bateu
                            </span>
                          ) : (
                            <span
                              className={cn(
                                "rounded-md border px-2 py-0.5 font-mono text-xs font-medium tabular-nums",
                                diferenca > 0
                                  ? "border-inflow/25 bg-inflow/10 text-inflow"
                                  : "border-outflow/25 bg-outflow/10 text-outflow"
                              )}
                            >
                              {diferenca > 0 ? "+" : "−"}
                              {formatarMoeda(deCentavos(Math.abs(diferenca)))}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </ScrollArea>

          <div className="flex flex-col gap-3 border-t border-border-subtle bg-surface px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-fg-secondary sm:text-sm">
              {alteracoes.length === 0 ? (
                "Nenhuma diferença informada."
              ) : (
                <>
                  <span className="font-mono font-semibold text-foreground">{alteracoes.length}</span>{" "}
                  {alteracoes.length === 1 ? "conta com diferença" : "contas com diferença"}
                </>
              )}
            </p>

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
                onClick={() => void salvar()}
                loading={salvando}
                disabled={salvando || alteracoes.length === 0}
              >
                {alteracoes.length <= 1 ? "Ajustar saldo" : `Ajustar ${alteracoes.length} saldos`}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
