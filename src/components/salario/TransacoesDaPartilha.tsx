"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { format } from "date-fns"
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Split,
  Target,
} from "lucide-react"
import { toast } from "sonner"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Zimi } from "@/components/brand/zimi"
import { DivisoesRecentes } from "@/components/salario/DivisoesRecentes"
import { aDividir } from "@/components/salario/IndicadorDeEtapas"
import { EstadoDaDivisao } from "@/components/salario/TotalDoMes"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import { lerData } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { novoIdentificador } from "@/lib/identificador"
import { resolverInstituicao } from "@/lib/instituicoes"
import { quantidadeDeSaidas, quantidadeDeTransacoes } from "@/lib/salario"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { Account } from "@/types/accounts"
import type {
  DivisaoDoSalario,
  EntradaDoMes,
  ItemDaDivisaoCalculada,
  PlanoDoMes,
  RevisaoDaDivisao,
  SaidasDaDivisao,
} from "@/types/salario"

interface PreviaDeEntrada {
  status: "carregando" | "pronta" | "erro"
  revisao?: RevisaoDaDivisao
  erro?: string
  idempotencyKey: string
}

interface TransacoesDaPartilhaProps {
  plano: PlanoDoMes
  contasBancarias?: Account[]
  acabouDeAplicar?: boolean
  versaoDoPlano?: number
  divisoes: DivisaoDoSalario[] | null
  onDividir: (entradaId: string) => void
  onDivisoesGeradas: () => void
  onDesfazer: (divisao: DivisaoDoSalario) => void
  onEditarDestino?: (poteId?: string | null) => void
  onIrParaPlano?: () => void
  onIrParaEntradas?: () => void
}

const dataCurta = (data: string | null | undefined) => (data ? format(lerData(data), "dd/MM/yyyy") : "")

function temSemDestino(revisao: RevisaoDaDivisao): boolean {
  return (revisao.items ?? []).some(
    (item) => item.destination_type === null || (!item.destination_name && item.generates_transaction),
  )
}

function transacoesDaRevisao(revisao: RevisaoDaDivisao): ItemDaDivisaoCalculada[] {
  return (revisao.items ?? []).filter((item) => item.generates_transaction)
}

function escolhasDeSaidas(revisao: RevisaoDaDivisao): SaidasDaDivisao | undefined {
  const saidas = revisao.outflows ?? []
  if (!saidas.length) return undefined
  return Object.fromEntries(
    saidas.map((s) => [s.id, s.split?.length ? s.split.map((p) => ({ part: p.part_id, amount: p.amount })) : s.part_id]),
  )
}

