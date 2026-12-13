"use client"

import { AlertTriangle, ArrowRight, CheckCircle2, Layers, Split, Wallet } from "lucide-react"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { ETAPAS_DO_FLUXO, ID_DE_A_DISTRIBUIR, aDividir, entradasConfirmadas, irParaEtapa } from "@/components/salario/IndicadorDeEtapas"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { nomeDoMes } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import type { MesDoPlano, ParteDoPlano, PlanoDoMes, ReferenciasDoSalario } from "@/types/salario"

interface QuadroDoMesProps {
  temPlano: boolean | null
  partesDoPlano?: ParteDoPlano[]
  planoDoMes: PlanoDoMes | null
  mes: MesDoPlano
  referencias: ReferenciasDoSalario | null
  onDividir: (entradaId: string) => void
  onConfirmarEntradas: () => void
}

interface LeituraZimiPartilha {
  estado: ZimiEstado
  titulo: string
  fala: string
  acao?: {
    rotulo: string
    onClick: () => void
  } | null
}

// Resumo consolidado do mês da Partilha + Zimi contextual no estilo de /contas.
// Sem headings (h1/h2) e sem <aside> para preservar a hierarquia e os
// seletores de acessibilidade da página.
export function QuadroDoMes({
  temPlano,
  partesDoPlano = [],
  planoDoMes,
  mes,
  referencias,
  onDividir,
  onConfirmarEntradas,
}: QuadroDoMesProps) {
  if (temPlano === null) {
    return (
      <section aria-label="Quadro da partilha" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Skeleton className="h-44 w-full rounded-2xl lg:col-span-8" />
        <Skeleton className="h-44 w-full rounded-2xl lg:col-span-4" />
      </section>
    )
  }

  const nomeMes = nomeDoMes(mes.month)
  const comMes = temPlano && planoDoMes?.has_plan ? planoDoMes : null
  const potes = comMes?.parts ?? []
  const quantidadePotes = comMes ? potes.length : partesDoPlano.length
  const totalEntradasCentavos = comMes?.total ? paraCentavos(comMes.total) : null
  const totalPotesCentavos = potes.reduce((soma, p) => soma + (p.amount !== null ? paraCentavos(p.amount) : 0), 0)
  const previstoPotesCentavos = potes.reduce((soma, p) => soma + paraCentavos(p.forecast_total), 0)
  const livreCentavos = totalEntradasCentavos !== null ? totalEntradasCentavos - previstoPotesCentavos : null

  const aDistribuirLista = comMes?.to_distribute ?? []
  const aDistribuirQtd = aDistribuirLista.length
  const aDistribuirCentavos = aDistribuirLista.reduce((soma, c) => soma + paraCentavos(c.forecast), 0)

  const entradas = comMes?.incomes ?? []
  const entradasPendentes = entradas.filter(aDividir)
  const potesAcima = potes.filter((p) => p.excess !== null && paraCentavos(p.excess) > 0)
  const confirmadas = comMes ? entradasConfirmadas(comMes) : false

  const leituraZimi = ((): LeituraZimiPartilha => {
    if (!temPlano) {
      return {
        estado: "boas-vindas",
        titulo: "Plano de partilha pendente",
        fala: "Escolha um modelo na etapa 1 para definir seus potes e dividir o salário.",
        acao: {
          rotulo: "Escolher no plano",
          onClick: () => irParaEtapa(ETAPAS_DO_FLUXO[0].id),
        },
      }
    }

    if (!comMes) {
      return {
        estado: "analisando",
        titulo: `Partilha de ${nomeMes}`,
        fala: "Confira as entradas e os potes deste mês para acompanhar o plano.",
        acao: null,
      }
    }

    if (potesAcima.length > 0) {
      const nomes = potesAcima
        .slice(0, 2)
        .map((p) => p.name)
        .join(", ")
      const extra = potesAcima.length > 2 ? ` e mais ${potesAcima.length - 2}` : ""
      return {
        estado: "desvio",
        titulo:
          potesAcima.length === 1
            ? "1 pote acima do planejado"
            : `${potesAcima.length} potes acima do planejado`,
        fala: `O previsto em ${nomes}${extra} passa do valor separado. Ajuste as categorias ou o limite.`,
        acao: {
          rotulo: "Ver potes",
          onClick: () => irParaEtapa(ETAPAS_DO_FLUXO[2].id),
        },
      }
    }

    if (totalEntradasCentavos === null) {
      return {
        estado: "analisando",
        titulo: `Sem entradas em ${nomeMes}`,
        fala: "Escolha as receitas do mês ou informe um valor esperado para calcular os potes.",
        acao: {
          rotulo: "Ir para Entradas",
          onClick: () => irParaEtapa(ETAPAS_DO_FLUXO[1].id),
        },
      }
    }

    if (!confirmadas && comMes.editable) {
      return {
        estado: "analisando",
        titulo: "Entradas sugeridas",
        fala: "Confirme as receitas que compõem o salário deste mês para seguir com a divisão.",
        acao: {
          rotulo: "Confirmar entradas",
          onClick: onConfirmarEntradas,
        },
      }
    }

    if (aDistribuirQtd > 0 && comMes.editable) {
      return {
        estado: "analisando",
        titulo:
          aDistribuirQtd === 1
            ? "1 categoria a distribuir"
            : `${aDistribuirQtd} categorias a distribuir`,
        fala: "Vincule as categorias pendentes para que o previsto delas entre nos potes do mês.",
        acao: {
          rotulo: "Distribuir categorias",
          onClick: () => irParaEtapa(ID_DE_A_DISTRIBUIR),
        },
      }
    }

    if (entradasPendentes.length > 0) {
      return {
        estado: "analisando",
        titulo:
          entradasPendentes.length === 1
            ? "1 receita aguardando divisão"
            : `${entradasPendentes.length} receitas aguardando divisão`,
        fala: "O valor já entrou na conta. Reparta entre as contas de cada pote na etapa 4.",
        acao: comMes.applied
          ? {
              rotulo: "Dividir agora",
              onClick: () => onDividir(entradasPendentes[0].id),
            }
          : {
              rotulo: "Ir para Aplicação",
              onClick: () => irParaEtapa(ETAPAS_DO_FLUXO[3].id),
            },
      }
    }

    return {
      estado: "no-rumo",
      titulo: "Mês equilibrado",
      fala: comMes.applied
        ? "Todos os potes cabem no orçamento e a partilha do mês está em dia."
        : "Todos os potes cabem no planejado. Aplique nas Rotas para fechar o planejamento.",
      acao: null,
    }
  })()

  const mediaSalario =
    referencias?.history.salary_average && paraCentavos(referencias.history.salary_average) > 0
      ? referencias.history.salary_average
      : null

  return (
    <section aria-label="Quadro da partilha" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
        <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="label text-muted-foreground">Quadro de {nomeMes}</p>
              {!temPlano ? (
                <p className="mt-1 text-xl font-semibold text-foreground sm:text-2xl">
                  Defina o plano para iniciar a partilha
                </p>
              ) : totalEntradasCentavos !== null ? (
                <Valor
                  valor={deCentavos(totalEntradasCentavos)}
                  direcao="entrada"
                  tamanho="l"
                  className="mt-1 block text-2xl sm:text-3xl"
                />
              ) : (
                <p className="mt-1 text-xl font-semibold text-foreground sm:text-2xl">
                  Sem entradas definidas
                </p>
              )}
              {mediaSalario && !comMes?.total && (
                <p className="mt-1 text-xs text-fg-secondary tabular-nums">
                  Média histórica: {formatarMoeda(mediaSalario)}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!temPlano ? (
                <Badge variant="secondary" className="font-mono text-xs">
                  Sem plano
                </Badge>
              ) : (
                <>
                  <Badge variant="secondary" className="font-mono text-xs">
                    {quantidadePotes} {quantidadePotes === 1 ? "pote" : "potes"}
                  </Badge>
                  {potesAcima.length > 0 ? (
                    <Badge variant="destructive" className="gap-1 text-xs">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      {potesAcima.length} acima do limite
                    </Badge>
                  ) : entradasPendentes.length > 0 ? (
                    <Badge variant="warning" className="gap-1 text-xs">
                      <Split className="h-3 w-3" aria-hidden="true" />
                      {entradasPendentes.length}{" "}
                      {entradasPendentes.length === 1 ? "a dividir" : "a dividir"}
                    </Badge>
                  ) : comMes?.applied ? (
                    <Badge variant="success" className="gap-1 text-xs">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Rotas aplicadas
                    </Badge>
                  ) : null}
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => irParaEtapa(ETAPAS_DO_FLUXO[1].id)}
              className="cursor-pointer rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors duration-fast hover:border-border-strong hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <p className="label text-muted-foreground">Entradas</p>
              {totalEntradasCentavos !== null ? (
                <Valor
                  valor={deCentavos(totalEntradasCentavos)}
                  direcao="entrada"
                  className="mt-1 block text-base font-semibold"
                />
              ) : (
                <p className="mt-1 font-mono text-base font-semibold text-fg-muted">—</p>
              )}
              <p className="mt-0.5 text-[11px] text-fg-secondary">
                {!temPlano
                  ? "Aguardando plano"
                  : entradasPendentes.length > 0
                    ? `${entradasPendentes.length} aguardando divisão`
                    : confirmadas
                      ? `${entradas.length} ${entradas.length === 1 ? "confirmada" : "confirmadas"}`
                      : comMes?.total_origin === "informado"
                        ? "Valor esperado"
                        : comMes?.total_origin === "sugestao"
                          ? "Aguardando confirmação"
                          : "Sem entradas"}
              </p>
            </button>

            <button
              type="button"
              onClick={() => irParaEtapa(ETAPAS_DO_FLUXO[2].id)}
              className="cursor-pointer rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors duration-fast hover:border-border-strong hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <p className="label text-muted-foreground">Distribuído em potes</p>
              {comMes ? (
                <Valor
                  valor={deCentavos(previstoPotesCentavos)}
                  direcao="neutro"
                  className="mt-1 block text-base font-semibold"
                />
              ) : (
                <p className="mt-1 font-mono text-base font-semibold text-fg-muted">—</p>
              )}
              <p className="mt-0.5 text-[11px] text-fg-secondary tabular-nums">
                {comMes && totalPotesCentavos > 0
                  ? `de ${formatarMoeda(deCentavos(totalPotesCentavos))} nos potes`
                  : `${quantidadePotes} ${quantidadePotes === 1 ? "pote ativo" : "potes ativos"}`}
              </p>
            </button>

            {aDistribuirQtd > 0 ? (
              <button
                type="button"
                onClick={() => irParaEtapa(ID_DE_A_DISTRIBUIR)}
                className="cursor-pointer rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors duration-fast hover:border-border-strong hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <p className="label text-muted-foreground">A distribuir</p>
                <p className="mt-1 font-mono text-base font-semibold text-info tabular-nums">
                  {aDistribuirQtd} {aDistribuirQtd === 1 ? "categoria" : "categorias"}
                </p>
                <p className="mt-0.5 text-[11px] text-fg-secondary tabular-nums">
                  {aDistribuirCentavos > 0
                    ? `Previsto de ${formatarMoeda(deCentavos(aDistribuirCentavos))}`
                    : "Sem pote vinculado"}
                </p>
              </button>
            ) : comMes?.committed ? (
              <button
                type="button"
                onClick={() => irParaEtapa(ETAPAS_DO_FLUXO[2].id)}
                className="cursor-pointer rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors duration-fast hover:border-border-strong hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <p className="label text-muted-foreground">Comprometido</p>
                <Valor
                  valor={comMes.committed.total}
                  direcao="saida"
                  className="mt-1 block text-base font-semibold"
                />
                <p className="mt-0.5 text-[11px] text-fg-secondary">
                  {comMes.committed.late_count > 0
                    ? `${comMes.committed.late_count} em atraso`
                    : "Gastos certos no mês"}
                </p>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => irParaEtapa(ETAPAS_DO_FLUXO[2].id)}
                className="cursor-pointer rounded-xl border border-border-subtle bg-surface p-3 text-left transition-colors duration-fast hover:border-border-strong hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <p className="label text-muted-foreground">Saldo livre</p>
                {livreCentavos !== null ? (
                  <Valor
                    valor={deCentavos(livreCentavos)}
                    direcao={livreCentavos < 0 ? "saida" : "neutro"}
                    className="mt-1 block text-base font-semibold"
                  />
                ) : (
                  <p className="mt-1 font-mono text-base font-semibold text-fg-muted">—</p>
                )}
                <p className="mt-0.5 text-[11px] text-fg-secondary">
                  {!comMes
                    ? "Após definir o plano"
                    : potesAcima.length > 0
                      ? `${potesAcima.length} ${potesAcima.length === 1 ? "pote acima" : "potes acima"}`
                      : "Dentro do planejado"}
                </p>
              </button>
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
                className="mt-1 h-7 gap-1 px-2.5 text-xs"
              >
                {leituraZimi.estado === "boas-vindas" ? (
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                ) : leituraZimi.estado === "analisando" ? (
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {leituraZimi.acao.rotulo}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
