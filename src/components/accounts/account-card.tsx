import Link from "next/link"
import { ArrowUpRight, Edit, Plus, RefreshCcw, RotateCcw, Trash2 } from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Valor } from "@/components/ui/valor"
import { paraCentavos } from "@/lib/dinheiro"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { Account, AccountTypeLabels } from "@/types/accounts"

interface AccountCardProps {
  account: Account
  onEdit: (account: Account) => void
  onDelete: (account: Account) => void
  onAdjustment?: (account: Account) => void
  // SALDO-51: só a conta inativa mostra a ação de reativar
  onReactivate?: (account: Account) => void
  participacaoPercentual?: number
  onQuickRegister?: (account: Account) => void
}

const COR_FALLBACK = "#64748B"

// AZ-25: card estilo pasta com recorte (notch) no topo direito; ações sempre
// acessíveis pelo teclado e toque, sem esconder atrás de hover.
export function AccountCard({
  account,
  onEdit,
  onDelete,
  onAdjustment,
  onReactivate,
  participacaoPercentual,
  onQuickRegister,
}: AccountCardProps) {
  const instituicao = resolverInstituicao(account.institution, account.name)
  const corUsuario = account.color && account.color !== COR_FALLBACK ? account.color : undefined
  const corMarca = instituicao?.cor ?? corUsuario ?? account.color ?? COR_FALLBACK
  const corSecundaria = instituicao?.corSecundaria ?? corMarca
  const negativo = paraCentavos(account.balance) < 0
  const nomeInstituicao = instituicao?.nome ?? AccountTypeLabels[account.type]
  const percentualBarra =
    typeof participacaoPercentual === "number" && participacaoPercentual > 0
      ? Math.min(100, Math.max(4, Math.round(participacaoPercentual)))
      : 0

  return (
    <Card
      className={cn(
        "group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border-border bg-card transition-all duration-fast hover:border-border-strong",
        !account.is_active && "opacity-75"
      )}
    >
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
            tipoConta={account.type}
            tamanho="md"
          />

          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="display-s truncate text-foreground">{account.name}</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-[11px]">
                {AccountTypeLabels[account.type]}
              </Badge>
              {!account.is_active && <Badge variant="warning">Inativa</Badge>}
            </div>
          </div>
        </div>

        {/* Recorte superior direito (notch) com ações da conta ativa */}
        {account.is_active && (
          <div className="flex shrink-0 items-center gap-0.5 self-start rounded-bl-2xl border-b border-l border-border/80 bg-surface/95 px-2 py-1 text-fg-secondary shadow-[inset_0_-1px_0_rgba(0,0,0,0.02)]">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-fg-muted hover:text-foreground"
              title="Reajustar saldo"
              aria-label={`Reajustar saldo de ${account.name}`}
              onClick={(e) => {
                e.stopPropagation()
                onAdjustment?.(account)
              }}
            >
              <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            {/* Conta inativa não se edita (o backend devolve 404): só reativa (SALDO-51) */}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-fg-muted hover:text-foreground"
              title="Editar conta"
              aria-label={`Editar conta ${account.name}`}
              onClick={(e) => {
                e.stopPropagation()
                onEdit(account)
              }}
            >
              <Edit className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-fg-muted hover:text-outflow"
              title="Excluir conta"
              aria-label={`Excluir conta ${account.name}`}
              onClick={(e) => {
                e.stopPropagation()
                onDelete(account)
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>

      {/* Corpo: saldo e barra proporcional na cor oficial da instituição */}
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-4 pt-2">
        <div>
          <p className="label mb-1 text-muted-foreground">Saldo atual</p>
          <Valor
            valor={account.balance}
            direcao={negativo ? "saida" : "neutro"}
            tamanho="l"
          />
        </div>

        {/* Faixa de participação ou alerta negativo */}
        {negativo ? (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-outflow/20">
              <div className="h-full w-full rounded-full bg-outflow" />
            </div>
            <p className="text-[11px] font-medium text-outflow">
              Saldo abaixo de zero — vale conferir o extrato
            </p>
          </div>
        ) : percentualBarra > 0 && account.is_active ? (
          <div className="space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
              <div
                className="h-full rounded-full transition-all duration-fast"
                style={{
                  width: `${percentualBarra}%`,
                  background: `linear-gradient(90deg, ${corMarca}, ${corSecundaria})`,
                }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              <span className="font-mono font-medium text-fg-secondary">
                {Math.round(participacaoPercentual ?? 0)}%
              </span>{" "}
              do saldo do grupo
            </p>
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="h-1 w-14 rounded-full opacity-75"
            style={{ backgroundColor: corMarca }}
          />
        )}

        {/* Rodapé limpo com instituição e ações rápidas */}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: corMarca }}
            />
            <span className="truncate text-xs font-medium text-fg-secondary">
              {nomeInstituicao}
            </span>
          </div>

          {account.is_active ? (
            <div className="flex shrink-0 items-center gap-1">
              {onQuickRegister && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onQuickRegister(account)}
                  className="h-7 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Lançar
                </Button>
              )}
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
              >
                <Link href={`/transacoes?accountId=${account.id}`}>
                  Extrato
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          ) : (
            onReactivate && (
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  onReactivate(account)
                }}
              >
                <RotateCcw aria-hidden="true" />
                Reativar
              </Button>
            )
          )}
        </div>
      </div>
    </Card>
  )
}
