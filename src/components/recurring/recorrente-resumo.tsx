"use client"

import Link from "next/link"
import { Clock, PauseCircle } from "lucide-react"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { RecurringSummary } from "@/types/recurring"

export type FiltroRecorrente = "ALL" | "ACTIVE" | "PAUSED" | "INCOME" | "EXPENSE"

interface RecorrenteResumoProps {
  summary: RecurringSummary | null
  filtroAtivo: FiltroRecorrente
  carregando: boolean
  onAlternarFiltro: (filtro: FiltroRecorrente) => void
  onNovaRecorrencia: () => void
}

interface LeituraZimi {
  estado: ZimiEstado
  titulo: string
  fala: string
  acao?: {
    rotulo: string
    onClick: () => void
  }
}

export function RecorrenteResumo({
  summary,
  filtroAtivo,
  carregando,
  onAlternarFiltro,
  onNovaRecorrencia,
}: RecorrenteResumoProps) {
  if (carregando) {
    return (
      <section aria-label="Resumo das recorrências" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
          <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-8 w-44" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <Skeleton className="h-[74px] rounded-xl" />
              <Skeleton className="h-[74px] rounded-xl" />
              <Skeleton className="h-[74px] rounded-xl" />
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border border-border-subtle bg-surface lg:col-span-4">
          <CardContent className="flex h-full items-center gap-3.5 p-5">
            <Skeleton className="h-[60px] w-[60px] shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </CardContent>
        </Card>
      </section>
    )
  }

  const activeCount = summary?.active_count ?? 0
  const pausedCount = summary?.paused_count ?? 0
  const incomeCount = summary?.income_count ?? 0
  const expenseCount = summary?.expense_count ?? 0
  const pendingCount = summary?.pending_occurrences_count ?? 0

  const entradasCentavos = paraCentavos(summary?.monthly_income ?? "0.00")
  const saidasCentavos = paraCentavos(summary?.monthly_expense ?? "0.00")
  const balancoCentavos = paraCentavos(summary?.monthly_balance ?? "0.00")
  const temRecorrencias = activeCount > 0 || pausedCount > 0

  const leituraZimi: LeituraZimi = (() => {
    if (!temRecorrencias) {
      return {
        estado: "boas-vindas",
        titulo: "Sem regras recorrentes",
        fala: "Cadastre entradas ou saídas fixas, como salário e assinaturas, para gerar lançamentos perto do vencimento.",
        acao: {
          rotulo: "Nova recorrência",
          onClick: onNovaRecorrencia,
        },
      }
    }

    if (saidasCentavos > entradasCentavos) {
      const diferenca = saidasCentavos - entradasCentavos
      return {
        estado: "desvio",
        titulo: "Saídas fixas superam entradas",
        fala: `No peso mensal das séries ativas, as saídas superam as entradas em ${formatarMoeda(deCentavos(diferenca))}.`,
        acao: {
          rotulo: filtroAtivo === "EXPENSE" ? "Ver todas" : "Ver saídas fixas",
          onClick: () => onAlternarFiltro(filtroAtivo === "EXPENSE" ? "ALL" : "EXPENSE"),
        },
      }
    }

    if (pendingCount > 0) {
      return {
        estado: "analisando",
        titulo:
          pendingCount === 1
            ? "1 lançamento aguardando confirmação"
            : `${pendingCount} lançamentos aguardando confirmação`,
        fala: `Há ${formatarMoeda(summary?.pending_occurrences_amount ?? "0.00")} já gerados perto do vencimento para efetivar.`,
      }
    }

    return {
      estado: "no-rumo",
      titulo: "Recorrências em dia",
      fala:
        entradasCentavos > 0
          ? `Saldo fixo mensal positivo de ${formatarMoeda(deCentavos(balancoCentavos))}.`
          : "Regras ativas monitoradas para gerar os próximos lançamentos perto da data.",
    }
  })()

  return (
    <section aria-label="Resumo das recorrências" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
        <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => onAlternarFiltro("ALL")}
              aria-pressed={filtroAtivo === "ALL"}
              title={filtroAtivo !== "ALL" ? "Mostrar todas as recorrências" : "Balanço fixo mensal"}
              className={cn(
                "-mx-2 -my-1 cursor-pointer rounded-xl px-2 py-1 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroAtivo !== "ALL" && "hover:bg-elevated/70"
              )}
            >
              <p className="label text-muted-foreground">Balanço fixo mensal</p>
              <Valor
                valor={summary?.monthly_balance ?? "0.00"}
                direcao={balancoCentavos > 0 ? "entrada" : balancoCentavos < 0 ? "saida" : "neutro"}
                tamanho="l"
                className="mt-1 block text-2xl sm:text-3xl"
              />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-mono text-xs">
                {activeCount} {activeCount === 1 ? "ativa" : "ativas"}
              </Badge>
              {pausedCount > 0 && (
                <Badge variant="outline" className="gap-1 font-mono text-xs text-muted-foreground">
                  <PauseCircle className="h-3 w-3" aria-hidden="true" />
                  {pausedCount} {pausedCount === 1 ? "pausada" : "pausadas"}
                </Badge>
              )}
              {pendingCount > 0 && (
                <Badge variant="warning" className="gap-1 text-xs">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {pendingCount} {pendingCount === 1 ? "pendente gerado" : "pendentes gerados"}
                </Badge>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onAlternarFiltro(filtroAtivo === "INCOME" ? "ALL" : "INCOME")}
              aria-pressed={filtroAtivo === "INCOME"}
              className={cn(
                "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroAtivo === "INCOME"
                  ? "border-gold-line bg-elevated"
                  : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="label text-muted-foreground">Entradas fixas</p>
                <span className="font-mono text-[11px] text-muted-foreground">{incomeCount}</span>
              </div>
              <Valor
                valor={summary?.monthly_income ?? "0.00"}
                direcao={entradasCentavos > 0 ? "entrada" : "neutro"}
                className="mt-1 block text-base font-semibold"
              />
            </button>

            <button
              type="button"
              onClick={() => onAlternarFiltro(filtroAtivo === "EXPENSE" ? "ALL" : "EXPENSE")}
              aria-pressed={filtroAtivo === "EXPENSE"}
              className={cn(
                "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroAtivo === "EXPENSE"
                  ? "border-gold-line bg-elevated"
                  : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="label text-muted-foreground">Saídas fixas</p>
                <span className="font-mono text-[11px] text-muted-foreground">{expenseCount}</span>
              </div>
              <Valor
                valor={summary?.monthly_expense ?? "0.00"}
                direcao={saidasCentavos > 0 ? "saida" : "neutro"}
                className="mt-1 block text-base font-semibold"
              />
            </button>

            <Link
              href="/transacoes?status=PENDING&is_recurring=true"
              className="block rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors duration-fast hover:border-border-strong hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="label text-muted-foreground">Pendentes gerados</p>
                <span className="font-mono text-[11px] text-muted-foreground">{pendingCount}</span>
              </div>
              <Valor
                valor={summary?.pending_occurrences_amount ?? "0.00"}
                direcao="neutro"
                className="mt-1 block text-base font-semibold"
              />
            </Link>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border border-border-subtle bg-surface lg:col-span-4">
        <CardContent className="flex h-full items-center gap-3.5 p-5">
          <div className="shrink-0">
            <Zimi estado={leituraZimi.estado} tamanho={60} interativo ignorarPreferencia />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-sm font-semibold text-foreground">{leituraZimi.titulo}</p>
            <p className="text-xs leading-relaxed text-fg-secondary">{leituraZimi.fala}</p>
            {leituraZimi.acao && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={leituraZimi.acao.onClick}
                className="mt-1 h-7 cursor-pointer px-2.5 text-xs"
              >
                {leituraZimi.acao.rotulo}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
