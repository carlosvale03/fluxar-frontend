"use client"

import Link from "next/link"
import { ArrowUpRight, Bell, Check, CreditCard, Edit, Pause, Play, Repeat, Trash2, Undo2, Zap } from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { MarcadorTag } from "@/components/tags/marcador-tag"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Valor } from "@/components/ui/valor"
import { lerData } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import type { Account } from "@/types/accounts"
import type { RecurringFrequency, RecurringItem } from "@/types/recurring"

interface RecorrenteCardProps {
  recurring: RecurringItem
  accounts: Account[]
  efetivando?: boolean
  alternando?: boolean
  gerando?: boolean
  cancelandoPendente?: boolean
  onEdit: (recurring: RecurringItem) => void
  onDelete: (recurring: RecurringItem) => void
  onToggle: (recurring: RecurringItem) => void
  onEfetivarPendente?: (transactionId: string, recurring: RecurringItem) => void
  onCancelarPendente?: (transactionId: string, recurring: RecurringItem) => void
  onGerarAgora?: (recurring: RecurringItem) => void
}

const ROTULOS_FREQUENCIA: Record<string, string> = {
  DAILY: "Diária",
  WEEKLY: "Semanal",
  MONTHLY: "Mensal",
  YEARLY: "Anual",
}

const ROTULOS_VALOR_FREQUENCIA: Record<string, string> = {
  DAILY: "Valor diário",
  WEEKLY: "Valor semanal",
  MONTHLY: "Valor mensal",
  YEARLY: "Valor anual",
}

const ANTECEDENCIA_DIAS: Record<RecurringFrequency, number> = {
  DAILY: 0,
  WEEKLY: 2,
  MONTHLY: 5,
  YEARLY: 7,
}

const MS_DIA = 86_400_000

export function rotuloFrequencia(freq?: string): string {
  return (freq && ROTULOS_FREQUENCIA[freq]) || freq || "Recorrente"
}

function semHora(data: Date): Date {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate())
}

function equivalenteMensalCentavos(amount: string, frequency: RecurringFrequency): number {
  const bruto = Math.abs(paraCentavos(amount))
  if (frequency === "YEARLY") return Math.round(bruto / 12)
  if (frequency === "WEEKLY") return Math.round((bruto * 52) / 12)
  if (frequency === "DAILY") return Math.round(bruto * 30)
  return bruto
}

function textoContagemRegressiva(proxima: Date, hoje: Date): string {
  const diff = Math.round((proxima.getTime() - hoje.getTime()) / MS_DIA)
  if (diff === 0) return "vence hoje"
  if (diff === 1) return "amanhã"
  if (diff > 1) return `em ${diff} dias`
  return "atrasado"
}

