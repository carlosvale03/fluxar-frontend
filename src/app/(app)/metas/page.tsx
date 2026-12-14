"use client"

import { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  Layers,
  LayoutGrid,
  PiggyBank,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react"
import { toast } from "sonner"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { DestinoCard } from "@/components/goals/destino-card"
import { GoalDetails } from "@/components/goals/GoalDetails"
import { GoalDepositForm } from "@/components/goals/GoalDepositForm"
import { GoalForm } from "@/components/goals/GoalForm"
import { GoalHistory } from "@/components/goals/GoalHistory"
import { GoalSimulator } from "@/components/goals/GoalSimulator"
import { GoalWithdrawForm } from "@/components/goals/GoalWithdrawForm"
import { SpareChangeBank } from "@/components/goals/SpareChangeBank"
import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { AvisoDeLimite } from "@/components/planos/aviso-de-limite"
import { RecursoBloqueado } from "@/components/planos/recurso-bloqueado"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ConfirmacaoDestrutiva } from "@/components/ui/confirmacao-destrutiva"
import { PageHelp } from "@/components/ui/page-help"
import { Skeleton } from "@/components/ui/skeleton"
import { Valor } from "@/components/ui/valor"
import { useAuth } from "@/hooks/use-auth"
import { usePlan } from "@/hooks/use-plan"
import { deCentavos, formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { accountsService } from "@/services/accounts"
import { goalsService } from "@/services/goals"
import { AccountType } from "@/types/accounts"
import { Cofrinho, Goal } from "@/types/goals"

type Filtro = "ALL" | "ACTIVE" | "COMPLETED"
type ModoVisao = "agrupado" | "grade"

// PERM-19: com `metas` fechado, a tela mostra o aviso do plano e /goals/ não é chamado
export default function GoalsPage() {
  return (
    <RecursoBloqueado chave="metas" titulo="Destinos" className="container mx-auto my-10 max-w-3xl">
      <TelaDeMetas />
    </RecursoBloqueado>
  )
}

function TelaDeMetas() {
  const { isLoading: isAuthLoading } = useAuth()
  // PERM-20: no limite de metas do plano, a criação fica desabilitada
  const { limiteAtingido, atualizarUso } = usePlan()
  const metasNoLimite = limiteAtingido("limite_metas")
  const [goals, setGoals] = useState<Goal[]>([])
  const [cofrinhos, setCofrinhos] = useState<Cofrinho[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isDepositOpen, setIsDepositOpen] = useState(false)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false)
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(null)
  const [activeFilter, setActiveFilter] = useState<Filtro>("ALL")
  const [modoVisao, setModoVisao] = useState<ModoVisao>("agrupado")
  // AZ-27: as duas exclusões passam pela confirmação padrão, com o impacto
  const [metaAExcluir, setMetaAExcluir] = useState<Goal | null>(null)
  const [cofrinhoAExcluir, setCofrinhoAExcluir] = useState<{ id: string; nome: string } | null>(null)

  const fetchGoals = async () => {
    if (isAuthLoading) return

    try {
      setIsLoading(true)
      // META-04: as metas e, de cada cofrinho, o saldo, a soma e o saldo livre
      const buscarCofrinhos = goalsService.getPiggyBanks
        ? goalsService.getPiggyBanks()
        : Promise.resolve([] as Cofrinho[])
      const [data, dosCofrinhos] = await Promise.all([goalsService.getGoals(), buscarCofrinhos])
      setGoals(data ?? [])
      setCofrinhos(dosCofrinhos ?? [])
    } catch (error) {
      tratarErro(error, {
        mensagemPadrao: "Não foi possível carregar os destinos. Tente de novo.",
        tentarDeNovo: fetchGoals,
      })
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchGoals()
  }, [isAuthLoading])

  // META-30: o cofrinho ficou sem metas e com saldo zero; o usuário decide
  // se ele sai da lista de contas também
  const excluirCofrinho = async () => {
    if (!cofrinhoAExcluir) return
    try {
      await accountsService.deleteAccount(cofrinhoAExcluir.id)
      toast.success("Cofrinho excluído.")
    } catch (error) {
      tratarErro(error, { mensagemPadrao: "Não foi possível excluir o cofrinho. Tente de novo." })
    }
  }

  const excluirMeta = async () => {
    const goal = metaAExcluir
    if (!goal) return
    // META-29: a meta com valor é recusada pelo backend, com a mensagem dele
    try {
      const resposta = await goalsService.deleteGoal(goal.id)
      toast.success("Destino excluído.")
      // PERM-20: o item excluído sai do uso dos limites do /auth/me
      void atualizarUso()
      if (resposta?.piggy_bank_empty && goal.account) {
        const nome = cofrinhos.find((c) => c.account_id === goal.account)?.name ?? "do destino"
        setCofrinhoAExcluir({ id: goal.account, nome })
      }
      fetchGoals()
    } catch (error) {
      // CONTRATO-31: a API não usa mais a chave error; o detail vai ao Sonner
      tratarErro(error, { mensagemPadrao: "Não foi possível excluir o destino. Tente de novo." })
    }
  }

  const abrir = (goal: Goal, abrirDialogo: (aberto: boolean) => void) => {
    setSelectedGoal(goal)
    abrirDialogo(true)
  }

  const nomesPorCofrinho = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const c of cofrinhos) {
      mapa.set(c.account_id, c.name)
    }
    return mapa
  }, [cofrinhos])

  const resumo = useMemo(() => {
    let totalGuardado = 0
    let metaTotal = 0
    let guardadoEmAndamento = 0
    let guardadoConcluidos = 0
    let emAndamentoCount = 0
    let concluidosCount = 0
    const quaseConcluidos: Goal[] = []

    for (const goal of goals) {
      const atual = paraCentavos(goal.current_amount)
      const alvo = paraCentavos(goal.target_amount)
      totalGuardado += atual
      metaTotal += alvo

      if (goal.status === "COMPLETED") {
        concluidosCount += 1
        guardadoConcluidos += atual
      } else {
        emAndamentoCount += 1
        guardadoEmAndamento += atual
        const perc = goal.progress_percentage ?? 0
        if (perc >= 80 && perc < 100) {
          quaseConcluidos.push(goal)
        }
      }
    }

    quaseConcluidos.sort((a, b) => (b.progress_percentage ?? 0) - (a.progress_percentage ?? 0))

    const progressoGeral = metaTotal > 0 ? Math.min(100, (totalGuardado / metaTotal) * 100) : 0

    return {
      totalGuardado,
      metaTotal,
      progressoGeral,
      guardadoEmAndamento,
      guardadoConcluidos,
      quaseConcluidos,
      contagem: {
        ALL: goals.length,
        ACTIVE: emAndamentoCount,
        COMPLETED: concluidosCount,
      },
    }
  }, [goals])

  const leituraZimi = useMemo((): {
    estado: ZimiEstado
    titulo: string
    fala: string
    destinoAporte: Goal | null
  } => {
    if (resumo.quaseConcluidos.length > 0) {
      const alvo = resumo.quaseConcluidos[0]
      return {
        estado: "analisando",
        titulo: `Quase lá em ${alvo.name}`,
        fala: `Faltam ${formatarMoeda(alvo.amount_remaining)} para alcançar este destino (${formatarPercentual(alvo.progress_percentage ?? 0)}).`,
        destinoAporte: alvo,
      }
    }

    if (resumo.contagem.COMPLETED > 0 && resumo.contagem.ACTIVE === 0) {
      return {
        estado: "destino",
        titulo: resumo.contagem.COMPLETED === 1 ? "Destino alcançado" : "Todos os destinos alcançados",
        fala: "Você concluiu todos os destinos cadastrados. Crie um novo objetivo quando quiser.",
        destinoAporte: null,
      }
    }

    if (resumo.contagem.COMPLETED > 0) {
      return {
        estado: "destino",
        titulo:
          resumo.contagem.COMPLETED === 1
            ? "1 destino alcançado"
            : `${resumo.contagem.COMPLETED} destinos alcançados`,
        fala: `Progresso geral em ${formatarPercentual(resumo.progressoGeral)}. Mantenha os aportes nos destinos em andamento.`,
        destinoAporte: null,
      }
    }

    return {
      estado: "no-rumo",
      titulo: "Progresso em dia",
      fala: `Você já guardou ${formatarMoeda(deCentavos(resumo.totalGuardado))} (${formatarPercentual(resumo.progressoGeral)} da meta total).`,
      destinoAporte: null,
    }
  }, [resumo])

  const filteredGoals = useMemo(
    () =>
      goals.filter((goal) => {
        if (activeFilter === "ACTIVE") return goal.status !== "COMPLETED"
        if (activeFilter === "COMPLETED") return goal.status === "COMPLETED"
        return true
      }),
    [goals, activeFilter]
  )

  const filtrosResumo: {
    valor: Filtro
    rotulo: string
    quantidade: number
    valorCentavos: number
  }[] = [
    {
      valor: "ALL",
      rotulo: "Todos",
      quantidade: resumo.contagem.ALL,
      valorCentavos: resumo.totalGuardado,
    },
    {
      valor: "ACTIVE",
      rotulo: "Em andamento",
      quantidade: resumo.contagem.ACTIVE,
      valorCentavos: resumo.guardadoEmAndamento,
    },
    {
      valor: "COMPLETED",
      rotulo: "Concluídos",
      quantidade: resumo.contagem.COMPLETED,
      valorCentavos: resumo.guardadoConcluidos,
    },
  ]

  const barraGeral =
    resumo.progressoGeral > 0
      ? Math.min(100, Math.max(4, Math.round(resumo.progressoGeral)))
      : 0

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8 md:px-6">
      <CabecalhoDePagina
        titulo="Destinos"
        apoio="Metas de economia"
        ajuda={
          <PageHelp
            title="Destinos"
            description="Cada destino é um valor a juntar, com prazo opcional e um cofrinho, a conta onde o dinheiro fica."
            sections={[
              {
                title: "Objetivo Central",
                content:
                  "Cada destino é um plano de economia. Você define quanto precisa e até quando, e a tela mostra quanto guardar por mês.",
                icon: <Target className="h-4 w-4" />,
              },
              {
                title: "Cofrinhos",
                content:
                  "Os destinos ficam vinculados a cofrinhos, as contas onde o dinheiro fica guardado. Um cofrinho pode ser exclusivo de um destino ou compartilhado por vários.",
                icon: <PiggyBank className="h-4 w-4" />,
              },
              {
                title: "Saldo Livre",
                content:
                  "O valor de cada destino é o que você aportou menos o que resgatou. O que entra ou sai do cofrinho por fora dos aportes e resgates fica no saldo livre, que você pode usar para aportar em qualquer destino do lastro.",
                icon: <Zap className="h-4 w-4" />,
              },
              {
                title: "Projeção de Trajetória",
                content:
                  "Abra a Projeção de Trajetória no menu do destino para ver como o valor do aporte mensal muda o tempo até alcançá-lo.",
                icon: <TrendingUp className="h-4 w-4" />,
              },
              {
                title: "Lastro",
                content:
                  "Ative o Lastro (o cofrinho do troco) no topo da página: o troco de cada saída até o próximo real fica guardado, e você deposita no destino quando quiser.",
                icon: <Sparkles className="h-4 w-4" />,
              },
            ]}
          />
        }
        acoes={
          <Button
            disabled={metasNoLimite}
            onClick={() => {
              setSelectedGoal(null)
              setIsFormOpen(true)
            }}
          >
            <Plus aria-hidden="true" /> Novo destino
          </Button>
        }
      />

      <div className="mb-6">
        <AvisoDeLimite chave="limite_metas" rotulo="destinos" />
      </div>

      <SpareChangeBank goals={goals} onSuccess={fetchGoals} />

      {/* Faixa de Resumo Consolidado + Zimi contextual */}
      {!isLoading && goals.length > 0 && (
        <section aria-label="Posição dos destinos" className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-8">
            <CardContent className="flex h-full flex-col justify-between gap-5 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="label text-muted-foreground">Total guardado</p>
                  <Valor
                    valor={deCentavos(resumo.totalGuardado)}
                    direcao="neutro"
                    tamanho="l"
                    className="mt-1 block text-2xl sm:text-3xl"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-left sm:text-right">
                    <p className="label text-muted-foreground">Meta total</p>
                    <Valor
                      valor={deCentavos(resumo.metaTotal)}
                      direcao="neutro"
                      className="mt-0.5 block text-sm font-semibold"
                    />
                  </div>
                  <div className="text-left sm:text-right">
                    <p className="label text-muted-foreground">Progresso geral</p>
                    <Badge variant="secondary" className="mt-0.5 font-mono text-xs">
                      {formatarPercentual(resumo.progressoGeral)}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                <div
                  className="h-full rounded-full transition-all duration-fast"
                  style={{
                    width: `${barraGeral}%`,
                    background: "linear-gradient(90deg, var(--az-gold), var(--az-inflow))",
                  }}
                />
              </div>

              <div
                role="group"
                aria-label="Filtrar destinos"
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                {filtrosResumo.map((filtro) => {
                  const ativo = activeFilter === filtro.valor
                  return (
                    <button
                      key={filtro.valor}
                      type="button"
                      onClick={() => setActiveFilter(filtro.valor)}
                      aria-pressed={ativo}
                      className={cn(
                        "cursor-pointer rounded-xl border p-3 text-left transition-colors duration-fast",
                        ativo
                          ? "border-gold-line bg-elevated"
                          : "border-border-subtle bg-surface hover:border-border-strong hover:bg-elevated/60"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="label text-muted-foreground">{filtro.rotulo}</p>
                        <span className="value-m text-xs text-fg-secondary">{filtro.quantidade}</span>
                      </div>
                      <Valor
                        valor={deCentavos(filtro.valorCentavos)}
                        direcao="neutro"
                        className="mt-1 block text-base font-semibold"
                      />
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border border-border/70 bg-card/80 lg:col-span-4">
            <CardContent className="flex h-full items-center gap-3.5 p-5">
              <div className="shrink-0">
                <Zimi estado={leituraZimi.estado} tamanho={60} interativo ignorarPreferencia />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-semibold text-foreground">{leituraZimi.titulo}</p>
                <p className="text-xs leading-relaxed text-fg-secondary">{leituraZimi.fala}</p>
                {leituraZimi.destinoAporte && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => abrir(leituraZimi.destinoAporte!, setIsDepositOpen)}
                    className="mt-1 h-7 px-2.5 text-xs"
                  >
                    <PiggyBank className="h-3.5 w-3.5" aria-hidden="true" />
                    Aportar agora
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* META-05: cofrinho com menos dinheiro do que as metas somam */}
      {!isLoading && cofrinhos.some((c) => paraCentavos(c.free_balance) < 0) && (
        <div className="mb-6 space-y-2">
          {cofrinhos
            .filter((c) => paraCentavos(c.free_balance) < 0)
            .map((c) => (
              <Alert key={c.account_id} variant="warning">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription>
                  <p>{`O cofrinho ${c.name} tem ${formatarMoeda(deCentavos(-paraCentavos(c.free_balance)))} a menos do que os destinos somam.`}</p>
                </AlertDescription>
              </Alert>
            ))}
        </div>
      )}

      {/* Barra de alternância de visão Agrupado | Grade */}
      {!isLoading && goals.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {filteredGoals.length === goals.length
              ? `${goals.length} ${goals.length === 1 ? "destino cadastrado" : "destinos cadastrados"}`
              : `${filteredGoals.length} de ${goals.length} destinos`}
          </p>

          <div
            role="group"
            aria-label="Modo de visualização"
            className="inline-flex rounded-lg border border-border bg-surface p-0.5"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={modoVisao === "agrupado"}
              onClick={() => setModoVisao("agrupado")}
              className={cn(
                "h-8 gap-1.5 rounded-md px-2.5 text-xs",
                modoVisao === "agrupado" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
              )}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Agrupado
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={modoVisao === "grade"}
              onClick={() => setModoVisao("grade")}
              className={cn(
                "h-8 gap-1.5 rounded-md px-2.5 text-xs",
                modoVisao === "grade" ? "bg-elevated text-foreground shadow-xs" : "text-fg-secondary"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              Grade
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        // AZ-34: o esqueleto tem a forma do cartão do destino
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Carregando destinos">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="flex flex-col gap-5 rounded-2xl p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <div className="flex items-center gap-4">
                <Skeleton className="h-[52px] w-[52px] rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-4 w-28" />
                </div>
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton className="h-8 w-full" />
            </Card>
          ))}
        </div>
      ) : goals.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center">
          <div className="mb-3">
            <Zimi estado="boas-vindas" tamanho={72} interativo ignorarPreferencia />
          </div>
          <h2 className="display-s">Nenhum destino ainda</h2>
          <p className="mx-auto mb-6 mt-2 max-w-sm text-sm text-muted-foreground">
            Defina um destino para medir a distância até ele.
          </p>
          <Button
            variant="outline"
            disabled={metasNoLimite}
            onClick={() => {
              setSelectedGoal(null)
              setIsFormOpen(true)
            }}
          >
            <Plus aria-hidden="true" /> Criar o primeiro destino
          </Button>
        </div>
      ) : filteredGoals.length === 0 ? (
        <div className="flex flex-col items-center justify-center space-y-3 rounded-2xl border border-dashed border-border-strong px-6 py-14 text-center">
          <h2 className="display-s">
            {activeFilter === "COMPLETED" ? "Nenhum destino concluído" : "Nenhum destino em andamento"}
          </h2>
          <p className="mx-auto max-w-xs text-sm text-muted-foreground">
            {activeFilter === "COMPLETED"
              ? "Os destinos alcançados aparecem aqui."
              : "Todos os destinos cadastrados já foram concluídos."}
          </p>
          <Button variant="outline" onClick={() => setActiveFilter("ALL")}>
            Ver todos os destinos
          </Button>
        </div>
      ) : modoVisao === "grade" ? (
        <section aria-label="Todos os destinos" className="pb-10">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredGoals.map((goal) => (
              <DestinoCard
                key={goal.id}
                goal={goal}
                cofrinhoNome={nomesPorCofrinho.get(goal.account)}
                onDetalhes={(item) => abrir(item, setIsDetailsOpen)}
                onSimular={(item) => abrir(item, setIsSimulatorOpen)}
                onEditar={(item) => abrir(item, setIsFormOpen)}
                onExcluir={(item) => setMetaAExcluir(item)}
                onAportar={(item) => abrir(item, setIsDepositOpen)}
                onResgatar={(item) => abrir(item, setIsWithdrawOpen)}
                onHistorico={(item) => abrir(item, setIsHistoryOpen)}
              />
            ))}
          </div>
        </section>
      ) : cofrinhos.length > 0 ? (
        (() => {
          // META-04: um grupo por cofrinho, na ordem da API; meta sem cofrinho
          // conhecido fica num grupo à parte
          const grupos = [
            ...cofrinhos.map((c) => ({ id: c.account_id, nome: c.name, cofrinho: c as Cofrinho | null })),
            { id: "sem-cofrinho", nome: "Sem cofrinho", cofrinho: null as Cofrinho | null },
          ]
            .map((grupo) => ({
              ...grupo,
              metas: filteredGoals.filter((goal) =>
                grupo.cofrinho
                  ? goal.account === grupo.id
                  : !cofrinhos.some((c) => c.account_id === goal.account)
              ),
            }))
            .filter((grupo) => grupo.metas.length > 0)

          return (
            <div className="space-y-10 pb-10">
              {grupos.map((grupo) => {
                const instituicao = grupo.cofrinho
                  ? resolverInstituicao(undefined, grupo.nome)
                  : null
                return (
                  <section key={grupo.id} aria-label={grupo.nome} className="space-y-4">
                    <div className="flex flex-col justify-between gap-3 border-b border-border pb-3 md:flex-row md:items-end">
                      <div className="flex items-center gap-2.5">
                        <LogoInstituicao
                          instituicao={instituicao}
                          tipoConta={AccountType.PIGGY_BANK}
                          tamanho="sm"
                        />
                        <div className="flex items-baseline gap-2">
                          <h2 className="display-s">{grupo.nome}</h2>
                          <span className="text-xs text-muted-foreground">
                            {grupo.metas.length} {grupo.metas.length === 1 ? "destino" : "destinos"}
                          </span>
                        </div>
                      </div>
                      {grupo.cofrinho && (
                        <dl className="grid grid-cols-3 gap-4 text-right md:gap-8">
                          <div>
                            <dt className="label text-muted-foreground">Saldo</dt>
                            <dd aria-label="Saldo do cofrinho" className="value-m">
                              {formatarMoeda(grupo.cofrinho.balance)}
                            </dd>
                          </div>
                          <div>
                            <dt className="label text-muted-foreground">Destinos</dt>
                            <dd aria-label="Soma dos destinos" className="value-m">
                              {formatarMoeda(grupo.cofrinho.goals_total)}
                            </dd>
                          </div>
                          <div>
                            <dt className="label text-muted-foreground">Livre</dt>
                            <dd
                              aria-label="Saldo livre"
                              className={cn(
                                "value-m",
                                paraCentavos(grupo.cofrinho.free_balance) < 0 ? "text-warn" : "text-foreground"
                              )}
                            >
                              {formatarMoeda(grupo.cofrinho.free_balance)}
                            </dd>
                          </div>
                        </dl>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {grupo.metas.map((goal) => (
                        <DestinoCard
                          key={goal.id}
                          goal={goal}
                          cofrinhoNome={grupo.cofrinho?.name}
                          onDetalhes={(item) => abrir(item, setIsDetailsOpen)}
                          onSimular={(item) => abrir(item, setIsSimulatorOpen)}
                          onEditar={(item) => abrir(item, setIsFormOpen)}
                          onExcluir={(item) => setMetaAExcluir(item)}
                          onAportar={(item) => abrir(item, setIsDepositOpen)}
                          onResgatar={(item) => abrir(item, setIsWithdrawOpen)}
                          onHistorico={(item) => abrir(item, setIsHistoryOpen)}
                        />
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
          )
        })()
      ) : (
        (() => {
          const gruposPorStatus = [
            {
              id: "em-andamento",
              nome: "Em andamento",
              metas: filteredGoals.filter((g) => g.status !== "COMPLETED"),
            },
            {
              id: "concluidos",
              nome: "Concluídos",
              metas: filteredGoals.filter((g) => g.status === "COMPLETED"),
            },
          ].filter((grupo) => grupo.metas.length > 0)

          return (
            <div className="space-y-10 pb-10">
              {gruposPorStatus.map((grupo) => {
                const subtotalGuardado = grupo.metas.reduce(
                  (acc, g) => acc + paraCentavos(g.current_amount),
                  0
                )
                return (
                  <section key={grupo.id} aria-label={grupo.nome} className="space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
                      <div className="flex items-baseline gap-2.5">
                        <h2 className="display-s">{grupo.nome}</h2>
                        <span className="text-xs text-muted-foreground">
                          {grupo.metas.length} {grupo.metas.length === 1 ? "destino" : "destinos"}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="label text-muted-foreground">Guardado</span>
                        <Valor
                          valor={deCentavos(subtotalGuardado)}
                          direcao="neutro"
                          className="text-sm font-semibold"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {grupo.metas.map((goal) => (
                        <DestinoCard
                          key={goal.id}
                          goal={goal}
                          onDetalhes={(item) => abrir(item, setIsDetailsOpen)}
                          onSimular={(item) => abrir(item, setIsSimulatorOpen)}
                          onEditar={(item) => abrir(item, setIsFormOpen)}
                          onExcluir={(item) => setMetaAExcluir(item)}
                          onAportar={(item) => abrir(item, setIsDepositOpen)}
                          onResgatar={(item) => abrir(item, setIsWithdrawOpen)}
                          onHistorico={(item) => abrir(item, setIsHistoryOpen)}
                        />
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
          )
        })()
      )}

      <ConfirmacaoDestrutiva
        aberta={metaAExcluir !== null}
        onAbertaChange={(aberta) => !aberta && setMetaAExcluir(null)}
        titulo={`Excluir o destino ${metaAExcluir?.name ?? ""}?`}
        descricao="O histórico de aportes e resgates deste destino será excluído. Um destino com valor guardado precisa ser resgatado antes. Isso não pode ser desfeito."
        rotuloConfirmar="Excluir destino"
        onConfirmar={excluirMeta}
      />

      <ConfirmacaoDestrutiva
        aberta={cofrinhoAExcluir !== null}
        onAbertaChange={(aberta) => !aberta && setCofrinhoAExcluir(null)}
        titulo={`Excluir também o cofrinho ${cofrinhoAExcluir?.nome ?? ""}?`}
        descricao="O cofrinho ficou vazio e sem destinos. Ele sai da lista de contas. Isso não pode ser desfeito."
        rotuloConfirmar="Excluir cofrinho"
        onConfirmar={excluirCofrinho}
      />

      <GoalForm open={isFormOpen} onOpenChange={setIsFormOpen} initialData={selectedGoal} onSuccess={fetchGoals} />

      <GoalDepositForm
        open={isDepositOpen}
        onOpenChange={setIsDepositOpen}
        goal={selectedGoal}
        cofrinho={cofrinhos.find((c) => c.account_id === selectedGoal?.account) ?? null}
        onSuccess={fetchGoals}
      />

      <GoalHistory open={isHistoryOpen} onOpenChange={setIsHistoryOpen} goal={selectedGoal} />

      <GoalSimulator open={isSimulatorOpen} onOpenChange={setIsSimulatorOpen} goal={selectedGoal} />

      <GoalDetails
        open={isDetailsOpen}
        onOpenChange={setIsDetailsOpen}
        goal={selectedGoal}
        onOpenHistory={() => {
          setIsDetailsOpen(false)
          setTimeout(() => setIsHistoryOpen(true), 300)
        }}
        onOpenDeposit={() => {
          setIsDetailsOpen(false)
          setTimeout(() => setIsDepositOpen(true), 300)
        }}
        onOpenSimulator={() => {
          setIsDetailsOpen(false)
          setTimeout(() => setIsSimulatorOpen(true), 300)
        }}
        onOpenWithdraw={() => {
          setIsDetailsOpen(false)
          setTimeout(() => setIsWithdrawOpen(true), 300)
        }}
        onCorrectionDismissed={fetchGoals}
      />

      <GoalWithdrawForm
        open={isWithdrawOpen}
        onOpenChange={setIsWithdrawOpen}
        goal={selectedGoal}
        cofrinho={cofrinhos.find((c) => c.account_id === selectedGoal?.account) ?? null}
        onSuccess={fetchGoals}
      />
    </div>
  )
}
