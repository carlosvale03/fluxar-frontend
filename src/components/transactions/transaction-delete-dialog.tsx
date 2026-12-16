import { useEffect, useId, useState } from "react"
import { Trash2, AlertTriangle } from "lucide-react"
import { toast } from "sonner"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, mensagemDeErro } from "@/services/apiClient"
import { Transaction } from "@/types/transactions"
import { usePlan } from "@/hooks/use-plan"
import { AvisoCompacto } from "@/components/planos/recurso-bloqueado"

type EscopoExclusao = "SINGLE" | "CURRENT_AND_FUTURE" | "ALL"

const PALAVRA_CONFIRMACAO_MASSA = "EXCLUIR"

interface TransactionDeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  transaction: Transaction | null
}

export function TransactionDeleteDialog({
  open,
  onOpenChange,
  onSuccess,
  transaction,
}: TransactionDeleteDialogProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [deleteScope, setDeleteScope] = useState<EscopoExclusao>("SINGLE")
  const [textoConfirmacao, setTextoConfirmacao] = useState("")
  const inputConfirmacaoId = useId()

  useEffect(() => {
    if (open) {
      setDeleteScope("SINGLE")
      setTextoConfirmacao("")
    }
  }, [open, transaction?.id])

  // PERM-19: excluir a série inteira depende de `transacoes_recorrentes`; a
  // ocorrência sozinha continua podendo ser excluída
  const { podeUsar } = usePlan()
  const serieLiberada = podeUsar("transacoes_recorrentes") === true
  const isRecurring = !!transaction?.recurring_source && serieLiberada
  // FATURA-20: excluir uma parcela exclui a compra inteira no cartão
  const isCardInstallment =
    (transaction?.type === "CREDIT_CARD" || transaction?.type === "CREDIT_CARD_EXPENSE") &&
    (!!transaction?.is_installment || (transaction?.installment_total || 0) > 1)

  const exigeConfirmacaoForte = (isRecurring && deleteScope !== "SINGLE") || isCardInstallment
  const confirmacaoDigitadaValida =
    !exigeConfirmacaoForte ||
    textoConfirmacao.trim().toUpperCase() === PALAVRA_CONFIRMACAO_MASSA

  const handleDelete = async () => {
    if (!transaction || !confirmacaoDigitadaValida) return

    setIsLoading(true)
    try {
      if (isRecurring && deleteScope === "ALL") {
        await api.delete("/transactions/bulk-delete/", {
          params: {
            recurring_source: transaction.recurring_source,
            scope: "ALL",
          },
        })
        toast.success("Lançamentos da série excluídos. A regra continua em Recorrentes.")
      } else if (isRecurring && deleteScope === "CURRENT_AND_FUTURE") {
        await api.delete("/transactions/bulk-delete/", {
          params: {
            recurring_source: transaction.recurring_source,
            scope: "CURRENT_AND_FUTURE",
            transaction_id: transaction.id,
          },
        })
        toast.success("Lançamento atual e futuros excluídos. A regra continua em Recorrentes.")
      } else {
        await api.delete(`/transactions/${transaction.id}/`)
        toast.success("Lançamento excluído.")
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
      }
      onSuccess()
      onOpenChange(false)
    } catch (error) {
      // FATURA-19: a recusa da compra em fatura paga vem no detail
      toast.error(mensagemDeErro(error, "Não foi possível excluir o lançamento. Tente de novo."))
    } finally {
      setIsLoading(false)
    }
  }

  const descricaoModal = (() => {
    if (isRecurring && deleteScope === "ALL") {
      return "Todos os lançamentos passados, atual e futuros desta recorrência sairão do Diário de Bordo, recalculando os saldos. A regra recorrente não é excluída aqui e segue gerenciada na tela de Recorrentes."
    }
    if (isRecurring && deleteScope === "CURRENT_AND_FUTURE") {
      return "Este lançamento e todos os futuros sairão do Diário de Bordo, mantendo os lançamentos anteriores e a regra recorrente intactos."
    }
    return "O lançamento sai do Diário de Bordo e dos saldos. Isso não pode ser desfeito."
  })()

  const rotuloBotao = (() => {
    if (isRecurring && deleteScope === "ALL") return "Excluir lançamentos da série"
    if (isRecurring && deleteScope === "CURRENT_AND_FUTURE") return "Excluir este e futuros"
    return "Excluir lançamento"
  })()

  return (
    <Dialog open={open} onOpenChange={(valor) => !isLoading && onOpenChange(valor)}>
      <DialogContent size="sm" layout="formulario" className="bg-card text-card-foreground">
        <DialogHeader>
          <DialogTitle>
            {transaction?.description ? `Excluir "${transaction.description}"?` : "Excluir lançamento?"}
          </DialogTitle>
          <DialogDescription>{descricaoModal}</DialogDescription>
        </DialogHeader>

        {isCardInstallment && (
          <div
            role="note"
            className="flex items-start gap-2 rounded-lg border border-warn/40 bg-surface px-3 py-2 text-sm"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
            <span>Todas as parcelas desta compra serão excluídas.</span>
          </div>
        )}

        {!!transaction?.recurring_source && !serieLiberada && <AvisoCompacto />}

        {isRecurring && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">O que excluir</legend>
            <label
              htmlFor="r-single"
              className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border px-3 py-2 text-sm transition-colors duration-fast hover:bg-elevated has-[:checked]:border-border-strong has-[:checked]:bg-elevated"
            >
              <input
                type="radio"
                id="r-single"
                name="deleteScope"
                value="SINGLE"
                checked={deleteScope === "SINGLE"}
                onChange={() => {
                  setDeleteScope("SINGLE")
                  setTextoConfirmacao("")
                }}
                className="h-4 w-4 accent-gold"
              />
              <span>Só este lançamento</span>
            </label>
            <label
              htmlFor="r-future"
              className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border px-3 py-2 text-sm transition-colors duration-fast hover:bg-elevated has-[:checked]:border-border-strong has-[:checked]:bg-elevated"
            >
              <input
                type="radio"
                id="r-future"
                name="deleteScope"
                value="CURRENT_AND_FUTURE"
                checked={deleteScope === "CURRENT_AND_FUTURE"}
                onChange={() => {
                  setDeleteScope("CURRENT_AND_FUTURE")
                  setTextoConfirmacao("")
                }}
                className="mt-0.5 h-4 w-4 accent-gold"
              />
              <span className="flex flex-col">
                <span>Este lançamento e os futuros</span>
                <span className="text-xs text-muted-foreground">
                  Mantém os lançamentos anteriores e a regra em Recorrentes.
                </span>
              </span>
            </label>
            <label
              htmlFor="r-all"
              className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border px-3 py-2 text-sm transition-colors duration-fast hover:bg-elevated has-[:checked]:border-border-strong has-[:checked]:bg-elevated"
            >
              <input
                type="radio"
                id="r-all"
                name="deleteScope"
                value="ALL"
                checked={deleteScope === "ALL"}
                onChange={() => {
                  setDeleteScope("ALL")
                  setTextoConfirmacao("")
                }}
                className="mt-0.5 h-4 w-4 accent-gold"
              />
              <span className="flex flex-col">
                <span>Toda a série recorrente</span>
                <span className="text-xs text-muted-foreground">
                  Remove apenas os lançamentos (passados, atual e futuros), sem apagar a regra.
                </span>
              </span>
            </label>
          </fieldset>
        )}

        {exigeConfirmacaoForte && (
          <div className="space-y-2 rounded-xl border border-outflow/30 bg-surface p-3.5">
            <Label htmlFor={inputConfirmacaoId} className="text-xs font-medium text-fg-secondary">
              Para confirmar esta exclusão em massa, digite{" "}
              <strong className="font-mono font-bold text-foreground">
                {PALAVRA_CONFIRMACAO_MASSA}
              </strong>{" "}
              abaixo:
            </Label>
            <Input
              id={inputConfirmacaoId}
              value={textoConfirmacao}
              onChange={(e) => setTextoConfirmacao(e.target.value)}
              placeholder={`Digite ${PALAVRA_CONFIRMACAO_MASSA}`}
              disabled={isLoading}
              autoComplete="off"
            />
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
            className="cursor-pointer"
          >
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            loading={isLoading}
            disabled={isLoading || !confirmacaoDigitadaValida}
            className="cursor-pointer"
          >
            <Trash2 aria-hidden="true" />
            {rotuloBotao}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
