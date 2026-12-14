"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, ArrowUpRight, Link2 } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HelpInfo } from "@/components/ui/help-info"
import { Skeleton } from "@/components/ui/skeleton"
import { ErroDoBloco } from "@/components/reports/erro-do-bloco"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { buscarGastosPuxados } from "@/services/vinculos"
import type { GastosPuxadosReport, GrupoDeGastosPuxados } from "@/types/reports"

export const TITULO_GASTOS_PUXADOS = "Gastos puxados"
export const SEM_GASTOS_PUXADOS = "Nenhum gasto vinculado no período."

interface GastosPuxadosProps {
  // Período dos gráficos simples da tela Cartas
  period: string
  className?: string
}

function linkGrupoPuxados(grupo: GrupoDeGastosPuxados, periodo?: { start_date: string; end_date: string }) {
  const params = new URLSearchParams()
  params.append("linked", "true")
  params.append("categoryId", grupo.category_id ?? "sem_categoria")
  if (periodo?.start_date) params.append("startDate", periodo.start_date)
  if (periodo?.end_date) params.append("endDate", periodo.end_date)
  params.append("date_basis", "report_date")
  return `/transacoes?${params.toString()}`
}

// VINCULO-36 e VINCULO-37: para cada categoria das principais, o total puxado
// e a divisão por categoria, como "Lazer puxou R$ 180,00 de Transporte". A
// tela monta este bloco dentro de RecursoBloqueado chave="vinculos": travado,
// a rota nem é chamada (VINCULO-20).
export function GastosPuxados({ period, className }: GastosPuxadosProps) {
  const [relatorio, setRelatorio] = useState<GastosPuxadosReport | null>(null)
  const [erro, setErro] = useState(false)

  // "Tentar de novo" pede uma nova busca
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let valida = true
    buscarGastosPuxados(period).then(
      (dados) => {
        if (!valida) return
        setRelatorio(dados)
        setErro(false)
      },
      (error) => {
        if (!valida) return
        setErro(true)
        tratarErro(error, { mensagemPadrao: "Não foi possível carregar os gastos puxados." })
      },
    )
    // A resposta de um período antigo é descartada
    return () => {
      valida = false
    }
  }, [period, tentativa])

  const tentarDeNovo = () => {
    setErro(false)
    setRelatorio(null)
    setTentativa((n) => n + 1)
  }

  if (erro) return <ErroDoBloco titulo={TITULO_GASTOS_PUXADOS} onTentarDeNovo={tentarDeNovo} className={className} />

  const grupos = relatorio?.groups ?? null
  const totalPuxadoCentavos = paraCentavos(relatorio?.total_pulled ?? "0")
  const totalDespesaCentavos = paraCentavos(relatorio?.period_total_expense ?? "0")
  const pctSobrePeriodo =
    totalDespesaCentavos > 0 && totalPuxadoCentavos > 0
      ? Math.round((totalPuxadoCentavos / totalDespesaCentavos) * 100)
      : null

  return (
    <section aria-label={TITULO_GASTOS_PUXADOS} className={className}>
      <Card className="h-full">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-0">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <h3>{TITULO_GASTOS_PUXADOS}</h3>
              <HelpInfo topic="LINKED_EXPENSES" />
            </CardTitle>
            <CardDescription>Quanto cada categoria puxou de gastos em outras</CardDescription>
          </div>
          {grupos && grupos.length > 0 && totalPuxadoCentavos > 0 && (
            <Link
              href={`/transacoes?linked=true${relatorio?.period?.start_date ? `&startDate=${relatorio.period.start_date}&endDate=${relatorio.period.end_date}` : ""}&date_basis=report_date`}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-elevated/60 px-3 py-1.5 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:bg-elevated hover:text-foreground"
            >
              <span>
                Total puxado: <strong className="font-mono text-foreground">{formatarMoeda(relatorio?.total_pulled)}</strong>
                {pctSobrePeriodo !== null ? ` (${pctSobrePeriodo}% das saídas)` : ""}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          {grupos === null ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-busy="true">
              <Skeleton className="h-[140px] w-full" />
              <Skeleton className="h-[140px] w-full" />
            </div>
          ) : grupos.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <div className="space-y-1">
                <h4 className="text-sm font-semibold">{SEM_GASTOS_PUXADOS}</h4>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Vincule um lançamento a outro para ver quanto cada categoria puxou de outras.
                </p>
              </div>
              <Link
                href="/transacoes"
                className="inline-flex items-center gap-1 text-sm font-medium text-fg-secondary transition-colors duration-fast hover:text-foreground"
              >
                Abrir o Diário de Bordo <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {grupos.map((grupo) => {
                const principaisCentavos = paraCentavos(grupo.principals_total ?? "0")
                const grupoCentavos = paraCentavos(grupo.total)
                const multiplicadorPct =
                  principaisCentavos > 0 ? Math.round((grupoCentavos / principaisCentavos) * 100) : null
                return (
                  <li
                    key={grupo.category_id ?? "sem-categoria"}
                    className="space-y-3 rounded-md border border-border p-4 transition-colors duration-fast hover:border-border-strong"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={linkGrupoPuxados(grupo, relatorio?.period)}
                        className="group min-w-0 flex-1 space-y-0.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: grupo.color }} />
                          <h4 className="truncate text-sm font-semibold group-hover:underline">{grupo.category_name}</h4>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                        </div>
                        {grupo.principals_total && (
                          <p className="text-xs text-muted-foreground">
                            Principais: <span className="font-mono">{formatarMoeda(grupo.principals_total)}</span>
                            {typeof grupo.dependents_count === "number"
                              ? ` · ${grupo.dependents_count} ${grupo.dependents_count === 1 ? "puxado" : "puxados"}`
                              : ""}
                            {multiplicadorPct !== null ? ` (+${multiplicadorPct}%)` : ""}
                          </p>
                        )}
                      </Link>
                      <span className="value-m shrink-0 text-muted-foreground">
                        {formatarMoeda(grupo.total)} puxados
                      </span>
                    </div>
                    <ul className="space-y-1.5">
                      {grupo.pulled.map((puxado) => {
                        const mesmaCategoria =
                          grupo.category_id !== null &&
                          puxado.category_id !== null &&
                          grupo.category_id === puxado.category_id
                        return (
                          <li
                            key={puxado.category_id ?? "sem-categoria"}
                            className="flex items-center gap-2 text-sm text-fg-secondary"
                          >
                            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: puxado.color }} />
                            <span>
                              {mesmaCategoria ? (
                                <>
                                  {grupo.category_name} puxou{" "}
                                  <strong className="value-m font-medium text-foreground">{formatarMoeda(puxado.amount)}</strong>{" "}
                                  extras na própria categoria
                                </>
                              ) : (
                                <>
                                  {grupo.category_name} puxou{" "}
                                  <strong className="value-m font-medium text-foreground">{formatarMoeda(puxado.amount)}</strong>{" "}
                                  de {puxado.category_name}
                                </>
                              )}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
