"use client"

import { format } from "date-fns"
import { Calendar, CheckCircle, Copy, Edit, Layers, Repeat, Trash, Upload } from "lucide-react"

import { ContaDoLancamento } from "@/components/transactions/conta-do-lancamento"
import { MarcaDoVinculo } from "@/components/transactions/marca-do-vinculo"
import { SeletorCategoriaInline } from "@/components/transactions/seletor-categoria-inline"
import { SeloDeSugerida } from "@/components/transactions/selo-de-sugerida"
import { AcoesDoVinculo, type TipoDoGastoRelacionado } from "@/components/transactions/vincular-transacao"
import { MarcadorTag } from "@/components/tags/marcador-tag"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { lerData } from "@/lib/datas"
import { cn } from "@/lib/utils"
import { ehPrincipal } from "@/services/vinculos"
import type { Account } from "@/types/accounts"
import type { Category } from "@/types/categories"
import type { Transaction } from "@/types/transactions"

interface DetalheDoLancamentoProps {
  transaction: Transaction
  accounts: Account[]
  categories: Category[]
  tipo: {
    rotulo: string
    variante: "success" | "destructive" | "info" | "secondary"
  }
  caminhoCategoria?: string
  aceitaCategoria: boolean
  catIdAtual?: string
  podeEfetivar: boolean
  podeDuplicar: boolean
  vinculosLiberados: boolean
  onTrocarCategoria: (categoryId: string) => Promise<void> | void
  onEfetivar: () => void
  onDuplicar: () => void
  onEditar: () => void
  onExcluir: () => void
  onLancarRelacionado: (principal: Transaction, tipo: TipoDoGastoRelacionado) => void
  onVincular: (transacao: Transaction) => void
  onAbrirPrincipal?: (id: string) => void
  onAlterado: () => void
  id?: string
  className?: string
}

