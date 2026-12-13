"use client"

import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import {
  ArrowDownLeft,
  Edit,
  Eye,
  History,
  MoreHorizontal,
  PiggyBank,
  Trash2,
  TrendingUp,
} from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AnelDeProgresso } from "@/components/ui/medicao"
import { Valor } from "@/components/ui/valor"
import { lerData } from "@/lib/datas"
import { deCentavos, formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn, getAbsoluteUrl } from "@/lib/utils"
import { AccountType } from "@/types/accounts"
import { Goal } from "@/types/goals"

interface DestinoCardProps {
  goal: Goal
  cofrinhoNome?: string
  onDetalhes: (goal: Goal) => void
  onSimular: (goal: Goal) => void
  onEditar: (goal: Goal) => void
  onExcluir: (goal: Goal) => void
  onAportar: (goal: Goal) => void
  onResgatar: (goal: Goal) => void
  onHistorico: (goal: Goal) => void
}

const COR_PADRAO_DESTINO = "#D97706"
const COR_SECUNDARIA_DESTINO = "#F5A524"
const COR_CONCLUIDO = "#16A34A"
const COR_CONCLUIDO_SECUNDARIA = "#3ED6A0"

function calcularProjecaoMensal(goal: Goal, targetDate: Date | null, concluida: boolean) {
  if (!targetDate || concluida) return null

  const now = new Date()
  let months = goal.months_remaining
  if (months === undefined || months === null) {
    const diffYears = targetDate.getFullYear() - now.getFullYear()
    const diffMonths = targetDate.getMonth() - now.getMonth()
    months = Math.max(1, diffYears * 12 + diffMonths)
  }

  let suggested = goal.suggested_monthly_saving
  if (!suggested || paraCentavos(suggested) === 0) {
    const remaining = paraCentavos(goal.target_amount) - paraCentavos(goal.current_amount)
    suggested = deCentavos(Math.max(0, Math.round(remaining / months)))
  }

  return { months, suggested }
}

