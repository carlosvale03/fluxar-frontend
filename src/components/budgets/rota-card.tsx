import Link from "next/link"
import {
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle,
  Pencil,
  Trash2,
} from "lucide-react"

import { Badge, type BadgeProps } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { LucideIcon } from "@/components/ui/icon-picker"
import { Valor } from "@/components/ui/valor"
import { deCentavos, formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { Budget } from "@/types/budgets"

export type SituacaoRota = "OVER_LIMIT" | "NEAR_LIMIT" | "OK"

const COR_FALLBACK = "#64748B"

const CATEGORY_ICON_MAP: Record<string, string> = {
  moradia: "Home",
  alimentação: "Utensils",
  transporte: "Car",
  saúde: "HeartPulse",
  educação: "GraduationCap",
  lazer: "Gamepad2",
  salário: "Banknote",
  outros: "Tag",
  investimentos: "TrendingUp",
  presentes: "Gift",
  mercado: "ShoppingBasket",
  restaurante: "Coffee",
  assinaturas: "Tv",
  internet: "Wifi",
  telefone: "Smartphone",
  luz: "Zap",
  água: "Droplets",
}

function resolverIconeCategoria(nome: string, icone?: string): string {
  if (icone && icone !== "Tag" && icone !== "circle" && icone !== "") {
    return icone
  }
  return CATEGORY_ICON_MAP[nome.toLowerCase()] ?? "Tag"
}

export function classificarSituacaoRota(budget: Budget): SituacaoRota {
  if (budget.status === "OVER_LIMIT") return "OVER_LIMIT"
  if (budget.status === "NEAR_LIMIT") return "NEAR_LIMIT"
  const gasto = paraCentavos(budget.total_spent)
  const limite = paraCentavos(budget.amount_limit)
  if (limite > 0 && gasto > limite) return "OVER_LIMIT"
  return "OK"
}

function obterInfoSituacao(situacao: SituacaoRota): {
  label: string
  variant: BadgeProps["variant"]
  icon: React.ReactNode
} {
  switch (situacao) {
    case "OVER_LIMIT":
      return {
        label: "Acima do limite",
        variant: "destructive",
        icon: <AlertCircle className="h-3 w-3" aria-hidden="true" />,
      }
    case "NEAR_LIMIT":
      return {
        label: "Perto do limite",
        variant: "warning",
        icon: <AlertTriangle className="h-3 w-3" aria-hidden="true" />,
      }
    case "OK":
      return {
        label: "Dentro do limite",
        variant: "success",
        icon: <CheckCircle className="h-3 w-3" aria-hidden="true" />,
      }
  }
}

interface RotaCardProps {
  budget: Budget
  nomePeriodo: string
  podeCobrir?: boolean
  onEdit: (budget: Budget) => void
  onDelete: (budget: Budget) => void
  onCobrir?: (budget: Budget) => void
}

export function RotaCard({
  budget,
  nomePeriodo,
  podeCobrir = false,
  onEdit,
  onDelete,
  onCobrir,
}: RotaCardProps) {
  const situacao = classificarSituacaoRota(budget)
  const statusInfo = obterInfoSituacao(situacao)
  const corCategoria = budget.category_detail.color || COR_FALLBACK
  const iconeCategoria = resolverIconeCategoria(budget.category_detail.name, budget.category_detail.icon)

  const gastoCentavos = paraCentavos(budget.total_spent)
  const limiteCentavos = paraCentavos(budget.amount_limit)
  const excessoCentavos = Math.max(0, gastoCentavos - limiteCentavos)
  const restanteCentavos = Math.max(0, limiteCentavos - gastoCentavos)

  const percentualUsado = limiteCentavos > 0 ? (gastoCentavos / limiteCentavos) * 100 : 0
  const desvio = limiteCentavos > 0 ? ((gastoCentavos - limiteCentavos) / limiteCentavos) * 100 : 0
  const sinalDesvio = desvio > 0 ? "+" : desvio < 0 ? "−" : ""
  const larguraBarra = Math.min(
    100,
    Math.max(gastoCentavos > 0 ? 4 : 0, Math.round(percentualUsado))
  )

  return (
    <Card className="group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border-border bg-card transition-all duration-fast hover:border-border-strong">
      {/* Topo estilo pasta: faixa suave na cor da categoria e recorte (notch) no canto direito */}
      <div
        className="relative flex items-start justify-between gap-2 pb-3 pl-5 pt-4"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${corCategoria} 16%, transparent) 0%, color-mix(in srgb, ${corCategoria} 5%, transparent) 55%, transparent 100%)`,
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 pr-2">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-surface/90 shadow-xs"
            style={{ color: corCategoria }}
          >
            <LucideIcon name={iconeCategoria} className="h-5 w-5" />
          </span>

          <div className="flex min-w-0 flex-col gap-1">
            {budget.category_detail.parent_name && (
              <span className="truncate text-[11px] text-muted-foreground">
                {budget.category_detail.parent_name}
              </span>
            )}
            <h3 className="display-s truncate text-foreground">{budget.category_detail.name}</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={statusInfo.variant} className="text-[11px]">
                {statusInfo.icon}
                {statusInfo.label}
              </Badge>
            </div>
          </div>
        </div>

        {/* Recorte superior direito (notch) com ações rápidas */}
        <div className="flex shrink-0 items-center gap-0.5 self-start rounded-bl-2xl border-b border-l border-border/80 bg-surface/95 px-2 py-1 text-fg-secondary shadow-[inset_0_-1px_0_rgba(0,0,0,0.02)]">
          {situacao === "OVER_LIMIT" && podeCobrir && onCobrir && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-warn hover:text-foreground"
              title="Cobrir desvio"
              aria-label={`Cobrir desvio de ${budget.category_detail.name}`}
              onClick={(e) => {
                e.stopPropagation()
                onCobrir(budget)
              }}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-foreground"
            title="Editar rota"
            aria-label={`Editar rota de ${budget.category_detail.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onEdit(budget)
            }}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-outflow"
            title="Excluir rota"
            aria-label={`Excluir rota de ${budget.category_detail.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onDelete(budget)
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Corpo: gasto vs planejado e barra proporcional colorida */}
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-4 pt-2">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="label mb-1 text-muted-foreground">Gasto do mês</p>
            <Valor
              valor={budget.total_spent}
              direcao={situacao === "OVER_LIMIT" ? "saida" : "neutro"}
              tamanho="l"
            />
          </div>
          <div className="text-right">
            <p className="label mb-1 text-muted-foreground">Planejado</p>
            <Valor
              valor={budget.amount_limit}
              direcao="neutro"
              tamanho="m"
              className="text-sm font-semibold text-fg-secondary"
            />
          </div>
        </div>

        {/* Barra proporcional colorida com leitura numérica do desvio/consumo */}
        <div className="space-y-1.5">
          <div
            role="progressbar"
            aria-valuenow={Math.min(100, Math.round(percentualUsado))}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Consumo da rota ${budget.category_detail.name}: ${formatarPercentual(percentualUsado)}`}
            className={cn(
              "h-2 w-full overflow-hidden rounded-full",
              situacao === "OVER_LIMIT" ? "bg-outflow/20" : "bg-border-subtle"
            )}
          >
            <div
              className={cn(
                "h-full rounded-full transition-all duration-fast",
                situacao === "OVER_LIMIT"
                  ? "w-full bg-outflow"
                  : situacao === "NEAR_LIMIT"
                    ? "bg-warn"
                    : ""
              )}
              style={
                situacao === "OVER_LIMIT"
                  ? undefined
                  : situacao === "NEAR_LIMIT"
                    ? { width: `${larguraBarra}%` }
                    : {
                        width: `${larguraBarra}%`,
                        background: `linear-gradient(90deg, ${corCategoria}, color-mix(in srgb, ${corCategoria} 72%, white))`,
                      }
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {situacao === "OVER_LIMIT" ? (
              <>
                <span className="font-medium text-outflow">
                  Acima em {formatarMoeda(deCentavos(excessoCentavos))}
                </span>
                <span className="font-mono font-medium text-outflow">
                  Desvio {sinalDesvio}
                  {formatarPercentual(desvio)}
                </span>
              </>
            ) : (
              <>
                <span className={cn(situacao === "NEAR_LIMIT" ? "font-medium text-warn" : "text-muted-foreground")}>
                  <span className="font-mono font-medium text-fg-secondary">
                    {formatarPercentual(percentualUsado)}
                  </span>{" "}
                  usado
                </span>
                <span className="text-muted-foreground">
                  Restante{" "}
                  <span className="font-mono font-medium text-fg-secondary">
                    {formatarMoeda(deCentavos(restanteCentavos))}
                  </span>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Rodapé limpo com período e atalho para lançamentos */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: corCategoria }}
            />
            <span className="truncate text-xs font-medium text-fg-secondary">{nomePeriodo}</span>
          </div>

          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
          >
            <Link
              href={`/transacoes?category=${budget.category_detail.id}&month=${budget.month}&year=${budget.year}`}
              title="Ver lançamentos"
              aria-label={`Ver lançamentos de ${budget.category_detail.name}`}
            >
              Lançamentos
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </Card>
  )
}
