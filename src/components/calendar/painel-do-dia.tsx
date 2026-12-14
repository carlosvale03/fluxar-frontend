"use client"

import type { RefObject } from "react"
import Link from "next/link"
import { format, isToday } from "date-fns"
import { ptBR } from "date-fns/locale"
import { ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, CalendarX2, Check, Clock, CreditCard, Loader2, Plus, RotateCw } from "lucide-react"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { contraparteTransferencia } from "@/components/transactions/conta-do-lancamento"
import { capitalizar } from "@/components/calendar/calendario-utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { paraApi } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import type { CalendarDayReport } from "@/types/reports"
import type { Transaction } from "@/types/transactions"

interface PainelDoDiaProps {
  selectedDate: Date
  dayData?: CalendarDayReport
  transacoes: Transaction[]
  carregando: boolean
  erro: string | null
  efetivandoId: string | null
  tituloRef?: RefObject<HTMLHeadingElement | null>
  className?: string
  onTentarDeNovo: () => void
  onEfetivar: (txId: string) => void
  onLancarNoDia: (date: Date) => void
}

export function PainelDoDia({
  selectedDate,
  dayData,
  transacoes,
  carregando,
  erro,
  efetivandoId,
  tituloRef,
  className,
  onTentarDeNovo,
  onEfetivar,
  onLancarNoDia,
}: PainelDoDiaProps) {
  const diaApi = paraApi(selectedDate)
  const ehHoje = isToday(selectedDate)
  const tituloPorExtenso = capitalizar(format(selectedDate, "EEEE, d 'de' MMMM", { locale: ptBR }))

  const entradasCentavos = dayData ? paraCentavos(dayData.total_incomes) : 0
  const saidasCentavos = dayData ? paraCentavos(dayData.total_expenses) : 0

  const pendentes = transacoes.filter((tx) => tx.status === "PENDING")
  const totalPendentesCentavos = pendentes.reduce((acc, tx) => acc + paraCentavos(tx.amount), 0)

  return (
    <section
      aria-labelledby="painel-do-dia-titulo"
      aria-busy={carregando}
      className={cn(
        "min-w-0 rounded-2xl border border-border/70 bg-card/90 p-5",
        className
      )}
    >
      {/* Cabeçalho da data por extenso */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id="painel-do-dia-titulo"
              ref={tituloRef}
              tabIndex={-1}
              className="display-s text-foreground outline-none focus-visible:underline"
            >
              {tituloPorExtenso}
            </h3>
            {ehHoje && (
              <Badge variant="default" className="text-[10px]">
                Hoje
              </Badge>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {carregando
              ? "Buscando lançamentos do dia…"
              : transacoes.length === 0
                ? "Nenhum lançamento registrado neste dia"
                : `${transacoes.length} ${transacoes.length === 1 ? "lançamento no dia" : "lançamentos no dia"}`}
          </p>
        </div>

        {pendentes.length > 0 && (
          <Badge variant="warning" className="shrink-0 gap-1 text-[11px]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {pendentes.length} {pendentes.length === 1 ? "pendente" : "pendentes"}
          </Badge>
        )}
      </div>

      {/* Totais do dia */}
      <dl className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-border-subtle bg-surface p-2.5">
          <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Entradas</dt>
          <dd className="mt-1">
            <Valor
              valor={dayData?.total_incomes ?? "0.00"}
              direcao={entradasCentavos > 0 ? "entrada" : "neutro"}
              className="block truncate text-xs font-semibold sm:text-sm"
            />
          </dd>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-2.5">
          <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Saídas</dt>
          <dd className="mt-1">
            <Valor
              valor={dayData?.total_expenses ?? "0.00"}
              direcao={saidasCentavos > 0 ? "saida" : "neutro"}
              className="block truncate text-xs font-semibold sm:text-sm"
            />
          </dd>
        </div>
        <div className="rounded-xl border border-border-subtle bg-surface p-2.5">
          <dt className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">Saldo</dt>
          <dd className="mt-1">
            <Valor
              valor={dayData?.net_amount ?? "0.00"}
              className="block truncate text-xs font-semibold sm:text-sm"
            />
          </dd>
        </div>
      </dl>

      {pendentes.length > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-r-lg border border-border border-l-[3px] border-l-warn bg-surface px-3 py-2 text-xs text-fg-secondary">
          <Clock className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
          <span>
            {formatarMoeda(deCentavos(totalPendentesCentavos))} em pendências aguardando confirmação neste dia.
          </span>
        </div>
      )}

      {/* Ações do dia */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" className="h-9 flex-1 sm:flex-none" onClick={() => onLancarNoDia(selectedDate)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Lançar neste dia
        </Button>
        <Button asChild variant="outline" size="sm" className="h-9">
          <Link href={`/transacoes?startDate=${diaApi}&endDate=${diaApi}`}>
            Ver no Diário
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {/* Lista de movimentações do dia */}
      <div className="mt-4 border-t border-border-subtle pt-3">
        {carregando ? (
          <div className="space-y-2 py-1" aria-label="Carregando lançamentos do dia">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-14 w-full rounded-xl" />
          </div>
        ) : erro ? (
          <div role="alert" className="space-y-2.5 rounded-xl border border-outflow/30 bg-outflow/5 p-3 text-xs text-outflow">
            <p>{erro}</p>
            <Button type="button" variant="outline" size="sm" onClick={onTentarDeNovo} className="h-8 text-xs">
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Tentar de novo
            </Button>
          </div>
        ) : transacoes.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border-strong bg-surface/60 px-4 py-8 text-center">
            <CalendarX2 className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              Nenhum lançamento em {format(selectedDate, "dd/MM/yyyy")}.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle" aria-label={`Lançamentos de ${format(selectedDate, "dd/MM/yyyy")}`}>
            {transacoes.map((tx) => {
              const ehEntrada = tx.type === "INCOME" || tx.type === "TRANSFER_IN"
              const ehTransferencia =
                tx.type === "TRANSFER" || tx.type === "TRANSFER_OUT" || tx.type === "TRANSFER_IN"
              const pendente = tx.status === "PENDING"
              const ehCartao =
                !tx.account &&
                !tx.account_detail &&
                Boolean(
                  tx.credit_card ||
                    tx.credit_card_detail ||
                    tx.type === "CREDIT_CARD" ||
                    tx.type === "CREDIT_CARD_EXPENSE"
                )
              const origem = ehCartao
                ? (tx.credit_card_detail?.name ?? "Cartão")
                : (tx.account_detail?.name ?? tx.credit_card_detail?.name)
              const instituicao = resolverInstituicao(tx.account_detail?.institution, origem)

              const contraparte = contraparteTransferencia(tx, origem)
              const IconeContraparte =
                contraparte?.direcao === "out"
                  ? ArrowRight
                  : contraparte?.direcao === "in"
                    ? ArrowLeft
                    : ArrowLeftRight

              return (
                <li key={tx.id} className="py-2.5 first:pt-1 last:pb-0">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <div className="mt-0.5 shrink-0">
                        {ehCartao && !instituicao ? (
                          <span
                            aria-hidden="true"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-elevated text-fg-secondary"
                          >
                            <CreditCard className="h-4 w-4" />
                          </span>
                        ) : (
                          <LogoInstituicao
                            instituicao={instituicao}
                            corFallback={(tx.account_detail?.color || tx.credit_card_detail?.color) ?? undefined}
                            tipoConta={tx.account_detail?.type}
                            tamanho="sm"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-foreground">{tx.description}</span>
                          {pendente && (
                            <Badge variant="warning" className="text-[10px]">
                              Pendente
                            </Badge>
                          )}
                        </div>
                        {(tx.category_detail?.name || origem || contraparte) && (
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                            {(tx.category_detail?.name || origem) && (
                              <span className="truncate">
                                {[tx.category_detail?.name, origem].filter(Boolean).join(" · ")}
                              </span>
                            )}
                            {contraparte && (
                              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                                {(tx.category_detail?.name || origem) && <span aria-hidden="true">·</span>}
                                <IconeContraparte className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">
                                  {contraparte.rotulo} {contraparte.nome}
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Valor
                        valor={tx.amount}
                        direcao={ehEntrada ? "entrada" : ehTransferencia ? "transferencia" : "saida"}
                        className="text-sm font-semibold"
                      />
                      {pendente && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={efetivandoId === tx.id}
                          onClick={() => onEfetivar(tx.id)}
                          className="h-7 gap-1 px-2 text-[11px]"
                        >
                          {efetivandoId === tx.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="h-3 w-3" aria-hidden="true" />
                          )}
                          {efetivandoId === tx.id ? "Salvando..." : "Efetivar"}
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
