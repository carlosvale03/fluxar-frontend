"use client"

import { useState } from "react"
import { AlertTriangle, ArrowRight, CheckCircle2, EyeOff, Info, Layers, Sparkles, Split, Wallet } from "lucide-react"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { ETAPAS_DO_FLUXO, ID_DE_A_DISTRIBUIR, aDividir, entradasConfirmadas, irParaEtapa } from "@/components/salario/IndicadorDeEtapas"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { nomeDoMes } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { MesDoPlano, ParteDoPlano, PlanoDoMes, ReferenciasDoSalario } from "@/types/salario"

interface QuadroDoMesProps {
  temPlano: boolean | null
  partesDoPlano?: ParteDoPlano[]
  planoDoMes: PlanoDoMes | null
  mes: MesDoPlano
  referencias: ReferenciasDoSalario | null
  onDividir: (entradaId: string) => void
  onConfirmarEntradas: () => void
  onIrParaEtapa?: (indice: number) => void
  onConfirmarSugeridas?: () => void
  onAceitarSugestoes?: () => void
  onAplicarRotas?: () => void
  ocupado?: boolean
}

interface LeituraZimiPartilha {
  estado: ZimiEstado
  titulo: string
  fala: string
  acao?: {
    rotulo: string
    onClick: () => void
    primaria?: boolean
  } | null
}

