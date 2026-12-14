"use client"

import Link from "next/link"
import { ArrowUpRight, Check, CreditCard, Edit, Repeat, Trash2 } from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Valor } from "@/components/ui/valor"
import { lerData } from "@/lib/datas"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import type { Account } from "@/types/accounts"
import type { Transaction } from "@/types/transactions"

interface RecorrenteCardProps {
  transaction: Transaction
  accounts: Account[]
  participacaoPercentual?: number
  efetivando?: boolean
  onEdit: (transaction: Transaction) => void
  onDelete: (transaction: Transaction) => void
  onEfetivar?: (transaction: Transaction) => void
}

const ROTULOS_FREQUENCIA: Record<string, string> = {
  DAILY: "Diária",
  WEEKLY: "Semanal",
  MONTHLY: "Mensal",
  YEARLY: "Anual",
}

export function rotuloFrequencia(freq?: string): string {
  return (freq && ROTULOS_FREQUENCIA[freq]) || freq || "Recorrente"
}

export function RecorrenteCard({
  transaction,
  accounts,
  participacaoPercentual,
  efetivando = false,
  onEdit,
  onDelete,
  onEfetivar,
}: RecorrenteCardProps) {
  const ehEntrada = transaction.type === "INCOME"
  const ehPendente = transaction.status === "PENDING"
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

  const nomeConta =
    account?.name ||
    transaction.account_detail?.name ||
    transaction.credit_card_detail?.name ||
    (ehCartao ? "Cartão" : "Sem conta")

  const corConta =
    account?.color ||
    transaction.account_detail?.color ||
    transaction.credit_card_detail?.color ||
    undefined

  const instituicao =
    account || transaction.account_detail || ehCartao
      ? resolverInstituicao(account?.institution ?? transaction.account_detail?.institution, nomeConta)
      : null

  const corCategoria = transaction.category_detail?.color
  const corMarca =
    corCategoria ||
    instituicao?.cor ||
    corConta ||
    (ehEntrada ? "var(--az-inflow)" : "var(--az-outflow)")

  const percentualBarra =
    typeof participacaoPercentual === "number" && participacaoPercentual > 0
      ? Math.min(100, Math.max(4, Math.round(participacaoPercentual)))
      : 0

  const dataFormatada = lerData(transaction.date).toLocaleDateString("pt-BR")

  return (
    <Card className="group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border-border bg-card transition-all duration-fast hover:border-border-strong">
      {/* Topo estilo pasta com recorte (notch) no canto direito */}
      <div
        className="relative flex items-start justify-between gap-2 pb-3 pl-5 pt-4"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${corMarca} 16%, transparent) 0%, color-mix(in srgb, ${corMarca} 5%, transparent) 55%, transparent 100%)`,
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 pr-2">
          {ehCartao && !instituicao ? (
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-elevated text-fg-secondary"
              style={
                corConta
                  ? {
                      color: corConta,
                      backgroundColor: `color-mix(in srgb, ${corConta} 12%, var(--az-surface-elevated, transparent))`,
                    }
                  : undefined
              }
            >
              <CreditCard className="h-5 w-5" />
            </span>
          ) : (
            <LogoInstituicao
              instituicao={instituicao}
              corFallback={corConta || corCategoria}
              tipoConta={account?.type ?? transaction.account_detail?.type}
              tamanho="md"
            />
          )}

          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="display-s truncate text-foreground" title={transaction.description}>
              {transaction.description}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-[11px]">
                <Repeat className="h-3 w-3" aria-hidden="true" />
                {rotuloFrequencia(transaction.frequency)}
              </Badge>
              {ehPendente && (
                <Badge variant="warning" className="text-[11px]">
                  Pendente
                </Badge>
              )}
              {transaction.category_detail && (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-border-subtle bg-surface/80 px-2 py-0.5 text-[11px] text-fg-secondary">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: corCategoria || "var(--az-text-muted)" }}
                  />
                  <span className="truncate">{transaction.category_detail.name}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Recorte superior direito (notch) com ações rápidas */}
        <div className="flex shrink-0 items-center gap-0.5 self-start rounded-bl-2xl border-b border-l border-border/80 bg-surface/95 px-2 py-1 text-fg-secondary shadow-[inset_0_-1px_0_rgba(0,0,0,0.02)]">
          {ehPendente && onEfetivar && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={efetivando}
              className="h-7 w-7 text-inflow hover:text-foreground"
              title="Efetivar lançamento"
              aria-label={`Efetivar ${transaction.description}`}
              onClick={(e) => {
                e.stopPropagation()
                onEfetivar(transaction)
              }}
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-foreground"
            title="Editar recorrência"
            aria-label={`Editar ${transaction.description}`}
            onClick={(e) => {
              e.stopPropagation()
              onEdit(transaction)
            }}
          >
            <Edit className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-outflow"
            title="Excluir recorrência"
            aria-label={`Excluir ${transaction.description}`}
            onClick={(e) => {
              e.stopPropagation()
              onDelete(transaction)
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Corpo: valor, próxima execução e barra proporcional */}
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-4 pt-2">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="label mb-1 text-muted-foreground">Valor</p>
            <Valor
              valor={transaction.amount}
              direcao={ehEntrada ? "entrada" : "saida"}
              tamanho="l"
            />
          </div>
          <div className="text-right">
            <p className="label mb-1 text-muted-foreground">Próxima data</p>
            <span className="font-mono text-sm font-medium text-foreground tabular-nums">
              {dataFormatada}
            </span>
          </div>
        </div>

        {percentualBarra > 0 ? (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
              <div
                className="h-full rounded-full transition-all duration-fast"
                style={{
                  width: `${percentualBarra}%`,
                  background: `linear-gradient(90deg, ${corMarca}, color-mix(in srgb, ${corMarca} 72%, white))`,
                }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              <span className="font-mono font-medium text-fg-secondary">
                {Math.round(participacaoPercentual ?? 0)}%
              </span>{" "}
              das {ehEntrada ? "entradas" : "saídas"} do grupo
            </p>
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="h-1 w-14 rounded-full opacity-75"
            style={{ backgroundColor: corMarca }}
          />
        )}

        {/* Rodapé limpo com conta vinculada e atalho para o Diário */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: corMarca }}
            />
            <span className={cn("truncate text-xs font-medium text-fg-secondary")}>
              {nomeConta}
            </span>
          </div>

          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
          >
            <Link
              href={`/transacoes?search=${encodeURIComponent(transaction.description)}`}
              title="Ver no Diário de Bordo"
              aria-label={`Ver lançamentos de ${transaction.description}`}
            >
              Diário
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </Card>
  )
}