export function RecorrenteCard({
  recurring,
  accounts,
  efetivando = false,
  alternando = false,
  gerando = false,
  cancelandoPendente = false,
  onEdit,
  onDelete,
  onToggle,
  onEfetivarPendente,
  onCancelarPendente,
  onGerarAgora,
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

  const hoje = semHora(new Date())
  const proximaData = !pausada && recurring.next_due_date ? semHora(lerData(recurring.next_due_date)) : null
  const proximoTexto = pausada
    ? "Pausada"
    : proximaData
      ? proximaData.toLocaleDateString("pt-BR")
      : "Encerrada"

  const contagemTexto = proximaData ? textoContagemRegressiva(proximaData, hoje) : null
  const pendente = recurring.next_pending_transaction

  const antecedencia = ANTECEDENCIA_DIAS[recurring.frequency] ?? 5
  const dataGeracao = proximaData
    ? new Date(proximaData.getFullYear(), proximaData.getMonth(), proximaData.getDate() - antecedencia)
    : null
  const prontaParaGerar = dataGeracao !== null && dataGeracao.getTime() <= hoje.getTime()

  const ultimoProcessado = recurring.last_processed ? semHora(lerData(recurring.last_processed)) : null
  const progressoCiclo = (() => {
    if (!ultimoProcessado || !proximaData) return null
    if (ultimoProcessado.getTime() >= proximaData.getTime()) return null
    const totalDias = Math.max(1, Math.round((proximaData.getTime() - ultimoProcessado.getTime()) / MS_DIA))
    const decorridos = Math.max(0, Math.round((hoje.getTime() - ultimoProcessado.getTime()) / MS_DIA))
    return Math.min(100, Math.max(6, Math.round((decorridos / totalDias) * 100)))
  })()

  const rotuloValor = ROTULOS_VALOR_FREQUENCIA[recurring.frequency] ?? "Valor"
  const eqMensal =
    recurring.frequency !== "MONTHLY"
      ? formatarMoeda(deCentavos(equivalenteMensalCentavos(recurring.amount, recurring.frequency)))
      : null

  const linhaHistorico = (() => {
    const partes: string[] = []
    if (ultimoProcessado) {
      partes.push(`Último em ${ultimoProcessado.toLocaleDateString("pt-BR")}`)
    }
    if (recurring.generated_count > 0) {
      partes.push(
        `${recurring.generated_count} ${recurring.generated_count === 1 ? "lançamento" : "lançamentos"}`
      )
    } else if (!ultimoProcessado) {
      partes.push("Aguardando 1º vencimento")
    }
    if (recurring.end_date) {
      partes.push(`Até ${lerData(recurring.end_date).toLocaleDateString("pt-BR")}`)
    }
    return partes.join(" · ")
  })()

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
              {pausada ? (
                <Badge variant="warning" className="text-[11px]">
                  Pausada
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1.5 text-[11px]">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-inflow" />
                  Ativa
                </Badge>
              )}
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
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="label mb-1 text-muted-foreground">{rotuloValor}</p>
            <Valor
              valor={recurring.amount}
              direcao={ehEntrada ? "entrada" : "saida"}
              tamanho="l"
            />
            {eqMensal && (
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                ≈ {eqMensal}/mês
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="label mb-1 text-muted-foreground">Próximo lançamento</p>
            <span
              className={cn(
                "block font-mono text-sm font-medium tabular-nums",
                pausada ? "text-muted-foreground" : "text-foreground"
              )}
            >
              {proximoTexto}
            </span>
            {contagemTexto && (
              <p className="mt-0.5 text-[11px] text-muted-foreground">{contagemTexto}</p>
            )}
          </div>
        </div>

        {/* Bloco de ciclo e automação */}
        {pendente ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/35 bg-elevated/65 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-foreground">
                Pendente gerado para {lerData(pendente.date).toLocaleDateString("pt-BR")}
              </p>
              <p className="text-[11px] text-fg-secondary">
                Aguardando confirmação no caixa
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {onCancelarPendente && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={cancelandoPendente || efetivando}
                  aria-label={`Desfazer pendente de ${recurring.description}`}
                  title="Cancelar este lançamento pendente e restaurar o ciclo"
                  onClick={(e) => {
                    e.stopPropagation()
                    onCancelarPendente(pendente.id, recurring)
                  }}
                  className="h-7 cursor-pointer gap-1 px-2 text-xs text-fg-secondary hover:bg-surface hover:text-outflow"
                >
                  <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Desfazer
                </Button>
              )}
              {onEfetivarPendente && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={efetivando || cancelandoPendente}
                  aria-label={`Efetivar ${recurring.description}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onEfetivarPendente(pendente.id, recurring)
                  }}
                  className="h-7 cursor-pointer gap-1 border-gold/40 bg-card px-2.5 text-xs hover:bg-gold/10"
                >
                  <Check className="h-3.5 w-3.5 text-inflow" aria-hidden="true" />
                  Efetivar
                </Button>
              )}
            </div>
          </div>
        ) : !pausada && dataGeracao ? (
          <div className="space-y-2 rounded-xl border border-border-subtle bg-surface/70 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-xs text-fg-secondary">
                <Bell className="h-3.5 w-3.5 shrink-0 text-gold-line" aria-hidden="true" />
                <span className="truncate">
                  {prontaParaGerar
                    ? "Pronto para gerar · avisa no sino"
                    : recurring.frequency === "DAILY"
                      ? "Gera no dia e avisa no sino"
                      : `Gera pendente em ${dataGeracao.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} e avisa no sino`}
                </span>
              </div>
              {onGerarAgora && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={gerando}
                  aria-label={`Antecipar ${recurring.description}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onGerarAgora(recurring)
                  }}
                  className="h-6 shrink-0 cursor-pointer gap-1 px-2 text-[11px] text-fg-secondary hover:bg-elevated hover:text-foreground"
                >
                  <Zap className="h-3 w-3 text-gold-line" aria-hidden="true" />
                  Antecipar
                </Button>
              )}
            </div>
            {progressoCiclo !== null && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                <div
                  className="h-full rounded-full transition-all duration-fast"
                  style={{
                    width: `${progressoCiclo}%`,
                    background: `linear-gradient(90deg, ${corMarca}, color-mix(in srgb, ${corMarca} 72%, white))`,
                  }}
                />
              </div>
            )}
          </div>
        ) : pausada ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface/60 px-3 py-2">
            <p className="text-[11px] text-fg-secondary">
              Regra pausada. Novos lançamentos não serão gerados.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={alternando}
              onClick={(e) => {
                e.stopPropagation()
                onToggle(recurring)
              }}
              className="h-7 shrink-0 cursor-pointer gap-1 px-2.5 text-xs hover:bg-elevated"
            >
              <Play className="h-3 w-3 text-inflow" aria-hidden="true" />
              Retomar
            </Button>
          </div>
        ) : null}

        <p className="text-[11px] text-muted-foreground">{linhaHistorico}</p>

        {/* Rodapé limpo */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: corMarca }}
            />
            <span className="truncate text-xs font-medium text-fg-secondary" title={nomeConta}>
              {nomeConta}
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
