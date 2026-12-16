"use client"

import { Check } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Valor } from "@/components/ui/valor"
import { lerData } from "@/lib/datas"

export interface LancamentoParaEfetivar {
  id: string
  description: string
  amount: string
  date: string
  type: "INCOME" | "EXPENSE"
  accountName?: string | null
}

interface ConfirmarEfetivacaoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  lancamento: LancamentoParaEfetivar | null
  carregando?: boolean
  onConfirmar: () => void | Promise<void>
}

export function ConfirmarEfetivacaoDialog({
  open,
  onOpenChange,
  lancamento,
  carregando = false,
  onConfirmar,
}: ConfirmarEfetivacaoDialogProps) {
  const ehEntrada = lancamento?.type === "INCOME"
  const dataFormatada = lancamento?.date
    ? lerData(lancamento.date).toLocaleDateString("pt-BR")
    : null

  return (
    <Dialog
      open={open}
      onOpenChange={(aberto) => {
        if (!aberto && !carregando) onOpenChange(false)
      }}
    >
      <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
        <DialogHeader>
          <DialogTitle>
            {lancamento?.description
              ? `Efetivar "${lancamento.description}"?`
              : "Efetivar lançamento?"}
          </DialogTitle>
          <DialogDescription>
            Confirme para registrar este lançamento como concluído no caixa.
          </DialogDescription>
        </DialogHeader>

        {lancamento && (
          <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Valor
                valor={lancamento.amount}
                direcao={ehEntrada ? "entrada" : "saida"}
                tamanho="m"
              />
              <div className="text-right text-xs text-muted-foreground">
                {dataFormatada && <span className="font-mono tabular-nums">{dataFormatada}</span>}
                {lancamento.accountName ? (
                  <span className="block truncate">{lancamento.accountName}</span>
                ) : null}
              </div>
            </div>
            <p className="text-xs leading-relaxed text-fg-secondary">
              {ehEntrada
                ? "O valor será somado ao saldo da conta e passará a compor suas entradas e relatórios do mês."
                : "O valor será descontado do saldo da conta e passará a contar nas suas despesas e Rotas do mês."}
            </p>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={carregando}
            className="cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => void onConfirmar()}
            loading={carregando}
            className="cursor-pointer"
          >
            <Check aria-hidden="true" />
            Confirmar efetivação
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
