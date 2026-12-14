"use client"

import { Clock } from "lucide-react"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { deCentavos, formatarMoeda } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"

interface DiarioResumoProps {
  entradasCentavos: number
  saidasCentavos: number
  balancoCentavos: number
  pendentesCentavos: number
  entradasQtd: number
  saidasQtd: number
  pendentesQtd: number
  totalLancamentos: number
  paginaAtualQtd: number
  totalPaginas: number
  tipoFiltroAtivo: string
  somentePendentes: boolean
  filtrosAtivos: boolean
  carregando: boolean
  onAlternarTipo: (tipo: "INCOME" | "EXPENSE" | "ALL") => void
  onAlternarPendentes: () => void
  onLimparTipoEStatus: () => void
  onNovoLancamento: () => void
  onLimparFiltros: () => void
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

export function DiarioResumo({
  entradasCentavos,
  saidasCentavos,
  balancoCentavos,
  pendentesCentavos,
  entradasQtd,
  saidasQtd,
  pendentesQtd,
  totalLancamentos,
  paginaAtualQtd,
  totalPaginas,
  tipoFiltroAtivo,
  somentePendentes,
  filtrosAtivos,
  carregando,
  onAlternarTipo,
  onAlternarPendentes,
  onLimparTipoEStatus,
  onNovoLancamento,
  onLimparFiltros,
}: DiarioResumoProps) {
  if (carregando) {
    return (
      <section aria-label="Resumo do período" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
          <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-28" />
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

  const temMovimentacoes = paginaAtualQtd > 0 || totalLancamentos > 0
  const filtroRapidoAtivo = tipoFiltroAtivo !== "ALL" || somentePendentes

  const leituraZimi: LeituraZimi = (() => {
    if (!temMovimentacoes && filtrosAtivos) {
      return {
        estado: "analisando",
        titulo: "Nada com estes filtros",
        fala: "Nenhum lançamento encontrado para a combinação atual. Limpe os filtros para ver todo o período.",
        acao: {
          rotulo: "Limpar filtros",
          onClick: onLimparFiltros,
        },
      }
    }

    if (!temMovimentacoes) {
      return {
        estado: "boas-vindas",
        titulo: "Período sem movimentações",
        fala: "Registre entradas ou saídas, ou importe um extrato, para acompanhar o fluxo deste período.",
        acao: {
          rotulo: "Registrar saída",
          onClick: onNovoLancamento,
        },
      }
    }

    if (pendentesQtd > 0) {
      return {
        estado: "analisando",
        titulo:
          pendentesQtd === 1
            ? "1 lançamento pendente"
            : `${pendentesQtd} lançamentos pendentes`,
        fala: `Há ${formatarMoeda(deCentavos(pendentesCentavos))} aguardando efetivação neste recorte. Confira e confirme quando cair na conta.`,
        acao: {
          rotulo: somentePendentes ? "Ver todos" : "Filtrar pendentes",
          onClick: onAlternarPendentes,
        },
      }
    }

    if (saidasCentavos > entradasCentavos) {
      return {
        estado: "desvio",
        titulo: "Saídas superando entradas",
        fala: `As saídas ultrapassam as entradas em ${formatarMoeda(deCentavos(saidasCentavos - entradasCentavos))} neste recorte.`,
        acao: {
          rotulo: tipoFiltroAtivo === "EXPENSE" ? "Ver período completo" : "Ver saídas",
          onClick: () => onAlternarTipo(tipoFiltroAtivo === "EXPENSE" ? "ALL" : "EXPENSE"),
        },
      }
    }

    if (balancoCentavos > 0) {
      return {
        estado: "no-rumo",
        titulo: "Período organizado",
        fala: `Saldo positivo de ${formatarMoeda(deCentavos(balancoCentavos))} e nenhum lançamento pendente neste recorte.`,
      }
    }

    return {
      estado: "no-rumo",
      titulo: "Período em equilíbrio",
      fala: "Movimentações efetivadas e sem pendências abertas neste recorte.",
    }
  })()

  return (
    <section aria-label="Resumo do período" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
        <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <button
              type="button"
              onClick={onLimparTipoEStatus}
              aria-pressed={!filtroRapidoAtivo}
              title={
                filtroRapidoAtivo
                  ? "Voltar para todos os lançamentos do período"
                  : "Balanço do período"
              }
              className={cn(
                "-mx-2 -my-1 cursor-pointer rounded-xl px-2 py-1 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroRapidoAtivo && "hover:bg-elevated/70"
              )}
            >
              <p className="label text-muted-foreground">Balanço do período</p>
              <Valor
                valor={deCentavos(balancoCentavos)}
                direcao={balancoCentavos > 0 ? "entrada" : balancoCentavos < 0 ? "saida" : "neutro"}
                tamanho="l"
                className="mt-1 block text-2xl sm:text-3xl"
              />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-mono text-xs">
                {totalLancamentos} {totalLancamentos === 1 ? "lançamento" : "lançamentos"}
              </Badge>
              {totalPaginas > 1 && (
                <Badge variant="outline" className="font-mono text-xs text-muted-foreground">
                  Página com {paginaAtualQtd}
                </Badge>
              )}
              {pendentesQtd > 0 && (
                <Badge variant="warning" className="gap-1 text-xs">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {pendentesQtd} {pendentesQtd === 1 ? "pendente" : "pendentes"}
                </Badge>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onAlternarTipo(tipoFiltroAtivo === "INCOME" ? "ALL" : "INCOME")}
              aria-pressed={tipoFiltroAtivo === "INCOME"}
              className={cn(
                "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tipoFiltroAtivo === "INCOME"
                  ? "border-gold-line bg-elevated"
                  : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="label text-muted-foreground">Entradas</p>
                <span className="font-mono text-[11px] text-muted-foreground">{entradasQtd}</span>
              </div>
              <Valor
                valor={deCentavos(entradasCentavos)}
                direcao={entradasCentavos > 0 ? "entrada" : "neutro"}
                className="mt-1 block text-base font-semibold"
              />
            </button>

            <button
              type="button"
              onClick={() => onAlternarTipo(tipoFiltroAtivo === "EXPENSE" ? "ALL" : "EXPENSE")}
              aria-pressed={tipoFiltroAtivo === "EXPENSE"}
              className={cn(
                "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tipoFiltroAtivo === "EXPENSE"
                  ? "border-gold-line bg-elevated"
                  : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="label text-muted-foreground">Saídas</p>
                <span className="font-mono text-[11px] text-muted-foreground">{saidasQtd}</span>
              </div>
              <Valor
                valor={deCentavos(saidasCentavos)}
                direcao={saidasCentavos > 0 ? "saida" : "neutro"}
                className="mt-1 block text-base font-semibold"
              />
            </button>

            <button
              type="button"
              onClick={onAlternarPendentes}
              aria-pressed={somentePendentes}
              className={cn(
                "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                somentePendentes
                  ? "border-gold-line bg-elevated"
                  : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="label text-muted-foreground">Pendentes</p>
                <span className="font-mono text-[11px] text-muted-foreground">{pendentesQtd}</span>
              </div>
              <Valor
                valor={deCentavos(pendentesCentavos)}
                direcao="neutro"
                className="mt-1 block text-base font-semibold"
              />
            </button>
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
