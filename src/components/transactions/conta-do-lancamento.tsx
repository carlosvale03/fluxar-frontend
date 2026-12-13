"use client"

import { ArrowLeft, ArrowLeftRight, ArrowRight, CreditCard } from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { Account } from "@/types/accounts"
import { Transaction } from "@/types/transactions"

export function contraparteTransferencia(
  transaction: Transaction,
  nomeOrigem?: string
): { rotulo: string; nome: string; direcao: "out" | "in" | "both" } | null {
  const ehTransferencia =
    transaction.type === "TRANSFER" ||
    transaction.type === "TRANSFER_OUT" ||
    transaction.type === "TRANSFER_IN"
  if (!ehTransferencia) return null

  const parceira =
    typeof transaction.related_transaction === "object" &&
    transaction.related_transaction !== null
      ? transaction.related_transaction
      : null
  if (!parceira) return null

  const bruto =
    "account_name" in parceira
      ? parceira.account_name
      : "account_detail" in parceira
        ? parceira.account_detail?.name
        : undefined
  const nome = bruto?.trim()
  if (!nome || nome === nomeOrigem) return null

  if (transaction.type === "TRANSFER_OUT") {
    return { rotulo: "Para", nome, direcao: "out" }
  }
  if (transaction.type === "TRANSFER_IN") {
    return { rotulo: "De", nome, direcao: "in" }
  }
  return { rotulo: "Com", nome, direcao: "both" }
}

interface ContaDoLancamentoProps {
  transaction: Transaction
  accounts: Account[]
  className?: string
  maxWidthClassName?: string
}

export function ContaDoLancamento({
  transaction,
  accounts,
  className,
  maxWidthClassName = "max-w-[160px]",
}: ContaDoLancamentoProps) {
  const accountId = transaction.account || transaction.account_detail?.id
  const account = accountId ? accounts.find((a) => a.id === accountId) : undefined

  const ehCartao =
    !accountId &&
    Boolean(
      transaction.credit_card ||
        transaction.credit_card_detail ||
        transaction.type === "CREDIT_CARD" ||
        transaction.type === "CREDIT_CARD_EXPENSE"
    )

  const nome =
    account?.name ||
    transaction.account_detail?.name ||
    transaction.credit_card_detail?.name ||
    (ehCartao ? "Cartão" : "Conta")

  const cor =
    (account?.color ||
      transaction.account_detail?.color ||
      transaction.credit_card_detail?.color) ??
    undefined

  const instituicao =
    account || transaction.account_detail || ehCartao
      ? resolverInstituicao(account?.institution ?? transaction.account_detail?.institution, nome)
      : null

  const contraparte = contraparteTransferencia(transaction, nome)

  const IconeContraparte =
    contraparte?.direcao === "out"
      ? ArrowRight
      : contraparte?.direcao === "in"
        ? ArrowLeft
        : ArrowLeftRight

  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      {ehCartao && !instituicao ? (
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border bg-elevated text-fg-secondary"
          style={
            cor
              ? {
                  color: cor,
                  backgroundColor: `color-mix(in srgb, ${cor} 12%, var(--az-surface-elevated, transparent))`,
                }
              : undefined
          }
        >
          <CreditCard className="h-3.5 w-3.5" />
        </span>
      ) : (
        <LogoInstituicao
          instituicao={instituicao}
          corFallback={cor}
          tipoConta={account?.type ?? transaction.account_detail?.type}
          tamanho="xs"
        />
      )}

      <div className="flex min-w-0 flex-col leading-tight">
        <span className={cn("truncate", maxWidthClassName)} title={nome}>
          {nome}
        </span>

        {contraparte && (
          <span
            className={cn(
              "mt-0.5 inline-flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground",
              maxWidthClassName
            )}
            title={`${contraparte.rotulo} ${contraparte.nome}`}
          >
            <IconeContraparte className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {contraparte.rotulo} {contraparte.nome}
            </span>
          </span>
        )}
      </div>
    </div>
  )
}
