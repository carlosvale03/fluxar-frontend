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

export type FiltroRecorrente = "ALL" | "INCOME" | "EXPENSE" | "PENDING"

interface RecorrenteResumoProps {
  entradasCentavos: number
  saidasCentavos: number
  balancoCentavos: number
  pendentesCentavos: number
  entradasQtd: number
  saidasQtd: number
  pendentesQtd: number
  total: number
  paginaAtualQtd: number
  totalPaginas: number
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
  entradasCentavos,
  saidasCentavos,
  balancoCentavos,
  pendentesCentavos,
  entradasQtd,
  saidasQtd,
  pendentesQtd,
  total,
  paginaAtualQtd,
  totalPaginas,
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

  const temRecorrencias = paginaAtualQtd > 0 || total > 0

  const leituraZimi: LeituraZimi = (() => {
    if (!temRecorrencias) {
      return {
        estado: "boas-vindas",
        titulo: "Sem lançamentos recorrentes",
        fala: "Cadastre entradas ou despesas fixas, como salário e aluguel, para acompanhar os próximos vencimentos.",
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
        fala: `Nesta página, as saídas recorrentes ultrapassam as entradas em ${formatarMoeda(deCentavos(diferenca))}.`,
        acao: {
          rotulo: filtroAtivo === "EXPENSE" ? "Ver todas" : "Ver saídas fixas",
          onClick: () => onAlternarFiltro(filtroAtivo === "EXPENSE" ? "ALL" : "EXPENSE"),
        },
      }
    }

    if (pendentesQtd > 0) {
      return {
        estado: "analisando",
        titulo:
          pendentesQtd === 1
            ? "1 recorrência pendente"
            : `${pendentesQtd} recorrências pendentes`,
        fala: `Há ${formatarMoeda(deCentavos(pendentesCentavos))} aguardando efetivação nesta página.`,
        acao: {
          rotulo: filtroAtivo === "PENDING" ? "Ver todas" : "Filtrar pendentes",
          onClick: () => onAlternarFiltro(filtroAtivo === "PENDING" ? "ALL" : "PENDING"),
        },
      }
    }

    return {
      estado: "no-rumo",
      titulo: "Recorrências em dia",
      fala:
        entradasCentavos > 0
          ? `Saldo fixo positivo de ${formatarMoeda(deCentavos(balancoCentavos))} nesta página.`
          : "Compromissos recorrentes organizados para os próximos lançamentos.",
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
              title={filtroAtivo !== "ALL" ? "Mostrar todas as recorrências" : "Balanço fixo"}
              className={cn(
                "-mx-2 -my-1 cursor-pointer rounded-xl px-2 py-1 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroAtivo !== "ALL" && "hover:bg-elevated/70"
              )}
            >
              <p className="label text-muted-foreground">Balanço fixo</p>
              <Valor
                valor={deCentavos(balancoCentavos)}
                direcao={balancoCentavos > 0 ? "entrada" : balancoCentavos < 0 ? "saida" : "neutro"}
                tamanho="l"
                className="mt-1 block text-2xl sm:text-3xl"
              />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-mono text-xs">
                {total} {total === 1 ? "recorrência" : "recorrências"}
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
              onClick={() => onAlternarFiltro(filtroAtivo === "PENDING" ? "ALL" : "PENDING")}
              aria-pressed={filtroAtivo === "PENDING"}
              className={cn(
                "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                filtroAtivo === "PENDING"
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
