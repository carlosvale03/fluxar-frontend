"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  CreditCard,
  ListPlus,
  Repeat,
  Scale,
  Scissors,
} from "lucide-react"
import { toast } from "sonner"

import { Zimi } from "@/components/brand/zimi"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useRegistroGlobal } from "@/contexts/registro-global-context"
import { useAuth } from "@/hooks/use-auth"
import { lerData } from "@/lib/datas"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { api } from "@/services/apiClient"
import { getActionCenter } from "@/services/reports"
import type { ActionCenterReport } from "@/types/reports"

export function CentralPendencias() {
  const { user } = useAuth()
  const { abrirLote, abrirConferirSaldos } = useRegistroGlobal()
  const [aberto, setAberto] = useState(false)
  const [dados, setDados] = useState<ActionCenterReport | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [erroCarregamento, setErroCarregamento] = useState(false)
  const [efetivandoId, setEfetivandoId] = useState<string | null>(null)

  const bloqueadoPorAdequacao = user?.access?.downgrade_required === true

  const carregar = useCallback(async () => {
    if (!user || bloqueadoPorAdequacao) return
    try {
      setCarregando(true)
      setErroCarregamento(false)
      const res = await getActionCenter()
      setDados(res)
    } catch {
      setErroCarregamento(true)
    } finally {
      setCarregando(false)
    }
  }, [user, bloqueadoPorAdequacao])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    const aoAtualizar = () => {
      void carregar()
    }
    window.addEventListener("azimute:transacao-criada", aoAtualizar)
    return () => window.removeEventListener("azimute:transacao-criada", aoAtualizar)
  }, [carregar])

  if (!user) return null

  const total = dados?.total_actions ?? 0
  const temInatividade =
    dados?.days_without_entry !== null &&
    dados?.days_without_entry !== undefined &&
    dados.days_without_entry >= 3

  const efetivarPendente = async (id: string) => {
    setEfetivandoId(id)
    try {
      await api.patch(`/transactions/${id}/`, { status: "COMPLETED" })
      toast.success("Lançamento confirmado.")
      await carregar()
      window.dispatchEvent(new CustomEvent("azimute:transacao-criada"))
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível confirmar o lançamento." })
    } finally {
      setEfetivandoId(null)
    }
  }

  return (
    <Popover
      open={aberto}
      onOpenChange={(next) => {
        setAberto(next)
        if (next) void carregar()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={total > 0 ? `Central do dia: ${total} pendências` : "Central do dia"}
          title="Pendências de hoje"
          className="relative"
        >
          <Bell className="h-[1.15rem] w-[1.15rem]" aria-hidden="true" />
          {total > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 font-mono text-[10px] font-bold leading-none text-gold-ink">
              {total > 9 ? "9+" : total}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(410px,calc(100vw-1.5rem))] overflow-hidden rounded-xl border-border-strong bg-elevated p-0 shadow-[0_14px_34px_rgba(11,18,32,0.18)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.55)]"
      >
        {/* Cabeçalho com Zimi */}
        <div className="flex items-center gap-3 border-b border-border-subtle bg-surface px-4 py-3">
          <div className="-my-1 shrink-0">
            <Zimi
              estado={total > 0 ? "analisando" : "no-rumo"}
              tamanho={46}
              interativo
              ignorarPreferencia
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">
              {total > 0 ? `Hoje · ${total} ${total === 1 ? "ponto" : "pontos"}` : "Tudo em dia"}
            </p>
            <p className="text-xs text-fg-secondary">
              {erroCarregamento && !dados
                ? "Não foi possível atualizar as pendências agora."
                : total > 0
                  ? "Resolva em um clique sem sair da tela."
                  : "Nenhuma pendência imediata nas suas contas e rotas."}
            </p>
          </div>
        </div>

        <ScrollArea className="max-h-[70vh]">
          <div className="space-y-3 p-3">
            {carregando && !dados ? (
              <p className="py-6 text-center text-xs text-muted-foreground">Conferindo pendências...</p>
            ) : total === 0 ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <CheckCircle2 className="h-6 w-6 text-inflow" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">Mês sob controle</p>
                <p className="max-w-[260px] text-xs text-fg-secondary">
                  Sem contas vencidas, faturas urgentes ou desvios abertos agora.
                </p>
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setAberto(false)
                      abrirLote()
                    }}
                  >
                    <ListPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Fechar o dia
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setAberto(false)
                      abrirConferirSaldos()
                    }}
                  >
                    <Scale className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Conferir saldos
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {/* 1. Inatividade */}
                {temInatividade && (
                  <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-3">
                    <div className="flex items-start gap-2">
                      <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-gold-line" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-foreground">
                          Faz {dados?.days_without_entry} dias sem lançamentos
                        </p>
                        <p className="text-[11px] text-fg-secondary">
                          Atualize tudo de uma vez em menos de 1 minuto.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pl-6">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => {
                          setAberto(false)
                          abrirLote()
                        }}
                      >
                        Fechar o dia
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => {
                          setAberto(false)
                          abrirConferirSaldos()
                        }}
                      >
                        Conferir saldos
                      </Button>
                    </div>
                  </div>
                )}

                {/* 2. Salário aguardando Partilha */}
                {dados && dados.salary_pending.count > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-gold/30 bg-surface p-3">
                    <div className="flex items-start gap-2 min-w-0">
                      <Scissors className="mt-0.5 h-4 w-4 shrink-0 text-gold-line" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground">
                          Salário aguardando Partilha
                        </p>
                        <p className="text-[11px] text-fg-secondary">
                          <span className="font-mono font-medium text-inflow">
                            {formatarMoeda(dados.salary_pending.total_amount)}
                          </span>{" "}
                          sem divisão no mês.
                        </p>
                      </div>
                    </div>
                    <Button size="sm" asChild className="h-7 shrink-0 px-2.5 text-xs">
                      <Link
                        href={
                          dados.salary_pending.first_id
                            ? `/salario?dividir=${dados.salary_pending.first_id}`
                            : "/salario"
                        }
                        onClick={() => setAberto(false)}
                      >
                        Dividir
                      </Link>
                    </Button>
                  </div>
                )}

                {/* 3. Lançamentos pendentes vencendo hoje ou atrasados */}
                {dados && dados.pending_transactions.count > 0 && (
                  <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-foreground">
                        Pendentes ({dados.pending_transactions.count})
                      </p>
                      <span className="font-mono text-xs text-fg-secondary">
                        {formatarMoeda(dados.pending_transactions.total_amount)}
                      </span>
                    </div>
                    <div className="divide-y divide-border-subtle">
                      {dados.pending_transactions.items.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                              {item.is_recurring && (
                                <Repeat
                                  className="h-3 w-3 shrink-0 text-gold-line"
                                  aria-label="Lançamento recorrente"
                                />
                              )}
                              <span className="truncate">{item.description}</span>
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              <span
                                className={cn(
                                  "font-mono",
                                  item.type === "INCOME" ? "text-inflow" : "text-outflow"
                                )}
                              >
                                {formatarMoeda(item.amount)}
                              </span>
                              {item.overdue_days > 0
                                ? ` · ${item.overdue_days}d em atraso`
                                : " · vence hoje"}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 shrink-0 gap-1 px-2 text-xs"
                            disabled={efetivandoId === item.id}
                            onClick={() => void efetivarPendente(item.id)}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Confirmar
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3b. Recorrentes próximos nos próximos 7 dias */}
                {dados?.upcoming_recurring && dados.upcoming_recurring.count > 0 && (
                  <div className="space-y-2 rounded-lg border border-gold/25 bg-surface p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Repeat className="h-3.5 w-3.5 text-gold-line" aria-hidden="true" />
                        Recorrentes próximos ({dados.upcoming_recurring.count})
                      </span>
                      <Link
                        href="/transacoes/recorrentes"
                        onClick={() => setAberto(false)}
                        className="text-xs font-medium text-gold-line hover:underline"
                      >
                        Ver recorrências
                      </Link>
                    </div>
                    <div className="divide-y divide-border-subtle">
                      {dados.upcoming_recurring.items.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-foreground">{item.description}</p>
                            <p className="text-[11px] text-muted-foreground">
                              <span
                                className={cn(
                                  "font-mono",
                                  item.type === "INCOME" ? "text-inflow" : "text-outflow"
                                )}
                              >
                                {formatarMoeda(item.amount)}
                              </span>
                              {` · vence em ${item.days_until}d (${lerData(item.date).toLocaleDateString("pt-BR")})`}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 shrink-0 cursor-pointer gap-1 px-2 text-xs"
                            disabled={efetivandoId === item.id}
                            onClick={() => void efetivarPendente(item.id)}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Confirmar
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. Faturas próximas */}
                {dados && dados.upcoming_invoices.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-border-subtle bg-surface p-3">
                    <p className="text-xs font-semibold text-foreground">Faturas em foco</p>
                    <div className="divide-y divide-border-subtle">
                      {dados.upcoming_invoices.map((fat) => (
                        <div key={fat.id} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                          <div className="flex items-start gap-2 min-w-0">
                            <CreditCard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-secondary" aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-foreground">{fat.card_name}</p>
                              <p className="text-[11px] text-muted-foreground">
                                <span className="font-mono text-foreground">{formatarMoeda(fat.total_amount)}</span>
                                {fat.days_to_due < 0
                                  ? ` · venceu há ${Math.abs(fat.days_to_due)}d`
                                  : fat.days_to_due === 0
                                    ? " · vence hoje"
                                    : ` · vence em ${fat.days_to_due}d`}
                              </p>
                            </div>
                          </div>
                          <Link
                            href={`/cartoes/${fat.card_id}`}
                            onClick={() => setAberto(false)}
                            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-gold-line hover:underline"
                          >
                            Abrir <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5. Rotas acima do limite */}
                {dados && dados.over_limit_budgets.length > 0 && (
                  <div className="space-y-2 rounded-lg border border-warn/30 bg-surface p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <AlertTriangle className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
                        Desvio nas Rotas
                      </span>
                      <Link
                        href="/orcamentos"
                        onClick={() => setAberto(false)}
                        className="text-xs font-medium text-gold-line hover:underline"
                      >
                        Corrigir
                      </Link>
                    </div>
                    <div className="space-y-1.5">
                      {dados.over_limit_budgets.slice(0, 3).map((rota) => (
                        <div key={rota.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate text-fg-secondary">{rota.category_name}</span>
                          <span className="shrink-0 font-mono text-outflow">
                            +{formatarMoeda(rota.over_amount)} ({Math.round(rota.usage_pct)}%)
                          </span>
                        </div>
                      ))}
                    </div>
                    {dados.best_slack_budget && (
                      <p className="border-t border-border-subtle pt-1.5 text-[11px] text-fg-secondary">
                        Folga disponível: <strong className="text-foreground">{dados.best_slack_budget.category_name}</strong> tem{" "}
                        <span className="font-mono text-inflow">
                          {formatarMoeda(dados.best_slack_budget.remaining_amount)}
                        </span>{" "}
                        livres.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