// Painel único do mês da Partilha + Zimi Copiloto contextual.
// Substitui a duplicação de resumos e a barra sticky sobreposta.
export function QuadroDoMes({
  temPlano,
  partesDoPlano = [],
  planoDoMes,
  mes,
  referencias,
  onDividir,
  onConfirmarEntradas,
  onIrParaEtapa,
  onConfirmarSugeridas,
  onAceitarSugestoes,
  onAplicarRotas,
  ocupado = false,
}: QuadroDoMesProps) {
  const [dicaOculta, setDicaOculta] = useState(false)

  if (temPlano === null) {
    return (
      <div aria-busy="true" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Skeleton className="h-44 w-full rounded-2xl lg:col-span-8" />
        <Skeleton className="h-44 w-full rounded-2xl lg:col-span-4" />
      </div>
    )
  }

  const irPara = (indice: number, ancora?: string) => {
    if (onIrParaEtapa) {
      onIrParaEtapa(indice)
    } else {
      irParaEtapa(ancora ?? ETAPAS_DO_FLUXO[indice].id)
    }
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
  const sugestoesQtd =
    comMes?.suggestions_count ?? aDistribuirLista.filter((c) => c.suggested_part !== null).length
  const aDistribuirCentavos = aDistribuirLista.reduce((soma, c) => soma + paraCentavos(c.forecast), 0)

  const entradas = comMes?.incomes ?? []
  const entradasPendentes = entradas.filter(aDividir)
  const potesAcima = potes.filter((p) => p.excess !== null && paraCentavos(p.excess) > 0)
  const confirmadas = comMes ? entradasConfirmadas(comMes) : false
  const temSugestaoEntradas =
    comMes !== null && (comMes.total_origin === "sugestao" || (comMes.suggested_income_ids?.length ?? 0) > 0)
  const rotasPendentes = comMes
    ? comMes.applied
      ? (comMes.apply_preview?.create ?? 0)
      : (comMes.apply_preview?.create ?? 0) + (comMes.apply_preview?.update ?? 0)
    : 0
  const transferidoSemVinculo = comMes?.unlinked_transferred ? paraCentavos(comMes.unlinked_transferred) : 0

  const leituraZimi = ((): LeituraZimiPartilha => {
    if (!temPlano) {
      return {
        estado: "boas-vindas",
        titulo: "Vamos montar sua primeira partilha",
        fala: "Escolha um modelo pronto e eu calculo quanto vai para cada pote.",
        acao: {
          rotulo: "Começar agora",
          onClick: () => irPara(0),
          primaria: true,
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

    if (totalEntradasCentavos === null && comMes.editable) {
      return {
        estado: "analisando",
        titulo: `Quanto entra em ${nomeMes}?`,
        fala: "Confirme suas receitas ou informe um valor estimado para calcular os potes.",
        acao: {
          rotulo: "Informar entradas",
          onClick: () => irPara(1),
          primaria: true,
        },
      }
    }

    if (!confirmadas && comMes.editable) {
      if (temSugestaoEntradas) {
        return {
          estado: "analisando",
          titulo: "Entradas encontradas",
          fala: "Confira se essas receitas formam o seu salário deste mês.",
          acao: {
            rotulo: "Confirmar entradas",
            onClick: onConfirmarSugeridas ?? onConfirmarEntradas,
            primaria: true,
          },
        }
      }
      return {
        estado: "analisando",
        titulo: "Entradas pendentes",
        fala: "Quando as receitas deste mês caírem na conta, marque quais compõem o salário.",
        acao: {
          rotulo: "Escolher entradas",
          onClick: onConfirmarEntradas,
          primaria: true,
        },
      }
    }

    if (aDistribuirQtd > 0 && comMes.editable) {
      return {
        estado: "analisando",
        titulo:
          aDistribuirQtd === 1
            ? "1 categoria sem pote"
            : `${aDistribuirQtd} categorias sem pote`,
        fala:
          sugestoesQtd > 0
            ? `Tenho sugestão pronta para ${sugestoesQtd} ${sugestoesQtd === 1 ? "categoria" : "categorias"}. Encaixe com um clique.`
            : "Escolha em qual pote cada categoria entra para fechar seus limites.",
        acao:
          sugestoesQtd > 0 && onAceitarSugestoes
            ? {
                rotulo: `Aceitar ${sugestoesQtd} ${sugestoesQtd === 1 ? "sugestão" : "sugestões"}`,
                onClick: onAceitarSugestoes,
                primaria: true,
              }
            : {
                rotulo: "Encaixar categorias",
                onClick: () => irPara(2, ID_DE_A_DISTRIBUIR),
                primaria: true,
              },
      }
    }

    if (potesAcima.length > 0) {
      const primeiro = potesAcima[0]
      return {
        estado: "desvio",
        titulo:
          potesAcima.length === 1
            ? `${primeiro.name} passou ${formatarMoeda(primeiro.excess)}`
            : `${potesAcima.length} potes passaram do valor`,
        fala: "Reduza o previsto de uma categoria ou mova para outro pote com folga.",
        acao: {
          rotulo: `Ajustar ${primeiro.name}`,
          onClick: () => irPara(2),
          primaria: true,
        },
      }
    }

    if (comMes.editable && (!comMes.applied || rotasPendentes > 0)) {
      const jaAplicadoComNovas = comMes.applied && rotasPendentes > 0
      return {
        estado: "analisando",
        titulo: jaAplicadoComNovas ? "Novas Rotas prontas para atualizar" : "Tudo pronto para aplicar",
        fala: jaAplicadoComNovas
          ? "Você encaixou ou ajustou categorias depois de aplicar. Atualize seus limites nas Rotas."
          : "Leve o previsto de cada categoria para virar limite mensal nas Rotas.",
        acao: onAplicarRotas
          ? {
              rotulo: jaAplicadoComNovas ? `Atualizar Rotas (${rotasPendentes})` : "Aplicar nas Rotas",
              onClick: onAplicarRotas,
              primaria: true,
            }
          : {
              rotulo: "Ir para Aplicação",
              onClick: () => irPara(3),
              primaria: true,
            },
      }
    }

    if (entradasPendentes.length > 0) {
      const proximaEntrada = entradasPendentes[0]
      return {
        estado: "analisando",
        titulo:
          entradasPendentes.length === 1
            ? "1 entrada aguardando divisão"
            : `${entradasPendentes.length} entradas aguardando divisão`,
        fala: "Veja exatamente quanto transferir para a conta de cada pote.",
        acao: {
          rotulo: `Dividir ${proximaEntrada.description}`,
          onClick: () => onDividir(proximaEntrada.id),
          primaria: true,
        },
      }
    }

    return {
      estado: "no-rumo",
      titulo: `Partilha de ${nomeMes} em dia`,
      fala:
        livreCentavos !== null && livreCentavos >= 0
          ? `Todos os potes cabem no orçamento e sobram ${formatarMoeda(deCentavos(livreCentavos))} livres.`
          : "Limites aplicados e entradas divididas conforme o plano.",
      acao: null,
    }
  })()

  const mediaSalario =
    referencias?.history.salary_average && paraCentavos(referencias.history.salary_average) > 0
      ? referencias.history.salary_average
      : null

  const origemTexto = !temPlano
    ? "Escolha um modelo para começar"
    : totalEntradasCentavos === null
      ? mediaSalario
        ? `Média recente: ${formatarMoeda(mediaSalario)}`
        : "Sem entradas definidas"
      : confirmadas
        ? `${entradas.length} ${entradas.length === 1 ? "receita confirmada" : "receitas confirmadas"}`
        : comMes?.total_origin === "informado"
          ? "Valor esperado informado"
          : comMes?.total_origin === "sugestao"
            ? "Sugestão automática (aguardando confirmação)"
            : undefined

  return (
    <section aria-label="Quadro da partilha" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
        <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[13px] font-medium text-fg-secondary">Salário de {nomeMes}</p>
              {!temPlano ? (
                <p className="text-xl font-semibold text-foreground sm:text-2xl">
                  Defina seu plano de partilha
                </p>
              ) : totalEntradasCentavos !== null ? (
                <Valor
                  valor={deCentavos(totalEntradasCentavos)}
                  direcao="entrada"
                  tamanho="l"
                  className="block text-2xl sm:text-3xl"
                />
              ) : (
                <p className="text-xl font-semibold text-foreground sm:text-2xl">
                  Aguardando valor do mês
                </p>
              )}
              {origemTexto && <p className="text-[13px] text-fg-secondary tabular-nums">{origemTexto}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              {temPlano && (
                <span className="rounded-md bg-elevated px-2.5 py-1 font-mono text-fg-secondary tabular-nums">
                  {quantidadePotes} {quantidadePotes === 1 ? "pote" : "potes"}
                </span>
              )}
              {comMes?.applied && rotasPendentes === 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-inflow/10 px-2.5 py-1 font-medium text-inflow">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Rotas aplicadas
                </span>
              )}
            </div>
          </div>

          {transferidoSemVinculo > 0 && (
            <p className="flex items-center gap-2 rounded-lg bg-info/8 px-3 py-2 text-[13px] text-fg-secondary">
              <Info className="h-4 w-4 shrink-0 text-info" aria-hidden="true" />
              Você já transferiu {formatarMoeda(deCentavos(transferidoSemVinculo))} no modelo anterior deste mês.
            </p>
          )}

          {/* Métricas consolidadas sem caixas aninhadas: separadas por divisores limpos */}
          <div className="grid grid-cols-1 divide-y divide-border-subtle border-t border-border-subtle pt-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <button
              type="button"
              onClick={() => irPara(2)}
              className="cursor-pointer py-2 text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:py-0 sm:pr-4"
            >
              <p className="text-[13px] text-fg-secondary">Planejado nos potes</p>
              {comMes ? (
                <Valor
                  valor={deCentavos(previstoPotesCentavos)}
                  direcao="neutro"
                  className="mt-0.5 block text-base font-semibold"
                />
              ) : (
                <p className="mt-0.5 font-mono text-base font-semibold text-fg-muted">—</p>
              )}
              <p className="mt-0.5 text-[12px] text-fg-secondary tabular-nums">
                {comMes && totalPotesCentavos > 0
                  ? `de ${formatarMoeda(deCentavos(totalPotesCentavos))} nos potes`
                  : `${quantidadePotes} ${quantidadePotes === 1 ? "pote" : "potes"} no plano`}
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                irPara(aDistribuirQtd > 0 || potesAcima.length > 0 ? 2 : entradasPendentes.length > 0 || !comMes?.applied ? 3 : 2, aDistribuirQtd > 0 ? ID_DE_A_DISTRIBUIR : undefined)
              }
              className="cursor-pointer py-2 text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 sm:py-0"
            >
              <p className="text-[13px] text-fg-secondary">O que falta no mês</p>
              {!comMes ? (
                <p className="mt-0.5 text-base font-semibold text-fg-muted">—</p>
              ) : aDistribuirQtd > 0 ? (
                <>
                  <p className="mt-0.5 font-mono text-base font-semibold text-info tabular-nums">
                    {aDistribuirQtd} {aDistribuirQtd === 1 ? "categoria" : "categorias"}
                  </p>
                  <p className="mt-0.5 text-[12px] text-fg-secondary tabular-nums">
                    {aDistribuirCentavos > 0
                      ? `Somam ${formatarMoeda(deCentavos(aDistribuirCentavos))} sem pote`
                      : "Sem pote escolhido"}
                  </p>
                </>
              ) : potesAcima.length > 0 ? (
                <>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-base font-semibold text-warn">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {potesAcima.length} {potesAcima.length === 1 ? "pote passou" : "potes passaram"}
                  </p>
                  <p className="mt-0.5 text-[12px] text-fg-secondary">Clique para ajustar limites</p>
                </>
              ) : !comMes.applied && comMes.editable ? (
                <>
                  <p className="mt-0.5 text-base font-semibold text-fg">Aplicar nas Rotas</p>
                  <p className="mt-0.5 text-[12px] text-fg-secondary">Falta gravar os limites do mês</p>
                </>
              ) : entradasPendentes.length > 0 ? (
                <>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-base font-semibold text-warn">
                    <Split className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {entradasPendentes.length} {entradasPendentes.length === 1 ? "entrada a dividir" : "entradas a dividir"}
                  </p>
                  <p className="mt-0.5 text-[12px] text-fg-secondary">Transferir para as contas</p>
                </>
              ) : (
                <>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 text-base font-semibold text-inflow">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Tudo organizado
                  </p>
                  <p className="mt-0.5 text-[12px] text-fg-secondary">Nenhuma pendência</p>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => irPara(2)}
              className="cursor-pointer py-2 text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:py-0 sm:pl-4"
            >
              <p className="text-[13px] text-fg-secondary">
                {comMes?.committed ? "Comprometido" : "Saldo livre"}
              </p>
              {comMes?.committed ? (
                <>
                  <Valor
                    valor={comMes.committed.total}
                    direcao="saida"
                    className="mt-0.5 block text-base font-semibold"
                  />
                  <p className="mt-0.5 text-[12px] text-fg-secondary">
                    {comMes.committed.late_count > 0
                      ? `${comMes.committed.late_count} em atraso`
                      : comMes.committed.free !== null
                        ? `Livre: ${formatarMoeda(comMes.committed.free)}`
                        : "Gastos certos no mês"}
                  </p>
                </>
              ) : livreCentavos !== null ? (
                <>
                  <Valor
                    valor={deCentavos(livreCentavos)}
                    direcao={livreCentavos < 0 ? "saida" : "neutro"}
                    className="mt-0.5 block text-base font-semibold"
                  />
                  <p className="mt-0.5 text-[12px] text-fg-secondary">
                    {livreCentavos < 0 ? "Passou do salário" : "Fora do previsto"}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-0.5 font-mono text-base font-semibold text-fg-muted">—</p>
                  <p className="mt-0.5 text-[12px] text-fg-secondary">Após definir o salário</p>
                </>
              )}
            </button>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border border-border-subtle bg-surface lg:col-span-4">
        <CardContent className="flex h-full flex-col justify-between gap-3 p-5">
          <div className="flex items-start gap-3.5">
            <div className="shrink-0">
              <Zimi estado={leituraZimi.estado} tamanho={56} interativo ignorarPreferencia />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[15px] font-semibold leading-snug text-foreground">{leituraZimi.titulo}</p>
                {!leituraZimi.acao && !dicaOculta && (
                  <button
                    type="button"
                    onClick={() => setDicaOculta(true)}
                    aria-label="Ocultar dica do Zimi"
                    className="rounded p-1 text-fg-muted transition-colors hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              {!dicaOculta && (
                <p className="text-[13px] leading-relaxed text-fg-secondary">{leituraZimi.fala}</p>
              )}
            </div>
          </div>

          {leituraZimi.acao && (
            <Button
              type="button"
              variant={leituraZimi.acao.primaria ? "default" : "outline"}
              disabled={ocupado}
              onClick={leituraZimi.acao.onClick}
              className="h-10 w-full justify-center gap-2 px-4"
            >
              {leituraZimi.estado === "boas-vindas" ? (
                <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : aDistribuirQtd > 0 && sugestoesQtd > 0 ? (
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : leituraZimi.estado === "analisando" ? (
                <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{leituraZimi.acao.rotulo}</span>
            </Button>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
