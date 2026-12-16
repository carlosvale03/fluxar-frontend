"use client"

import Link from "next/link"
import { ArrowUpRight, Check, CreditCard, Edit, Pause, Play, Repeat, Trash2 } from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { MarcadorTag } from "@/components/tags/marcador-tag"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Valor } from "@/components/ui/valor"
import { lerData } from "@/lib/datas"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import type { Account } from "@/types/accounts"
import type { RecurringItem } from "@/types/recurring"

interface RecorrenteCardProps {
  recurring: RecurringItem
  accounts: Account[]
  participacaoPercentual?: number
  efetivando?: boolean
  alternando?: boolean
  onEdit: (recurring: RecurringItem) => void
  onDelete: (recurring: RecurringItem) => void
  onToggle: (recurring: RecurringItem) => void
  onEfetivarPendente?: (transactionId: string, recurring: RecurringItem) => void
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
  recurring,
  accounts,
  participacaoPercentual,
  efetivando = false,
  alternando = false,
  onEdit,
  onDelete,
  onToggle,
  onEfetivarPendente,
}: RecorrenteCardProps) {
  const ehEntrada = recurring.type === "INCOME"
  const pausada = !recurring.is_active
  const accountId = recurring.account || recurring.account_detail?.id
  const account = accountId ? accounts.find((a) => a.id === accountId) : undefined

  const ehCartao = !accountId && Boolean(recurring.credit_card)
  const nomeConta =
    account?.name ||
    recurring.account_detail?.name ||
    (ehCartao ? "Cartão" : "Sem conta")

  const corConta = account?.color || recurring.account_detail?.color || undefined
  const instituicao =
    account || recurring.account_detail || ehCartao
      ? resolverInstituicao(account?.institution ?? recurring.account_detail?.institution, nomeConta)
      : null

  const corCategoria = recurring.category_detail?.color
  const corMarca =
    corCategoria ||
    instituicao?.cor ||
    corConta ||
    (ehEntrada ? "var(--az-inflow)" : "var(--az-outflow)")

  const percentualBarra =
    !pausada && typeof participacaoPercentual === "number" && participacaoPercentual > 0
      ? Math.min(100, Math.max(4, Math.round(participacaoPercentual)))
      : 0

  const proximoTexto = pausada
    ? "Pausada"
    : recurring.next_due_date
      ? lerData(recurring.next_due_date).toLocaleDateString("pt-BR")
      : "Encerrada"

  const pendente = recurring.next_pending_transaction

  return (
    <Card
      className={cn(
        "group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border-border bg-card transition-all duration-fast hover:border-border-strong",
        pausada && "opacity-80"
      )}
    >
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
            >
              <CreditCard className="h-5 w-5" />
            </span>
          ) : (
            <LogoInstituicao
              instituicao={instituicao}
              corFallback={corConta || corCategoria}
              tipoConta={account?.type ?? recurring.account_detail?.type}
              tamanho="md"
            />
          )}

          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="display-s truncate text-foreground" title={recurring.description}>
              {recurring.description}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-[11px]">
                <Repeat className="h-3 w-3" aria-hidden="true" />
                {rotuloFrequencia(recurring.frequency)}
              </Badge>
              <Badge variant={pausada ? "warning" : "outline"} className="text-[11px]">
                {pausada ? "Pausada" : "Ativa"}
              </Badge>
              {recurring.category_detail && (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-border-subtle bg-surface/80 px-2 py-0.5 text-[11px] text-fg-secondary">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: corCategoria || "var(--az-text-muted)" }}
                  />
                  <span className="truncate">{recurring.category_detail.name}</span>
                </span>
              )}
              {recurring.tags_detail?.map((tag) => (
                <MarcadorTag key={tag.id} nome={tag.name} cor={tag.color} tamanho="xs" />
              ))}
            </div>
          </div>
        </div>

        {/* Notch com ações rápidas */}
        <div className="flex shrink-0 items-center gap-0.5 self-start rounded-bl-2xl border-b border-l border-border/80 bg-surface/95 px-2 py-1 text-fg-secondary">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={alternando}
            className="h-7 w-7 cursor-pointer text-fg-muted hover:bg-elevated hover:text-foreground"
            title={pausada ? "Retomar recorrência" : "Pausar recorrência"}
            aria-label={pausada ? `Retomar ${recurring.description}` : `Pausar ${recurring.description}`}
            onClick={(e) => {
              e.stopPropagation()
              onToggle(recurring)
            }}
          >
            {pausada ? (
              <Play className="h-3.5 w-3.5 text-inflow" aria-hidden="true" />
            ) : (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 cursor-pointer text-fg-muted hover:bg-elevated hover:text-foreground"
            title="Editar recorrência"
            aria-label={`Editar ${recurring.description}`}
            onClick={(e) => {
              e.stopPropagation()
              onEdit(recurring)
            }}
          >
            <Edit className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 cursor-pointer text-fg-muted hover:bg-elevated hover:text-outflow"
            title="Excluir recorrência"
            aria-label={`Excluir ${recurring.description}`}
            onClick={(e) => {
              e.stopPropagation()
              onDelete(recurring)
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Corpo */}
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-4 pt-2">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="label mb-1 text-muted-foreground">Valor</p>
            <Valor
              valor={recurring.amount}
              direcao={ehEntrada ? "entrada" : "saida"}
              tamanho="l"
            />
          </div>
          <div className="text-right">
            <p className="label mb-1 text-muted-foreground">Próximo lançamento</p>
            <span
              className={cn(
                "font-mono text-sm font-medium tabular-nums",
                pausada ? "text-muted-foreground" : "text-foreground"
              )}
            >
              {proximoTexto}
            </span>
          </div>
        </div>

        {pendente && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-gold/30 bg-elevated/60 px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground">
                Pendente gerado para {lerData(pendente.date).toLocaleDateString("pt-BR")}
              </p>
              <p className="text-[11px] text-fg-secondary">
                Aguardando confirmação no caixa
              </p>
            </div>
            {onEfetivarPendente && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={efetivando}
                aria-label={`Efetivar ${recurring.description}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onEfetivarPendente(pendente.id, recurring)
                }}
                className="h-7 shrink-0 cursor-pointer gap-1 border-gold/40 bg-card px-2.5 text-xs hover:bg-gold/10"
              >
                <Check className="h-3.5 w-3.5 text-inflow" aria-hidden="true" />
                Efetivar
              </Button>
            )}
          </div>
        )}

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
              das {ehEntrada ? "entradas" : "saídas"} fixas do grupo
            </p>
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="h-1 w-14 rounded-full opacity-75"
            style={{ backgroundColor: corMarca }}
          />
        )}

        {/* Rodapé */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: corMarca }}
            />
            <span className="truncate text-xs font-medium text-fg-secondary">{nomeConta}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              ·{" "}
              {recurring.generated_count > 0
                ? `${recurring.generated_count} ${recurring.generated_count === 1 ? "lançamento" : "lançamentos"}`
                : "Aguardando 1º vencimento"}
            </span>
          </div>

          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
          >
            <Link
              href={`/transacoes?search=${encodeURIComponent(recurring.description)}`}
              title="Ver no Diário de Bordo"
              aria-label={`Ver lançamentos de ${recurring.description}`}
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
