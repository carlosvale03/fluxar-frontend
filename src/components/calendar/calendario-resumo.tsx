"use client"

import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { Clock } from "lucide-react"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import type { FiltroCalendario } from "@/components/calendar/calendario-utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { lerData, nomeDoMes } from "@/lib/datas"
import { deCentavos, formatarMoeda } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"

interface CalendarioResumoProps {
  month: number
  entradasCentavos: number
  saidasCentavos: number
  balancoCentavos: number
  diasComEntrada: number
  diasComSaida: number
  diasComMovimento: number
  pendenciasMesQtd: number
  pendenciasMesCentavos: number
  diaPico: { date: string; netCentavos: number } | null
  filtroAtivo: FiltroCalendario
  carregando: boolean
  onAlternarFiltro: (filtro: FiltroCalendario) => void
  onSelecionarDia: (dateStr: string) => void
  onLancar: () => void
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

export function CalendarioResumo({
  month,
  entradasCentavos,
  saidasCentavos,
  balancoCentavos,
  diasComEntrada,
  diasComSaida,
  diasComMovimento,
  pendenciasMesQtd,
  pendenciasMesCentavos,
  diaPico,
  filtroAtivo,
  carregando,
  onAlternarFiltro,
  onSelecionarDia,
  onLancar,
}: CalendarioResumoProps) {
  if (carregando) {
    return (
      <section aria-label="Resumo do mês" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
          <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-8 w-44" />
              </div>
              <Skeleton className="h-5 w-28 rounded-full" />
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

  const semMovimentacao = entradasCentavos === 0 && saidasCentavos === 0 && pendenciasMesQtd === 0
  const mesPorExtenso = nomeDoMes(month)

  const leituraZimi: LeituraZimi = (() => {
    if (semMovimentacao) {
      return {
        estado: "boas-vindas",
        titulo: "Mês sem movimentações",
        fala: `Escolha qualquer dia de ${mesPorExtenso} na grade para registrar entradas ou saídas.`,
        acao: {
          rotulo: "Registrar lançamento",
          onClick: onLancar,
        },
      }
    }

    if (saidasCentavos > entradasCentavos) {
      return {
        estado: "desvio",
        titulo: "Saídas acima das entradas",
        fala: `As saídas superam as entradas em ${formatarMoeda(deCentavos(saidasCentavos - entradasCentavos))} em ${mesPorExtenso}.`,
        acao: {
          rotulo: filtroAtivo === "expenses" ? "Ver todos os dias" : "Filtrar saídas",
          onClick: () => onAlternarFiltro(filtroAtivo === "expenses" ? "all" : "expenses"),
        },
      }
    }

    if (pendenciasMesQtd > 0) {
      return {
        estado: "analisando",
        titulo:
          pendenciasMesQtd === 1
            ? "1 lançamento pendente no mês"
            : `${pendenciasMesQtd} lançamentos pendentes no mês`,
        fala: `Há ${formatarMoeda(deCentavos(pendenciasMesCentavos))} aguardando confirmação. Selecione o dia marcado para efetivar.`,
      }
    }

    if (balancoCentavos > 0) {
      return {
        estado: "no-rumo",
        titulo: "Mês no rumo",
        fala: `Saldo positivo de ${formatarMoeda(deCentavos(balancoCentavos))} e nenhuma pendência aberta em ${mesPorExtenso}.`,
      }
    }

    return {
      estado: "no-rumo",
      titulo: "Mês equilibrado",
      fala: `Entradas e saídas fecham empatadas em ${mesPorExtenso}, sem pendências abertas.`,
    }
  })()

  return (
    <section aria-label="Resumo do mês" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
        <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => onAlternarFiltro("all")}
              aria-pressed={filtroAtivo === "all"}
              title={filtroAtivo !== "all" ? "Mostrar todos os dias do mês" : "Balanço do mês"}
              className={cn(
                "-mx-2 -my-1 cursor-pointer rounded-xl px-2 py-1 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroAtivo !== "all" && "hover:bg-elevated/70"
              )}
            >
              <p className="label text-muted-foreground">Balanço do mês</p>
              <Valor
                valor={deCentavos(balancoCentavos)}
                direcao={balancoCentavos > 0 ? "entrada" : balancoCentavos < 0 ? "saida" : "neutro"}
                tamanho="l"
                className="mt-1 block text-2xl sm:text-3xl"
              />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-mono text-xs">
                {diasComMovimento} {diasComMovimento === 1 ? "dia ativo" : "dias ativos"}
              </Badge>
              {pendenciasMesQtd > 0 && (
                <Badge variant="warning" className="gap-1 text-xs">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {pendenciasMesQtd} {pendenciasMesQtd === 1 ? "pendente" : "pendentes"}
                </Badge>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onAlternarFiltro(filtroAtivo === "incomes" ? "all" : "incomes")}
              aria-pressed={filtroAtivo === "incomes"}
              className={cn(
                "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroAtivo === "incomes"
                  ? "border-gold-line bg-elevated"
                  : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="label text-muted-foreground">Entradas previstas</p>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {diasComEntrada} {diasComEntrada === 1 ? "dia" : "dias"}
                </span>
              </div>
              <Valor
                valor={deCentavos(entradasCentavos)}
                direcao={entradasCentavos > 0 ? "entrada" : "neutro"}
                className="mt-1 block text-base font-semibold"
              />
            </button>

            <button
              type="button"
              onClick={() => onAlternarFiltro(filtroAtivo === "expenses" ? "all" : "expenses")}
              aria-pressed={filtroAtivo === "expenses"}
              className={cn(
                "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroAtivo === "expenses"
                  ? "border-gold-line bg-elevated"
                  : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="label text-muted-foreground">Saídas previstas</p>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {diasComSaida} {diasComSaida === 1 ? "dia" : "dias"}
                </span>
              </div>
              <Valor
                valor={deCentavos(saidasCentavos)}
                direcao={saidasCentavos > 0 ? "saida" : "neutro"}
                className="mt-1 block text-base font-semibold"
              />
            </button>

            {diaPico ? (
              <button
                type="button"
                onClick={() => onSelecionarDia(diaPico.date)}
                title={`Selecionar ${format(lerData(diaPico.date), "dd 'de' MMMM", { locale: ptBR })}`}
                className="cursor-pointer rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors duration-fast hover:border-border-strong hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="label text-muted-foreground">Dia mais intenso</p>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {format(lerData(diaPico.date), "dd/MM")}
                  </span>
                </div>
                <Valor
                  valor={deCentavos(diaPico.netCentavos)}
                  direcao={diaPico.netCentavos > 0 ? "entrada" : diaPico.netCentavos < 0 ? "saida" : "neutro"}
                  className="mt-1 block text-base font-semibold"
                />
              </button>
            ) : (
              <div className="rounded-xl border border-border-subtle bg-surface p-3">
                <p className="label text-muted-foreground">Dia mais intenso</p>
                <p className="mt-1 font-mono text-base font-semibold text-muted-foreground">—</p>
              </div>
            )}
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
                className="mt-1 h-7 px-2.5 text-xs"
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
