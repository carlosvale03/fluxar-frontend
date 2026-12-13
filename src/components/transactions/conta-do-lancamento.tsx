"use client"

import { CreditCard } from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { Account } from "@/types/accounts"
import { Transaction } from "@/types/transactions"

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
  maxWidthClassName = "max-w-[140px]",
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

  const instituicao = resolverInstituicao(account?.institution, nome)

  const ehTransferencia =
    transaction.type === "TRANSFER" ||
    transaction.type === "TRANSFER_OUT" ||
    transaction.type === "TRANSFER_IN"

  const parceira =
    ehTransferencia &&
    typeof transaction.related_transaction === "object" &&
    transaction.related_transaction !== null
      ? transaction.related_transaction
      : null
  const nomeParceira = parceira
    ? "account_name" in parceira
      ? parceira.account_name
      : "account_detail" in parceira
        ? parceira.account_detail?.name
        : undefined
    : undefined

  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="inline-flex min-w-0 items-center gap-1.5">
        {ehCartao && !instituicao ? (
          <span
            aria-hidden="true"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border border-border bg-elevated text-fg-secondary"
            style={
              cor
                ? {
                    color: cor,
                    backgroundColor: `color-mix(in srgb, ${cor} 12%, var(--az-surface-elevated, transparent))`,
                  }
                : undefined
            }
          >
            <CreditCard className="h-3 w-3" />
          </span>
        ) : (
          <LogoInstituicao
            instituicao={instituicao}
            corFallback={cor}
            tipoConta={account?.type}
            tamanho="xs"
          />
        )}
        <span className={cn("truncate", maxWidthClassName)} title={nome}>
          {nome}
        </span>
      </span>

      {nomeParceira && (
        <span
          className={cn("truncate pl-6 text-[11px] text-muted-foreground", maxWidthClassName)}
          title={nomeParceira}
        >
          {transaction.type === "TRANSFER_OUT" ? `→ ${nomeParceira}` : `← ${nomeParceira}`}
        </span>
      )}
    </div>
  )
}