// Card estilo pasta com recorte (notch) no canto superior direito para ações
// secundárias, mantendo AnelDeProgresso, barra proporcional e atalhos no rodapé.
export function DestinoCard({
  goal,
  cofrinhoNome,
  onDetalhes,
  onSimular,
  onEditar,
  onExcluir,
  onAportar,
  onResgatar,
  onHistorico,
}: DestinoCardProps) {
  const concluida = goal.status === "COMPLETED"
  const percentual = goal.progress_percentage ?? 0
  const percentualLimitado = Math.min(percentual, 100)
  const percentualBarra = percentual > 0 ? Math.min(100, Math.max(4, Math.round(percentual))) : 0

  const instituicao = cofrinhoNome ? resolverInstituicao(undefined, cofrinhoNome) : null
  const corMarca = concluida ? COR_CONCLUIDO : instituicao?.cor ?? COR_PADRAO_DESTINO
  const corSecundaria = concluida
    ? COR_CONCLUIDO_SECUNDARIA
    : instituicao?.corSecundaria ?? COR_SECUNDARIA_DESTINO

  // CONTRATO-24: data sem hora no dia gravado, em qualquer fuso
  const targetDate = goal.target_date ? lerData(goal.target_date) : null
  const projecao = calcularProjecaoMensal(goal, targetDate, concluida)
  const temSaldoParaResgate = paraCentavos(goal.current_amount) > 0

  return (
    <Card className="group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border-border bg-card transition-all duration-fast hover:border-border-strong">
      {goal.image && (
        <div
          aria-hidden="true"
          className="relative flex h-40 w-full items-center justify-center overflow-hidden border-b border-border bg-elevated/60 sm:h-44"
        >
          <div
            className="absolute inset-0 scale-110 bg-cover bg-center opacity-25 blur-xl"
            style={{ backgroundImage: `url(${getAbsoluteUrl(goal.image)})` }}
          />
          <img
            src={getAbsoluteUrl(goal.image)}
            alt=""
            loading="lazy"
            className="relative z-10 h-full w-full object-contain p-2"
          />
        </div>
      )}

      {/* Topo estilo pasta com recorte (notch) no canto superior direito */}
      <div
        className="relative flex items-start justify-between gap-2 pb-3 pl-5 pt-4"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${corMarca} 16%, transparent) 0%, color-mix(in srgb, ${corMarca} 5%, transparent) 55%, transparent 100%)`,
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 pr-1">
          <LogoInstituicao
            instituicao={instituicao}
            corFallback={corMarca}
            tipoConta={AccountType.PIGGY_BANK}
            tamanho="md"
          />

          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="display-s truncate text-foreground">{goal.name}</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={concluida ? "success" : "destino"} className="text-[11px]">
                {concluida ? "Concluído" : "Em andamento"}
              </Badge>
              {cofrinhoNome && (
                <span className="truncate text-[11px] text-muted-foreground">{cofrinhoNome}</span>
              )}
            </div>
          </div>
        </div>

        {/* Recorte superior direito (notch) com ações secundárias */}
        <div className="flex shrink-0 items-center gap-0.5 self-start rounded-bl-2xl border-b border-l border-border/80 bg-surface/95 px-2 py-1 text-fg-secondary shadow-[inset_0_-1px_0_rgba(0,0,0,0.02)]">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-foreground"
            title="Ver detalhes"
            aria-label={`Ver detalhes de ${goal.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onDetalhes(goal)
            }}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-foreground"
            title="Simular trajetória"
            aria-label={`Simular trajetória de ${goal.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onSimular(goal)
            }}
          >
            <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-foreground"
            title="Editar destino"
            aria-label={`Editar destino ${goal.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onEditar(goal)
            }}
          >
            <Edit className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-outflow"
            title="Excluir destino"
            aria-label={`Excluir destino ${goal.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onExcluir(goal)
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-fg-muted hover:text-foreground"
                title="Mais ações"
                aria-label={`Ações do destino ${goal.name}`}
              >
                <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onSimular(goal)}>
                <TrendingUp className="mr-2 h-4 w-4" aria-hidden="true" /> Projeção de Trajetória
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onDetalhes(goal)}>
                <Eye className="mr-2 h-4 w-4" aria-hidden="true" /> Ver detalhes
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onEditar(goal)}>
                <Edit className="mr-2 h-4 w-4" aria-hidden="true" /> Editar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-outflow focus:text-outflow" onClick={() => onExcluir(goal)}>
                <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" /> Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Corpo: descrição, anel de progresso, valores e barra proporcional */}
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-4 pt-2">
        <p className="line-clamp-2 text-xs text-muted-foreground">{goal.description || "Sem descrição."}</p>

        <div className="flex items-center gap-3.5">
          <AnelDeProgresso percentual={percentual} nome={goal.name} />
          <div className="min-w-0 flex-1">
            <p className="label text-muted-foreground">Guardado</p>
            <div className="flex items-baseline justify-between gap-2">
              <Valor valor={goal.current_amount} direcao="neutro" tamanho="l" />
              <span className={cn("value-m shrink-0", concluida ? "text-inflow" : "text-gold-line")}>
                {formatarPercentual(percentualLimitado)}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              Objetivo:{" "}
              <span className="font-mono font-medium text-fg-secondary">
                {formatarMoeda(goal.target_amount)}
              </span>
            </p>
          </div>
        </div>

        {/* Barra proporcional colorida + prazo */}
        <div className="space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
            <div
              className="h-full rounded-full transition-all duration-fast"
              style={{
                width: `${percentualBarra}%`,
                background: `linear-gradient(90deg, ${corMarca}, ${corSecundaria})`,
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            <span>
              {concluida
                ? "Destino alcançado"
                : targetDate
                  ? `Prazo: ${format(targetDate, "MMM 'de' yyyy", { locale: ptBR })}`
                  : "Sem prazo definido"}
            </span>
            {!concluida && paraCentavos(goal.amount_remaining) > 0 && (
              <span>Faltam {formatarMoeda(goal.amount_remaining)}</span>
            )}
          </div>
        </div>

        {projecao && targetDate && (
          <div className="space-y-1.5 rounded-xl border border-border-subtle bg-elevated/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="label flex items-center gap-1.5 text-gold-line">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" /> Projeção
              </span>
              <Badge variant="secondary" className="text-[11px]">
                {projecao.months} {projecao.months === 1 ? "mês" : "meses"}
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-fg-secondary">
              Você precisa guardar{" "}
              <span className="font-mono font-medium text-foreground">
                {formatarMoeda(projecao.suggested)}/mês
              </span>{" "}
              para chegar ao destino em {format(targetDate, "MMMM 'de' yyyy", { locale: ptBR })}.
            </p>
          </div>
        )}

        {/* Rodapé com atalhos diretos */}
        <div className="mt-auto flex items-center justify-between gap-1 border-t border-border-subtle pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={concluida}
            onClick={() => onAportar(goal)}
            className="h-7 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
          >
            <PiggyBank className="h-3.5 w-3.5" aria-hidden="true" />
            Aportar
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!temSaldoParaResgate}
            onClick={() => onResgatar(goal)}
            className="h-7 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
          >
            <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Resgatar
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onHistorico(goal)}
            className="h-7 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Histórico
          </Button>
        </div>
      </div>
    </Card>
  )
}