// Fluxo da Partilha, etapa 5: lista todas as transações sugeridas para o mês
// sem criar nada ainda. O usuário decide se quer confirmar e criar agora ou
// não fazer por enquanto.
export function TransacoesDaPartilha({
  plano,
  contasBancarias,
  acabouDeAplicar = false,
  versaoDoPlano = 0,
  divisoes,
  onDividir,
  onDivisoesGeradas,
  onDesfazer,
  onEditarDestino,
  onIrParaPlano,
  onIrParaEntradas,
}: TransacoesDaPartilhaProps) {
  const idConfirmacao = useId()
  const entradas = plano.incomes ?? []
  const pendentes = useMemo(() => entradas.filter(aDividir), [entradas])
  const concluidas = useMemo(
    () => entradas.filter((e) => !aDividir(e) && Boolean(e.division || e.state === "ja_no_pote")),
    [entradas],
  )
  const chaveDasPendentes = useMemo(
    () =>
      `${plano.year}-${plano.month}:${plano.applied_at ?? ""}:${versaoDoPlano}:${pendentes.map((e) => `${e.id}:${e.amount}`).join(",")}`,
    [plano.year, plano.month, plano.applied_at, versaoDoPlano, pendentes],
  )

  const [previas, setPrevias] = useState<Record<string, PreviaDeEntrada>>({})
  const [selecionadas, setSelecionadas] = useState<Record<string, boolean>>({})
  const [confirmado, setConfirmado] = useState(false)
  const [adiado, setAdiado] = useState(false)
  const [gerando, setGerando] = useState(false)
  const sequencia = useRef(0)

  const carregarPreviaUnica = async (entrada: EntradaDoMes): Promise<PreviaDeEntrada> => {
    try {
      let revisao = await salarioService.revisar(entrada.id, undefined, undefined, true)
      const saidas = revisao.outflows ?? []
      const precisaAplicarSugestao = saidas.some(
        (s) => s.suggested_part_id && s.part_id === null && !(s.split?.length ?? 0),
      )
      if (precisaAplicarSugestao) {
        const sugeridas = Object.fromEntries(saidas.map((s) => [s.id, s.suggested_part_id]))
        revisao = await salarioService.revisar(entrada.id, undefined, sugeridas)
      }
      return { status: "pronta", revisao, idempotencyKey: novoIdentificador() }
    } catch {
      return {
        status: "erro",
        erro: "Não foi possível calcular as transações sugeridas desta entrada.",
        idempotencyKey: novoIdentificador(),
      }
    }
  }

  useEffect(() => {
    const numero = ++sequencia.current
    setConfirmado(false)
    setAdiado(false)

    if (!pendentes.length) {
      setPrevias({})
      setSelecionadas({})
      return
    }

    const iniciais: Record<string, PreviaDeEntrada> = {}
    for (const entrada of pendentes) {
      iniciais[entrada.id] = { status: "carregando", idempotencyKey: novoIdentificador() }
    }
    setPrevias(iniciais)

    void Promise.all(
      pendentes.map(async (entrada) => [entrada.id, await carregarPreviaUnica(entrada)] as const),
    ).then((resultados) => {
      if (numero !== sequencia.current) return
      const mapa: Record<string, PreviaDeEntrada> = {}
      const marcacoes: Record<string, boolean> = {}
      for (const [id, estado] of resultados) {
        mapa[id] = estado
        marcacoes[id] = estado.status === "pronta" && Boolean(estado.revisao) && !temSemDestino(estado.revisao!)
      }
      setPrevias(mapa)
      setSelecionadas(marcacoes)
    })
    // Depende da chave estável das pendentes para evitar recarregamento em loop
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveDasPendentes])

  const recarregarEntrada = async (entrada: EntradaDoMes) => {
    const numero = sequencia.current
    setPrevias((atual) => ({
      ...atual,
      [entrada.id]: { status: "carregando", idempotencyKey: novoIdentificador() },
    }))
    const resultado = await carregarPreviaUnica(entrada)
    if (numero !== sequencia.current) return
    setPrevias((atual) => ({ ...atual, [entrada.id]: resultado }))
    setSelecionadas((atual) => ({
      ...atual,
      [entrada.id]: resultado.status === "pronta" && Boolean(resultado.revisao) && !temSemDestino(resultado.revisao!),
    }))
  }

  const contaPorNomeOuId = (id?: string | null, nome?: string | null) =>
    contasBancarias?.find((c) => (id && c.id === id) || (nome && c.name === nome))

  const carregandoAlguma = pendentes.some((e) => previas[e.id]?.status === "carregando")
  const selecionadasValidas = pendentes.filter((entrada) => {
    if (!selecionadas[entrada.id]) return false
    const estado = previas[entrada.id]
    if (estado?.status !== "pronta" || !estado.revisao) return false
    if (temSemDestino(estado.revisao)) return false
    const transacoes = transacoesDaRevisao(estado.revisao)
    const descontado = (estado.revisao.outflows ?? []).some((s) => s.part_id || (s.split?.length ?? 0) > 0)
    return transacoes.length > 0 || descontado
  })

  const totalTransacoesSelecionadas = selecionadasValidas.reduce(
    (soma, entrada) => soma + transacoesDaRevisao(previas[entrada.id].revisao!).length,
    0,
  )
  const totalValorSelecionado = selecionadasValidas.reduce(
    (soma, entrada) => soma + paraCentavos(previas[entrada.id].revisao!.total),
    0,
  )
  const apenasSemTransferencias =
    selecionadasValidas.length > 0 && totalTransacoesSelecionadas === 0

  const confirmarECriar = async () => {
    if (!confirmado || !selecionadasValidas.length || gerando) return
    setGerando(true)
    let criadas = 0
    try {
      for (const entrada of selecionadasValidas) {
        const estado = previas[entrada.id]
        const revisao = estado.revisao!
        await salarioService.gerar(
          entrada.id,
          estado.idempotencyKey,
          undefined,
          escolhasDeSaidas(revisao),
          revisao.total,
          revisao.plan_updated_at,
        )
        criadas += 1
      }
      setConfirmado(false)
      toast.success(
        totalTransacoesSelecionadas > 0
          ? "Transações criadas com sucesso."
          : "Divisão confirmada.",
      )
      onDivisoesGeradas()
    } catch (erro) {
      tratarErro(erro, {
        mensagemPadrao: "Não foi possível criar as transações. Revise e tente novamente.",
      })
      if (criadas > 0) onDivisoesGeradas()
    } finally {
      setGerando(false)
    }
  }

  return (
    <section aria-label="Dinheiro nos potes" className="space-y-5">
      {!entradas.length ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-3">
            <Zimi estado="analisando" tamanho={36} ignorarPreferencia />
            <div>
              <p className="text-[14.5px] font-semibold text-foreground">Nenhuma entrada escolhida neste mês</p>
              <p className="text-[13px] text-fg-secondary">
                Escolha as entradas na etapa Entradas para gerar as sugestões de transferência entre seus potes.
              </p>
            </div>
          </div>
          {onIrParaEntradas && (
            <Button type="button" variant="outline" className="h-10 cursor-pointer" onClick={onIrParaEntradas}>
              Escolher entradas
            </Button>
          )}
        </div>
      ) : pendentes.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
          <Zimi estado="no-rumo" tamanho={36} ignorarPreferencia />
          <div>
            <p className="text-[14.5px] font-semibold text-foreground">Nenhuma transação pendente</p>
            <p className="text-[13px] text-fg-secondary">
              {concluidas.every((e) => e.division)
                ? "Todas as entradas deste mês já tiveram a divisão confirmada."
                : "As entradas deste mês já estão nas contas dos potes."}
            </p>
          </div>
        </div>
      ) : adiado ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Zimi estado="no-rumo" tamanho={36} ignorarPreferencia />
            <div>
              <p className="text-[14.5px] font-semibold text-foreground">Nenhuma transação foi criada</p>
              <p className="text-[13px] text-fg-secondary">
                Suas Rotas continuam aplicadas. Quando decidir fazer as transferências, é só voltar aqui e confirmar.
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" className="h-10 cursor-pointer" onClick={() => setAdiado(false)}>
            Ver transações sugeridas
          </Button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface/60 px-4 py-3">
            <Zimi estado={acabouDeAplicar ? "no-rumo" : "analisando"} tamanho={36} ignorarPreferencia />
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-semibold text-foreground">
                {acabouDeAplicar
                  ? "Rotas criadas! Revise as transações sugeridas abaixo"
                  : "Transações aguardando sua decisão"}
              </p>
              <p className="text-[13px] text-fg-secondary">
                Nenhuma transação foi criada ainda. Confira para onde vai cada valor e decida se quer criar agora ou deixar para depois.
              </p>
            </div>
          </div>

          <ul aria-label="Entradas para dividir" className="space-y-4">
            {pendentes.map((entrada) => {
              const estado = previas[entrada.id]
              const revisao = estado?.revisao
              const transacoes = revisao ? transacoesDaRevisao(revisao) : []
              const ficam = revisao ? (revisao.items ?? []).filter((i) => !i.generates_transaction) : []
              const saidasDescontadas = (revisao?.outflows ?? []).filter((s) => s.part_id || (s.split?.length ?? 0) > 0)
              const semDestino = revisao ? temSemDestino(revisao) : false
              const marcada = Boolean(selecionadas[entrada.id])

              return (
                <li
                  key={entrada.id}
                  aria-label={entrada.description}
                  className="overflow-hidden rounded-2xl border border-border bg-card"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface/50 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Checkbox
                        aria-label={`Incluir ${entrada.description} na criação`}
                        checked={marcada}
                        disabled={estado?.status !== "pronta" || semDestino || gerando}
                        onCheckedChange={(valor) =>
                          setSelecionadas((atual) => ({ ...atual, [entrada.id]: valor === true }))
                        }
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold text-foreground">{entrada.description}</p>
                        <p className="text-[13px] text-fg-secondary tabular-nums">
                          {format(lerData(entrada.date), "dd/MM")}
                          {entrada.account_name ? ` · ${entrada.account_name}` : ""}
                          {" · "}
                          <span className="font-mono font-medium text-foreground">
                            {formatarMoeda(entrada.amount)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-9 cursor-pointer px-3"
                      aria-label={`Dividir ${entrada.description}`}
                      onClick={() => onDividir(entrada.id)}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      Ajustar valores e saídas
                    </Button>
                  </div>

                  <div className="space-y-3 p-4">
                    {!estado || estado.status === "carregando" ? (
                      <div className="space-y-2" aria-busy="true">
                        <Skeleton className="h-12 w-full rounded-lg" />
                        <Skeleton className="h-12 w-full rounded-lg" />
                      </div>
                    ) : estado.status === "erro" || !revisao ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warn/10 p-3 text-[13px]">
                        <span className="text-foreground">{estado.erro}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 cursor-pointer"
                          onClick={() => void recarregarEntrada(entrada)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Tentar novamente
                        </Button>
                      </div>
                    ) : (
                      <>
                        {semDestino && (() => {
                          const itemSemDestino = (revisao.items ?? []).find(
                            (i) => i.destination_type === null || (!i.destination_name && i.generates_transaction),
                          )
                          return (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warn/10 px-3.5 py-2.5 text-[13px] text-warn">
                              <span className="flex items-center gap-2 font-medium">
                                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                Algum pote ainda não tem destino escolhido.
                              </span>
                              {(onEditarDestino || onIrParaPlano) && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 cursor-pointer"
                                  onClick={() =>
                                    onEditarDestino
                                      ? onEditarDestino(itemSemDestino?.part_id ?? null)
                                      : onIrParaPlano?.()
                                  }
                                >
                                  Escolher destinos
                                </Button>
                              )}
                            </div>
                          )
                        })()}

                        {transacoes.length > 0 ? (
                          <ul
                            aria-label={`Transações sugeridas para ${entrada.description}`}
                            className="divide-y divide-border-subtle rounded-xl border border-border-subtle"
                          >
                            {transacoes.map((item, idx) => {
                              const origemNome = item.origin_account?.name ?? revisao.receipt.account_name
                              const destinoNome = item.account_name ?? item.destination_name ?? "Sem destino"
                              const contaOrigem = contaPorNomeOuId(item.origin_account?.id, origemNome)
                              const contaDestino =
                                item.destination_type === "GOAL" ? undefined : contaPorNomeOuId(null, destinoNome)
                              const gastoDescontado = paraCentavos(item.spent ?? "0")

                              return (
                                <li
                                  key={`${item.part_id ?? item.name}-${idx}`}
                                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                                >
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[14px] font-semibold text-foreground">{item.name}</span>
                                      {gastoDescontado > 0 && (
                                        <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11.5px] text-fg-secondary tabular-nums">
                                          Descontado {formatarMoeda(item.spent)} já gasto
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-fg-secondary">
                                      {contaOrigem && (
                                        <LogoInstituicao
                                          instituicao={resolverInstituicao(contaOrigem.institution, contaOrigem.name)}
                                          corFallback={contaOrigem.color ?? undefined}
                                          tipoConta={contaOrigem.type}
                                          tamanho="xs"
                                        />
                                      )}
                                      <span className="truncate">{origemNome}</span>
                                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                                      {item.destination_type === "GOAL" ? (
                                        <Target className="h-3.5 w-3.5 shrink-0 text-gold-line" aria-hidden="true" />
                                      ) : contaDestino ? (
                                        <LogoInstituicao
                                          instituicao={resolverInstituicao(contaDestino.institution, contaDestino.name)}
                                          corFallback={contaDestino.color ?? undefined}
                                          tipoConta={contaDestino.type}
                                          tamanho="xs"
                                        />
                                      ) : null}
                                      <span className="truncate font-medium text-foreground">{destinoNome}</span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">{dataCurta(revisao.date)}</span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    {onEditarDestino && item.part_id && (
                                      <button
                                        type="button"
                                        aria-label={`Trocar destino de ${item.name}`}
                                        onClick={() => onEditarDestino(item.part_id)}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-surface px-2 py-1 text-[12px] font-medium text-fg-secondary transition-colors hover:border-gold-line/40 hover:bg-gold/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                      >
                                        <Pencil className="h-3 w-3" aria-hidden="true" />
                                        Trocar conta
                                      </button>
                                    )}
                                    <div className="text-right">
                                      <span className="block text-[11px] uppercase tracking-wide text-fg-muted">
                                        {item.destination_type === "GOAL" ? "Aportar" : "Transferir"}
                                      </span>
                                      <span className="font-mono text-[15px] font-semibold text-foreground tabular-nums">
                                        {formatarMoeda(item.transfer ?? item.amount)}
                                      </span>
                                    </div>
                                  </div>
                                </li>
                              )
                            })}
                          </ul>
                        ) : saidasDescontadas.length > 0 ? (
                          <p className="rounded-xl bg-surface/60 px-3.5 py-2.5 text-[13px] text-fg-secondary">
                            Nenhuma transferência necessária: as saídas já cobriram os potes.
                          </p>
                        ) : (
                          <p className="rounded-xl bg-surface/60 px-3.5 py-2.5 text-[13px] text-fg-secondary">
                            Todo o valor permanece na conta de origem, sem transferências a criar.
                          </p>
                        )}

                        {saidasDescontadas.length > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-fg-secondary">
                            <span>
                              {quantidadeDeSaidas(saidasDescontadas.length)} desde o recebimento já descontadas automaticamente.
                            </span>
                            <button
                              type="button"
                              onClick={() => onDividir(entrada.id)}
                              className="cursor-pointer font-medium text-foreground underline underline-offset-2 hover:text-gold-line"
                            >
                              Revisar saídas
                            </button>
                          </div>
                        )}

                        {ficam.length > 0 && (
                          <div className="rounded-xl bg-surface/50 px-3.5 py-2 text-[12.5px] text-fg-secondary">
                            Fica na conta ({revisao.receipt.account_name}):{" "}
                            {ficam
                              .map((f) => `${f.name} (${formatarMoeda(f.transfer ?? f.amount)})`)
                              .join(" · ")}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-[14.5px] font-semibold text-foreground">
                  {totalTransacoesSelecionadas > 0
                    ? `${quantidadeDeTransacoes(totalTransacoesSelecionadas)} prontas para criar`
                    : "Decisão sobre as transações"}
                </p>
                <p className="text-[13px] text-fg-secondary tabular-nums">
                  {selecionadasValidas.length > 0
                    ? `Total selecionado: ${formatarMoeda(deCentavos(totalValorSelecionado))}`
                    : "Marque ao menos uma entrada acima se quiser criar as transações."}
                </p>
              </div>
            </div>

            <label
              htmlFor={idConfirmacao}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border-subtle bg-surface/60 px-3.5 py-2.5 text-[13.5px] font-medium text-foreground"
            >
              <Checkbox
                id={idConfirmacao}
                checked={confirmado}
                disabled={gerando}
                onCheckedChange={(valor) => setConfirmado(valor === true)}
              />
              <span>Confirmo que quero criar as transações selecionadas no meu controle</span>
            </label>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                className="h-10 cursor-pointer"
                disabled={gerando}
                onClick={() => setAdiado(true)}
              >
                Não fazer agora
              </Button>
              <Button
                type="button"
                className="h-10 cursor-pointer"
                disabled={!confirmado || !selecionadasValidas.length || carregandoAlguma || gerando}
                loading={gerando}
                onClick={() => void confirmarECriar()}
              >
                <Split className="h-4 w-4" aria-hidden="true" />
                {apenasSemTransferencias
                  ? "Confirmar divisão sem transferências"
                  : `Confirmar e criar ${quantidadeDeTransacoes(totalTransacoesSelecionadas)}`}
              </Button>
            </div>
          </div>
        </>
      )}

      {concluidas.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-border-subtle bg-surface/40 p-4">
          <h4 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
            <CheckCircle2 className="h-4 w-4 text-inflow" aria-hidden="true" />
            Entradas já resolvidas neste mês
          </h4>
          <ul aria-label="Entradas já resolvidas" className="divide-y divide-border-subtle">
            {concluidas.map((entrada) => (
              <li key={entrada.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13.5px]">
                <span className="font-medium text-foreground">{entrada.description}</span>
                <EstadoDaDivisao entrada={entrada} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <DivisoesRecentes divisoes={divisoes} onDesfazer={onDesfazer} />
    </section>
  )
}