export function DetalheDoLancamento({
  transaction,
  accounts,
  categories,
  tipo,
  caminhoCategoria,
  aceitaCategoria,
  catIdAtual,
  podeEfetivar,
  podeDuplicar,
  vinculosLiberados,
  onTrocarCategoria,
  onEfetivar,
  onDuplicar,
  onEditar,
  onExcluir,
  onLancarRelacionado,
  onVincular,
  onAbrirPrincipal,
  onAlterado,
  id,
  className,
}: DetalheDoLancamentoProps) {
  const isPending = transaction.status === "PENDING"
  const recorrente = Boolean(transaction.is_recurring || transaction.recurring_source)
  const parcelado = Boolean(
    transaction.is_installment && transaction.installment_number && transaction.installment_total
  )
  const temVinculo = ehPrincipal(transaction) || Boolean(transaction.principal_detail)

  const horaFormatada = (() => {
    if (!transaction.created_at) return null
    const d = new Date(transaction.created_at)
    return Number.isNaN(d.getTime()) ? null : format(d, "HH:mm")
  })()

  const rotuloCategoria = caminhoCategoria || transaction.category_detail?.name

  return (
    <div
      id={id ?? `detalhe-lancamento-${transaction.id}`}
      role="region"
      aria-label={`Detalhes de ${transaction.description}`}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "space-y-4 rounded-xl border border-border-subtle bg-card/80 p-4 animate-in fade-in-0 slide-in-from-top-1 duration-150",
        className
      )}
    >
      {/* Cabeçalho: descrição completa e selos de contexto */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="min-w-0 flex-1 text-sm font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">
          {transaction.description}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={tipo.variante}>{tipo.rotulo}</Badge>
          <Badge variant={isPending ? "warning" : "success"}>
            {isPending ? "Pendente" : "Efetivada"}
          </Badge>
          {parcelado && (
            <Badge variant="secondary" className="font-mono">
              Parcela {transaction.installment_number}/{transaction.installment_total}
            </Badge>
          )}
          {recorrente && (
            <Badge variant="outline" className="gap-1">
              <Repeat className="h-3 w-3" aria-hidden="true" />
              Recorrente
            </Badge>
          )}
          {transaction.import_batch && (
            <Badge variant="outline" className="gap-1">
              <Upload className="h-3 w-3" aria-hidden="true" />
              Importado
            </Badge>
          )}
        </div>
      </div>

      {/* Grade de informações completas */}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 space-y-1 rounded-lg border border-border-subtle bg-surface/70 px-3 py-2.5">
          <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
            Data e hora
          </dt>
          <dd className="space-y-0.5 text-sm text-foreground">
            {transaction.type === "CREDIT_CARD" && transaction.purchase_date ? (
              <>
                <p className="font-mono text-xs tabular-nums">
                  Compra em {format(lerData(transaction.purchase_date), "dd/MM/yyyy")}
                </p>
                <p className="font-mono text-xs text-muted-foreground tabular-nums">
                  Vencimento em {format(lerData(transaction.date), "dd/MM/yyyy")}
                  {horaFormatada ? ` · ${horaFormatada}` : ""}
                </p>
              </>
            ) : (
              <p className="font-mono text-xs tabular-nums">
                {format(lerData(transaction.date), "dd/MM/yyyy")}
                {horaFormatada ? ` · ${horaFormatada}` : ""}
              </p>
            )}
          </dd>
        </div>

        <div className="min-w-0 space-y-1 rounded-lg border border-border-subtle bg-surface/70 px-3 py-2.5">
          <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
            Categoria
          </dt>
          <dd className="flex flex-wrap items-center gap-1.5 text-sm">
            {aceitaCategoria ? (
              <SeletorCategoriaInline
                categorias={categories}
                tipo={transaction.type === "INCOME" ? "INCOME" : "EXPENSE"}
                categoriaAtualId={catIdAtual}
                onSelecionar={onTrocarCategoria}
                trigger={
                  <button
                    type="button"
                    className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-border-subtle bg-card px-2 py-0.5 text-xs font-medium text-fg-secondary transition-colors hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {transaction.category_detail ? (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: transaction.category_detail.color }}
                        />
                        <span className="truncate">{rotuloCategoria}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">Sem categoria</span>
                    )}
                  </button>
                }
              />
            ) : transaction.category_detail ? (
              <span className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-foreground">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: transaction.category_detail.color }}
                />
                <span className="truncate">{rotuloCategoria}</span>
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Geral</span>
            )}
            {transaction.category_suggested && <SeloDeSugerida />}
          </dd>
        </div>

        <div className="min-w-0 space-y-1 rounded-lg border border-border-subtle bg-surface/70 px-3 py-2.5">
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Conta / Cartão
          </dt>
          <dd className="min-w-0 text-sm text-foreground">
            <ContaDoLancamento
              transaction={transaction}
              accounts={accounts}
              maxWidthClassName="max-w-full"
              className="text-xs font-medium text-foreground"
            />
          </dd>
        </div>

        <div className="min-w-0 space-y-1 rounded-lg border border-border-subtle bg-surface/70 px-3 py-2.5">
          <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Marcadores
          </dt>
          <dd className="min-w-0">
            {transaction.tags_detail && transaction.tags_detail.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {transaction.tags_detail.map((tag) => (
                  <MarcadorTag key={tag.id} nome={tag.name} cor={tag.color} tamanho="xs" />
                ))}
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">Sem marcadores</span>
            )}
          </dd>
        </div>
      </dl>

      {temVinculo && (
        <div className="rounded-lg border border-border-subtle bg-surface/70 px-3 py-2">
          <MarcaDoVinculo
            transacao={transaction}
            onAbrirPrincipal={vinculosLiberados ? onAbrirPrincipal : undefined}
          />
        </div>
      )}

      {/* Rodapé de ações */}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-3">
        {podeEfetivar && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onEfetivar}
            className="h-8 gap-1.5 text-xs text-inflow hover:text-inflow"
          >
            <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Efetivar
          </Button>
        )}

        <AcoesDoVinculo
          transacao={transaction}
          liberado={vinculosLiberados}
          onLancarRelacionado={onLancarRelacionado}
          onVincular={onVincular}
          onAlterado={onAlterado}
        />

        {podeDuplicar && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onDuplicar}
            className="h-8 gap-1.5 text-xs"
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            Duplicar
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onEditar}
          aria-label={`Editar ${transaction.description}`}
          className="h-8 gap-1.5 text-xs"
        >
          <Edit className="h-3.5 w-3.5" aria-hidden="true" />
          Editar
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onExcluir}
          aria-label={`Excluir ${transaction.description}`}
          className="h-8 gap-1.5 text-xs text-outflow hover:bg-outflow/10 hover:text-outflow"
        >
          <Trash className="h-3.5 w-3.5" aria-hidden="true" />
          Excluir
        </Button>
      </div>
    </div>
  )
}
