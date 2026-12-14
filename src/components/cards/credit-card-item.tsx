import Link from "next/link"
import { ArrowUpRight, Calendar, Edit, Plus, Trash2 } from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { deCentavos, formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { CreditCard } from "@/types/cards"

interface CreditCardItemProps {
  card: CreditCard
  onEdit?: (card: CreditCard) => void
  onDelete?: (card: CreditCard) => void
  onQuickPurchase?: (card: CreditCard) => void
}

// Acima deste uso do limite, a barra e o percentual passam para o laranja de alerta
export const USO_EM_ALERTA_CARTAO = 90
const COR_FALLBACK = "#64748B"

interface BarraDoLimiteProps {
  // Valores em centavos
  utilizado: number
  limite: number
  className?: string
}

// AZ-25: uso do limite no mesmo desenho da Barra de rota (trilha em elevated,
// preenchimento em text-secondary, laranja perto do limite). O desvio da
// BarraDeRota não se aplica ao limite do cartão, então o texto é o percentual usado.
export function BarraDoLimite({ utilizado, limite, className }: BarraDoLimiteProps) {
  const percentual = limite > 0 ? (utilizado / limite) * 100 : 0
  const largura = Math.max(0, Math.min(100, percentual))
  const alerta = percentual >= USO_EM_ALERTA_CARTAO

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        className="relative h-1.5 flex-1 rounded-full bg-elevated"
        role="img"
        aria-label={`Limite: ${formatarMoeda(deCentavos(utilizado))} utilizados de ${formatarMoeda(deCentavos(limite))}, ${formatarPercentual(percentual)}`}
      >
        <span
          className={cn("absolute inset-y-0 left-0 rounded-full", alerta ? "bg-warn" : "bg-fg-secondary")}
          style={{ width: `${largura}%` }}
        />
      </div>
      <span aria-hidden="true" className={cn("value-m w-12 text-right", alerta ? "text-warn" : "text-muted-foreground")}>
        {formatarPercentual(percentual)}
      </span>
    </div>
  )
}

export function CreditCardItem({ card, onEdit, onDelete, onQuickPurchase }: CreditCardItemProps) {
  // CONTRATO-16: os valores chegam como texto; a conta é feita em centavos
  const limit = paraCentavos(card.limit) || 0
  const currentTotal = card.current_invoice_total
  // FATURA-42: o limite disponível vem só do backend
  const available = paraCentavos(card.available_limit)

  // O limite utilizado é a diferença entre o limite total e o disponível
  const usedAmount = limit - available
  const percentualUso = limit > 0 ? (usedAmount / limit) * 100 : 0
  const emAlerta = percentualUso >= USO_EM_ALERTA_CARTAO

  const instituicao = resolverInstituicao(card.institution, card.name)
  const corUsuario = card.color && card.color !== COR_FALLBACK ? card.color : undefined
  const corMarca = instituicao?.cor ?? corUsuario ?? card.color ?? COR_FALLBACK
  const nomeInstituicao = instituicao?.nome ?? "Meu cartão"

  return (
    <Card className="group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border-border bg-card transition-all duration-fast hover:border-border-strong">
      {/* Topo estilo pasta: faixa suave com a cor da marca e recorte (notch) no canto direito */}
      <div
        className="relative flex items-start justify-between gap-2 pb-3 pl-5 pt-4"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${corMarca} 16%, transparent) 0%, color-mix(in srgb, ${corMarca} 5%, transparent) 55%, transparent 100%)`,
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 pr-2">
          <LogoInstituicao
            instituicao={instituicao}
            corFallback={corMarca}
            tamanho="md"
          />

          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="display-s truncate text-foreground">
              {/* O link cobre o card inteiro; os botões de ação ficam acima dele */}
              <Link
                href={`/cartoes/${card.id}`}
                className="outline-none after:absolute after:inset-0 after:content-['']"
              >
                {card.name}
              </Link>
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs font-medium text-fg-secondary">
                {nomeInstituicao}
              </span>
              {emAlerta && (
                <Badge variant="warning" className="text-[10px]">
                  Em alerta
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Recorte superior direito (notch) com ações do cartão */}
        {onEdit || onDelete ? (
          <div className="relative z-10 flex shrink-0 items-center gap-0.5 self-start rounded-bl-2xl border-b border-l border-border/80 bg-surface/95 px-2 py-1 text-fg-secondary shadow-[inset_0_-1px_0_rgba(0,0,0,0.02)]">
            {onEdit && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-fg-muted hover:text-foreground"
                title="Editar cartão"
                aria-label={`Editar cartão ${card.name}`}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onEdit(card)
                }}
              >
                <Edit className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
            {onDelete && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-fg-muted hover:text-outflow"
                title="Excluir cartão"
                aria-label={`Excluir cartão ${card.name}`}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onDelete(card)
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        ) : (
          <span
            aria-hidden="true"
            className="mr-4 mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors group-hover:text-foreground"
          >
            <ArrowUpRight className="h-4 w-4" />
          </span>
        )}
      </div>

      {/* Corpo: fatura atual, limite disponível e barra do limite */}
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-4 pt-2">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="label mb-1 text-muted-foreground">Fatura atual</p>
            {/* Mesmo desenho do <Valor> neutro; fica num <p> porque a Ponte de
                Comando também mostra este card e procura os totais dela em <span> */}
            <p className="value-l whitespace-nowrap text-foreground">
              {formatarMoeda(currentTotal)}
            </p>
          </div>

          <div className="text-right">
            <p className="label mb-1 text-muted-foreground">Disponível</p>
            <p className="value-m whitespace-nowrap text-fg-secondary">
              {formatarMoeda(deCentavos(available))}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Utilizado: {formatarMoeda(deCentavos(usedAmount))}</span>
            <span>Limite: {formatarMoeda(card.limit)}</span>
          </div>
          <BarraDoLimite utilizado={usedAmount} limite={limit} />
        </div>

        {/* Rodapé com ciclo de faturamento e atalho rápido de compra */}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-secondary">
            {card.closing_day > 0 || card.due_day > 0 ? (
              <>
                {card.closing_day > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    Fecha dia{" "}
                    <strong className="font-mono font-medium text-foreground">
                      {card.closing_day}
                    </strong>
                  </span>
                )}
                {card.due_day > 0 && (
                  <span className="inline-flex items-center gap-1">
                    Vence dia{" "}
                    <strong className="font-mono font-medium text-foreground">
                      {card.due_day}
                    </strong>
                  </span>
                )}
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: corMarca }}
                />
                <span className="truncate">{nomeInstituicao}</span>
              </span>
            )}
          </div>

          <div className="relative z-10 flex shrink-0 items-center gap-1.5">
            {onQuickPurchase && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                title={`Registrar compra em ${card.name}`}
                aria-label={`Nova compra em ${card.name}`}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onQuickPurchase(card)
                }}
                className="h-7 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Compra
              </Button>
            )}
            <span className="pointer-events-none inline-flex items-center gap-1 text-xs font-medium text-fg-secondary transition-colors group-hover:text-foreground">
              Faturas
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </div>
      </div>
    </Card>
  )
}
