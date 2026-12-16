"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight, Info, Landmark, ListPlus, Lock, Pencil, PencilLine, Percent, Settings2, Shuffle, SlidersHorizontal } from "lucide-react"
import { toast } from "sonner"

import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AplicacaoDoMes } from "@/components/salario/AplicacaoDoMes"
import { ComprometidoDoMes } from "@/components/salario/ComprometidoDoMes"
import { DesfazerDivisao } from "@/components/salario/DesfazerDivisao"
import { destinoDe } from "@/components/salario/DestinoDaEntrada"
import { EditorDoPlano, type ParteInicial } from "@/components/salario/EditorDoPlano"
import { EntradasDoMes } from "@/components/salario/EntradasDoMes"
import { EscolhaDoModelo } from "@/components/salario/EscolhaDoModelo"
import { Etapa, EtapaEsperando } from "@/components/salario/Etapa"
import { FluxoDoSalario } from "@/components/salario/FluxoDoSalario"
import { GastoPlanejadoForm } from "@/components/salario/GastoPlanejadoForm"
import { ETAPAS_DO_FLUXO, IndicadorDeEtapas, etapasDoFluxo } from "@/components/salario/IndicadorDeEtapas"
import { ModalAjustarRegrasDosPotes } from "@/components/salario/ModalAjustarRegrasDosPotes"
import { ModalDestinosDosPotes } from "@/components/salario/ModalDestinosDosPotes"
import { PadroesDeGasto } from "@/components/salario/PadroesDeGasto"
import { type EstadoSobMedida, PlanoSobMedida } from "@/components/salario/PlanoSobMedida"
import { PotesDoMes, categoriasDoMes } from "@/components/salario/PotesDoMes"
import { QuadroDoMes } from "@/components/salario/QuadroDoMes"
import { ReceitasDoSalario } from "@/components/salario/ReceitasDoSalario"
import { ResumoDoPlano } from "@/components/salario/ResumoDoPlano"
import { RevisaoDaDivisao } from "@/components/salario/RevisaoDaDivisao"
import { SugestaoDoZimi } from "@/components/salario/SugestaoDoZimi"
import { TotalDoMes } from "@/components/salario/TotalDoMes"
import { TransacoesDaPartilha } from "@/components/salario/TransacoesDaPartilha"
import { WizardDePrimeiroUso } from "@/components/salario/WizardDePrimeiroUso"
import { usePlan } from "@/hooks/use-plan"
import { useMovimentoReduzido } from "@/hooks/use-midia"
import { nomeDoMes } from "@/lib/datas"
import { tratarErro } from "@/lib/erros"
import { modeloCorrespondente } from "@/lib/salario"
import { accountsService } from "@/services/accounts"
import { getCategories } from "@/services/categories"
import { goalsService } from "@/services/goals"
import { salarioService } from "@/services/salario"
import type { Account } from "@/types/accounts"
import type { Category } from "@/types/categories"
import type { Goal } from "@/types/goals"
import type { ChaveDeRecurso } from "@/types/planos"
import type {
  DivisaoDoSalario,
  GastoPlanejado,
  MesDoPlano,
  ModeloDeDivisao,
  PlanoDoMes,
  PlanoDoSalario,
  ReferenciasDoSalario,
} from "@/types/salario"

type TelaDoPlano = "escolha" | "editor" | "resumo"

// PLANO-31: os dois recursos que o plano do mês exige, com o nome do glossário
const RECURSOS: { chave: ChaveDeRecurso; nome: string }[] = [
  { chave: "gestao_do_salario", nome: "Partilha" },
  { chave: "orcamentos", nome: "Rotas" },
]

function rotuloDoMes({ year, month }: MesDoPlano): string {
  const nome = nomeDoMes(month)
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${year}`
}

function somarMeses({ year, month }: MesDoPlano, quantos: number): MesDoPlano {
  const indice = year * 12 + (month - 1) + quantos
  return { year: Math.floor(indice / 12), month: (indice % 12) + 1 }
}

const depoisDe = (a: MesDoPlano, b: MesDoPlano) => a.year * 12 + a.month > b.year * 12 + b.month

const mesDeHoje = (): MesDoPlano => {
  const hoje = new Date()
  return { year: hoje.getFullYear(), month: hoje.getMonth() + 1 }
}

// O recurso do 403 de trava (`plan_locked`), ou null quando o erro é outro
function recursoTravado(erro: unknown): ChaveDeRecurso | null {
  const resposta = (erro as { response?: { status?: number; data?: Record<string, unknown> } } | null)?.response
  const dados = resposta?.data
  if (resposta?.status !== 403 || dados?.code !== "plan_locked") return null
  return (typeof dados.feature === "string" ? dados.feature : "gestao_do_salario") as ChaveDeRecurso
}

// PLANO-31 e AD-062: fundo tingido e ícone, sem listra lateral
function Travado({ recurso }: { recurso: ChaveDeRecurso }) {
  const nome = RECURSOS.find((r) => r.chave === recurso)?.nome ?? recurso
  return (
    <div role="note" className="flex flex-wrap items-center gap-3 rounded-md bg-warn/10 px-4 py-3 text-[14px] text-fg">
      <Lock className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
      <span className="flex-1">O plano do mês precisa do recurso {nome}, que não está disponível no seu plano.</span>
      <Link
        href="/planos"
        className="inline-flex min-h-10 items-center font-semibold text-gold-line underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Ver planos
      </Link>
    </div>
  )
}

// A Partilha num fluxo focado por etapa, com painel único de estado, Zimi
// copiloto no topo e wizard guiado no primeiro acesso.
export function GestaoDoSalario() {
  const router = useRouter()
  const paramDividir = useSearchParams().get("dividir")
  const reduzido = useMovimentoReduzido()
  const { podeUsar } = usePlan()

  const [referencias, setReferencias] = useState<ReferenciasDoSalario | null>(null)
  const [plano, setPlano] = useState<PlanoDoSalario | null>(null)
  const [modelos, setModelos] = useState<ModeloDeDivisao[] | null>(null)
  const [contas, setContas] = useState<Account[]>([])
  const [metas, setMetas] = useState<Goal[]>([])
  const [categorias, setCategorias] = useState<Category[] | null>(null)
  const [telaDoPlano, setTelaDoPlano] = useState<TelaDoPlano>("escolha")
  const [partesDoEditor, setPartesDoEditor] = useState<ParteInicial[]>([])
  const [versaoDoEditor, setVersaoDoEditor] = useState(0)
  const [destinoEmFoco, setDestinoEmFoco] = useState<number | null>(null)
  const [modeloEscolhido, setModeloEscolhido] = useState<string | null>(null)
  const [estadoSobMedidaTroca, setEstadoSobMedidaTroca] = useState<"carregando" | EstadoSobMedida>("carregando")

  // O plano do mês (etapas 2 a 4)
  const [planoDoMes, setPlanoDoMes] = useState<PlanoDoMes | null>(null)
  const [mes, setMes] = useState<MesDoPlano | null>(null)
  const [atual, setAtual] = useState<MesDoPlano | null>(null)
  const [travadoPelaApi, setTravadoPelaApi] = useState<ChaveDeRecurso | null>(null)
  const [acabouDeAplicar, setAcabouDeAplicar] = useState(false)
  const [acaoRapidaOcupada, setAcaoRapidaOcupada] = useState(false)
  // Etapa escolhida manualmente no Stepper; null acompanha automaticamente a da vez
  const [etapaManual, setEtapaManual] = useState<number | null>(null)
  const pedido = useRef(0)

  // Painéis / modais auxiliares
  const [entradasAbertas, setEntradasAbertas] = useState(false)
  const [receitasAbertas, setReceitasAbertas] = useState(false)
  const [padroesAbertos, setPadroesAbertos] = useState(false)
  const [gastoAberto, setGastoAberto] = useState(false)
  const [gastoEmFoco, setGastoEmFoco] = useState<GastoPlanejado | null>(null)
  const [ajustePotes, setAjustePotes] = useState<{ aberto: boolean; focoPoteId: string | null }>({
    aberto: false,
    focoPoteId: null,
  })
  const [destinosPotes, setDestinosPotes] = useState<{ aberto: boolean; focoPoteId: string | null }>({
    aberto: false,
    focoPoteId: null,
  })
  const [versaoDoPlanoParaTransacoes, setVersaoDoPlanoParaTransacoes] = useState(0)

  // Revisão e desfazer
  const [revisando, setRevisando] = useState<string | null>(null)
  const [dividirDepois, setDividirDepois] = useState<string | null>(null)
  const [paraDesfazer, setParaDesfazer] = useState<DivisaoDoSalario | null>(null)
  const [recentes, setRecentes] = useState<DivisaoDoSalario[] | null>(null)
  const ultimoParam = useRef<string | null>(null)

  const faltando = RECURSOS.find((r) => podeUsar(r.chave) === false)?.chave ?? null
  const acessoCarregado = RECURSOS.every((r) => podeUsar(r.chave) !== null)
  const partilhaCompleta = podeUsar("partilha_completa") !== false
  const podeCarregarOMes = acessoCarregado && !faltando
  const travado = faltando ?? travadoPelaApi

  async function carregarRecentes() {
    try {
      setRecentes(await salarioService.getDivisoesRecentes())
    } catch (erro) {
      setRecentes([])
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar as divisões recentes. Tente de novo.", tentarDeNovo: carregarRecentes })
    }
  }

  async function carregarReferencias() {
    try {
      setReferencias(await salarioService.getReferencias())
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar o histórico. Tente de novo.", tentarDeNovo: carregarReferencias })
    }
  }

  function abrirPlano(salvo: PlanoDoSalario) {
    setPlano(salvo)
    setPartesDoEditor(salvo.parts)
    setTelaDoPlano(salvo.has_plan ? "resumo" : "escolha")
    setVersaoDoEditor((v) => v + 1)
  }

  async function carregarPlano() {
    try {
      const [salvo, lista] = await Promise.all([salarioService.getPlano(), salarioService.getModelos()])
      setModelos(lista)
      abrirPlano(salvo)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar o plano de divisão. Tente de novo.", tentarDeNovo: carregarPlano })
    }
  }

  async function carregarOpcoes() {
    try {
      const [listaDeContas, listaDeMetas, listaDeCategorias] = await Promise.all([
        accountsService.getAccounts(),
        goalsService.getGoals(),
        getCategories(),
      ])
      setContas(listaDeContas)
      setMetas(listaDeMetas)
      setCategorias(listaDeCategorias.filter((c) => c.type === "INCOME" && c.is_active !== false))
    } catch (erro) {
      setCategorias((atuais) => atuais ?? [])
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar contas, destinos e categorias. Tente de novo.", tentarDeNovo: carregarOpcoes })
    }
  }

  // Só a resposta do último mês pedido entra na tela
  async function carregarMes(alvo: MesDoPlano | null) {
    const numero = ++pedido.current
    try {
      const lido = await salarioService.getPlanoDoMes(alvo ?? undefined, {
        incluirDesfaziveis: true,
        incluirInsights: true,
      })
      if (numero !== pedido.current || typeof lido?.year !== "number") return
      setPlanoDoMes(lido)
      setMes({ year: lido.year, month: lido.month })
      if (lido.is_current_month) setAtual({ year: lido.year, month: lido.month })
      if (lido.undoable_divisions) {
        setRecentes(lido.undoable_divisions)
      } else if (recentes === null) {
        void carregarRecentes()
      }
    } catch (erro) {
      if (numero !== pedido.current) return
      const recurso = recursoTravado(erro)
      if (recurso) {
        setTravadoPelaApi(recurso)
        return
      }
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar o plano do mês. Tente de novo.", tentarDeNovo: () => carregarMes(alvo) })
    }
  }

  const recarregarMes = () => {
    if (podeCarregarOMes) void carregarMes(mes)
  }

  useEffect(() => {
    void carregarReferencias()
    void carregarPlano()
    void carregarOpcoes()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (podeCarregarOMes) void carregarMes(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podeCarregarOMes])

  const irParaMes = (alvo: MesDoPlano) => {
    setMes(alvo)
    setAcabouDeAplicar(false)
    setEtapaManual(null)
    void carregarMes(alvo)
  }

  function iniciarDivisao(entradaId: string, temPlano: boolean) {
    if (temPlano) {
      setRevisando(entradaId)
    } else {
      setDividirDepois(entradaId)
      setTelaDoPlano("escolha")
      setEtapaManual(0)
    }
  }

  useEffect(() => {
    if (!plano || !paramDividir || paramDividir === ultimoParam.current) return
    ultimoParam.current = paramDividir
    iniciarDivisao(paramDividir, plano.has_plan)
  }, [plano, paramDividir])

  const dividir = (entradaId: string) => {
    if (plano) iniciarDivisao(entradaId, plano.has_plan)
  }

  const fecharRevisao = (aberta: boolean) => {
    if (aberta) return
    setRevisando(null)
    if (paramDividir) router.replace("/salario")
  }

  const divisoesMudaram = () => {
    recarregarMes()
    void carregarRecentes()
  }

  function planoSalvo(salvo: PlanoDoSalario, mesAtualizado?: PlanoDoMes) {
    abrirPlano(salvo)
    setVersaoDoPlanoParaTransacoes((v) => v + 1)
    setEtapaManual(null)
    if (mesAtualizado) {
      setPlanoDoMes(mesAtualizado)
    } else {
      recarregarMes()
    }
    if (salvo.has_plan && dividirDepois) {
      setRevisando(dividirDepois)
      setDividirDepois(null)
    }
  }

  const categoriasSalvas = (salvo: PlanoDoSalario) => {
    setPlano((atualPlano) => (atualPlano ? { ...atualPlano, salary_categories: salvo.salary_categories } : salvo))
    recarregarMes()
  }

  const editarPlano = (focarDestino: number | null = null) => {
    if (!plano) return
    setPartesDoEditor(plano.parts)
    setModeloEscolhido(null)
    setDestinoEmFoco(focarDestino)
    setTelaDoPlano("editor")
    setVersaoDoEditor((v) => v + 1)
    setEtapaManual(0)
  }

  const escolherModelo = (modelo: ModeloDeDivisao) => {
    setPartesDoEditor(modelo.parts)
    setModeloEscolhido(modelo.code)
    setDestinoEmFoco(null)
    setTelaDoPlano("editor")
    setVersaoDoEditor((v) => v + 1)
  }

  const ajustarSobMedidaNoEditor = (partesSugeridas: ParteInicial[]) => {
    setPartesDoEditor(partesSugeridas)
    setModeloEscolhido("sob_medida")
    setDestinoEmFoco(null)
    setTelaDoPlano("editor")
    setVersaoDoEditor((v) => v + 1)
  }

  const abrirGasto = (gasto: GastoPlanejado | null) => {
    setGastoEmFoco(gasto)
    setGastoAberto(true)
  }

  const modeloDoPlanoSalvo = plano?.has_plan ? modeloCorrespondente(plano.parts, modelos) : null
  const codigoDoModeloAtivo = plano?.plan_origin === "SMART" ? "sob_medida" : modeloDoPlanoSalvo?.code
  const temPlano = plano ? plano.has_plan : null
  const comMes = temPlano && !travado && planoDoMes?.has_plan && mes ? planoDoMes : null
  const etapas = etapasDoFluxo(temPlano, travado ? null : planoDoMes)
  const mesNaTela = mes ?? mesDeHoje()
  const proximoBloqueado = !mes || !atual || !depoisDe(somarMeses(atual, 1), mes)
  const nomeDoMesNaTela = nomeDoMes(mesNaTela.month)
  const salarioDoMes = comMes?.total ? { month: comMes.month, amount: comMes.total } : referencias?.month_salary
  const ordem = (n: number) => (reduzido ? null : n)
  const potesDoMes = (comMes?.parts ?? []).map(({ id, name }) => ({ id, name }))

  // Etapa automática: primeira com pendência ("da-vez") ou Potes (2) quando tudo está em dia
  const indiceDaVez = etapas.findIndex((e) => e.estado === "da-vez")
  const etapaAtiva = etapaManual !== null ? etapaManual : indiceDaVez >= 0 ? indiceDaVez : 2

  const confirmarSugeridasRapido = async () => {
    if (!mes) return
    setAcaoRapidaOcupada(true)
    try {
      const novo = await salarioService.confirmarEntradasSugeridas(mes)
      setPlanoDoMes(novo)
      setEtapaManual(null)
      if (novo.incomes_confirmed) {
        toast.success("Entradas confirmadas.")
      } else {
        setEntradasAbertas(true)
      }
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível confirmar as entradas sugeridas. Tente de novo." })
    } finally {
      setAcaoRapidaOcupada(false)
    }
  }

  const aceitarSugestoesRapido = async () => {
    if (!mes) return
    setAcaoRapidaOcupada(true)
    try {
      const resposta = await salarioService.aceitarSugestoesDePote(mes)
      toast.success("Sugestões salvas para os próximos meses.")
      if (resposta?.month_plan) {
        setPlanoDoMes(resposta.month_plan)
      } else {
        recarregarMes()
      }
      setEtapaManual(null)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível aceitar as sugestões. Tente de novo." })
    } finally {
      setAcaoRapidaOcupada(false)
    }
  }

  const aplicarRotasRapido = async () => {
    if (!mes) return
    setAcaoRapidaOcupada(true)
    try {
      const novo = await salarioService.aplicar(mes)
      setAcabouDeAplicar(true)
      setPlanoDoMes(novo)
      setEtapaManual(4)
      toast.success("Plano aplicado nas Rotas.")
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível aplicar o plano nas Rotas. Tente de novo." })
    } finally {
      setAcaoRapidaOcupada(false)
    }
  }

  const esperando = (texto: string) => {
    if (travado) return <Travado recurso={travado} />
    if (temPlano === false) return <EtapaEsperando>{texto}</EtapaEsperando>
    return <Skeleton className="h-24 w-full rounded-lg" />
  }

  const seletorDoMes = (
    <div className="flex items-center gap-1" role="group" aria-label="Mês">
      <Button
        variant="outline"
        size="icon"
        className="h-10 w-10"
        aria-label="Mês anterior"
        disabled={!mes}
        onClick={() => mes && irParaMes(somarMeses(mes, -1))}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <p className="display-m min-w-[12.5rem] text-center" aria-live="polite">
        {rotuloDoMes(mesNaTela)}
      </p>
      <Button
        variant="outline"
        size="icon"
        className="h-10 w-10"
        aria-label="Próximo mês"
        disabled={proximoBloqueado}
        onClick={() => mes && irParaMes(somarMeses(mes, 1))}
      >
        <ChevronRight aria-hidden />
      </Button>
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-8">
      <div className={reduzido ? "space-y-6" : "animate-az-enter space-y-6"}>
        <CabecalhoDePagina
          titulo="Partilha"
          apoio="O salário do mês dividido por potes, sem planilhas"
          className="pb-0"
          periodo={temPlano === false ? undefined : seletorDoMes}
        />

        {temPlano === false ? (
          <WizardDePrimeiroUso
            modelos={modelos}
            referencias={referencias}
            contas={contas}
            metas={metas}
            dividirDepois={dividirDepois}
            onSalvo={planoSalvo}
            onContaCriada={carregarOpcoes}
            onAbrirCategorias={() => setReceitasAbertas(true)}
            partilhaCompleta={partilhaCompleta}
          />
        ) : (
          <>
            {!travado && (
              <QuadroDoMes
                temPlano={temPlano}
                partesDoPlano={plano?.parts}
                planoDoMes={planoDoMes}
                mes={mesNaTela}
                referencias={referencias}
                onDividir={dividir}
                onConfirmarEntradas={() => setEntradasAbertas(true)}
                onIrParaEtapa={(indice) => setEtapaManual(indice)}
                onConfirmarSugeridas={confirmarSugeridasRapido}
                onAceitarSugestoes={aceitarSugestoesRapido}
                onAplicarRotas={aplicarRotasRapido}
                ocupado={acaoRapidaOcupada}
              />
            )}

            {partilhaCompleta && comMes?.insights?.top_insight && mes && (
              <SugestaoDoZimi
                insight={comMes.insights.top_insight}
                mes={mes}
                editavel={comMes.editable}
                onAplicado={(resposta) => {
                  if (resposta.plan) abrirPlano(resposta.plan)
                  if (resposta.month_plan) {
                    setPlanoDoMes({
                      ...resposta.month_plan,
                      ...(resposta.insights ? { insights: resposta.insights } : {}),
                    })
                  } else {
                    recarregarMes()
                  }
                }}
                onDispensado={(resposta) => {
                  setPlanoDoMes((atualPlano) =>
                    atualPlano
                      ? {
                          ...atualPlano,
                          insights: resposta.insights ?? {
                            fresh_start_hint: false,
                            count: 0,
                            top_insight: null,
                            items: [],
                          },
                        }
                      : atualPlano,
                  )
                }}
              />
            )}

            <IndicadorDeEtapas
              etapas={etapas}
              etapaAtiva={etapaAtiva}
              onSelecionar={(indice) => setEtapaManual(indice)}
            />

            {comMes && !comMes.editable && (
              <p className="flex items-center gap-2 text-[14px] text-fg-secondary">
                <Lock aria-hidden className="h-4 w-4" />
                Mês passado: só leitura.
              </p>
            )}

            {comMes?.committed && mes && (
              <ComprometidoDoMes
                comprometido={comMes.committed}
                total={comMes.total ?? null}
                mes={mes}
                editavel={comMes.editable}
                onPlano={setPlanoDoMes}
              />
            )}
          </>
        )}
      </div>

      {/* Apenas a etapa ativa fica aberta na tela para evitar parede de scroll */}
      {temPlano !== false && (
        <>
          {etapaAtiva === 0 && (
            <Etapa
              id={ETAPAS_DO_FLUXO[0].id}
              numero={1}
              titulo="Plano"
              explicacao="Como o salário se divide: cada pote com a regra, o destino e para que ele serve."
              estado={etapas[0].estado}
              situacao={etapas[0].texto}
              ordem={ordem(1)}
              acoes={
                plano?.has_plan &&
                telaDoPlano === "resumo" && (
                  <>
                    <Button variant="ghost" className="h-10 px-3" onClick={() => setTelaDoPlano("escolha")}>
                      <Shuffle aria-hidden /> Trocar de modelo
                    </Button>
                    <Button variant="outline" className="h-10 px-4" onClick={() => editarPlano()}>
                      <Pencil aria-hidden /> Editar plano
                    </Button>
                  </>
                )
              }
            >
              <div className="space-y-4">
                {dividirDepois && telaDoPlano === "escolha" && (
                  <Alert variant="info" role="status">
                    <Info aria-hidden className="h-4 w-4" />
                    <AlertDescription>
                      Escolha um modelo e salve o seu plano. Em seguida, a revisão da divisão abre.
                    </AlertDescription>
                  </Alert>
                )}

                {plano === null ? (
                  <Skeleton className="h-64 w-full rounded-lg" />
                ) : telaDoPlano === "resumo" ? (
                  <ResumoDoPlano
                    partes={plano.parts}
                    codigoDoModelo={codigoDoModeloAtivo}
                    origemDoPlano={plano.plan_origin}
                    ritmoDoPlano={plano.pace}
                    salarioDoMes={salarioDoMes}
                    mediaDoSalario={referencias?.history.salary_average}
                    onEscolherDestino={editarPlano}
                  />
                ) : telaDoPlano === "escolha" ? (
                  partilhaCompleta ? (
                    <div className="flex flex-col gap-4">
                      <div className={estadoSobMedidaTroca === "aguardando_historico" ? "order-2" : "order-1"}>
                        <PlanoSobMedida
                          contas={contas}
                          mes={mes}
                          temPlanoSalvo={plano.has_plan}
                          temDivisoesAtivas={comMes?.has_active_divisions}
                          onAplicado={(resposta) => planoSalvo(resposta.plan, resposta.month_plan)}
                          onAjustarNoEditor={ajustarSobMedidaNoEditor}
                          onEstadoChange={setEstadoSobMedidaTroca}
                          onCancelar={plano.has_plan ? () => abrirPlano(plano) : undefined}
                        />
                      </div>
                      {estadoSobMedidaTroca !== "carregando" && (
                        <div className={estadoSobMedidaTroca === "aguardando_historico" ? "order-1" : "order-2"}>
                          <EscolhaDoModelo
                            modelos={modelos}
                            referencias={referencias}
                            onEscolher={escolherModelo}
                            onCancelar={
                              plano.has_plan && estadoSobMedidaTroca !== "elegivel"
                                ? () => abrirPlano(plano)
                                : undefined
                            }
                            temPlanoSalvo={plano.has_plan}
                            temDivisoesAtivas={comMes?.has_active_divisions}
                            colapsavel={estadoSobMedidaTroca === "elegivel"}
                            partilhaCompleta
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <EscolhaDoModelo
                      modelos={modelos}
                      referencias={referencias}
                      onEscolher={escolherModelo}
                      onCancelar={plano.has_plan ? () => abrirPlano(plano) : undefined}
                      temPlanoSalvo={plano.has_plan}
                      temDivisoesAtivas={comMes?.has_active_divisions}
                      colapsavel={false}
                      partilhaCompleta={false}
                    />
                  )
                ) : (
                  <EditorDoPlano
                    key={versaoDoEditor}
                    partesIniciais={partesDoEditor}
                    focarDestino={destinoEmFoco}
                    codigoDoModelo={modeloEscolhido ?? codigoDoModeloAtivo}
                    temDivisoesAtivas={comMes?.has_active_divisions}
                    contas={contas}
                    metas={metas}
                    referencias={referencias}
                    salarioDoMes={salarioDoMes}
                    onSalvo={planoSalvo}
                    onTrocarModelo={() => setTelaDoPlano("escolha")}
                    onCancelar={plano.has_plan ? () => abrirPlano(plano) : undefined}
                    onContaCriada={carregarOpcoes}
                    somenteDestinos={!partilhaCompleta}
                  />
                )}
              </div>
            </Etapa>
          )}

          {etapaAtiva === 1 && (
            <Etapa
              id={ETAPAS_DO_FLUXO[1].id}
              numero={2}
              titulo="Entradas"
              explicacao="As receitas que pagam este mês. A soma delas é o salário do mês."
              estado={etapas[1].estado}
              situacao={etapas[1].texto}
              ordem={ordem(1)}
              acoes={
                <>
                  <Button variant="ghost" className="h-10 px-3" onClick={() => setReceitasAbertas(true)}>
                    <Settings2 aria-hidden /> Categorias de salário
                  </Button>
                  {comMes && (
                    <Button variant="outline" className="h-10 px-4" onClick={() => setEntradasAbertas(true)}>
                      <PencilLine aria-hidden /> {comMes.editable ? "Escolher entradas" : "Ver entradas"}
                    </Button>
                  )}
                </>
              }
            >
              {comMes && mes ? (
                <TotalDoMes
                  plano={comMes}
                  mes={mes}
                  editavel={comMes.editable}
                  onPlano={(novo) => {
                    setPlanoDoMes(novo)
                    setEtapaManual(null)
                  }}
                  potes={potesDoMes}
                  contasBancarias={contas}
                  onAbrirEntradas={() => setEntradasAbertas(true)}
                >
                  {comMes.total && (
                    <FluxoDoSalario
                      total={comMes.total}
                      entradas={(comMes.incomes ?? []).map((e) => ({ ...e, destino: destinoDe(e) }))}
                      potes={(comMes.parts ?? []).map((p) => ({ id: p.id, name: p.name, amount: p.amount }))}
                    />
                  )}
                </TotalDoMes>
              ) : (
                esperando("Salve um plano na etapa 1 para escolher as entradas do mês.")
              )}
            </Etapa>
          )}

          {etapaAtiva === 2 && (
            <Etapa
              id={ETAPAS_DO_FLUXO[2].id}
              numero={3}
              titulo="Potes"
              explicacao="Revise o limite de cada categoria dentro dos seus potes."
              estado={etapas[2].estado}
              situacao={etapas[2].texto}
              ordem={ordem(1)}
              acoes={
                comMes && (
                  <>
                    {partilhaCompleta && comMes.editable && Boolean(plano?.parts?.length) && (
                      <Button
                        variant="outline"
                        className="h-10 px-3"
                        onClick={() => setAjustePotes({ aberto: true, focoPoteId: null })}
                      >
                        <Percent aria-hidden /> Ajustar divisão
                      </Button>
                    )}
                    <Button variant="ghost" className="h-10 px-3" onClick={() => setPadroesAbertos(true)}>
                      <SlidersHorizontal aria-hidden /> Médias de gasto
                    </Button>
                    {comMes.editable && (
                      <Button variant="ghost" className="h-10 px-3" onClick={() => abrirGasto(null)}>
                        <ListPlus aria-hidden /> Novo gasto planejado
                      </Button>
                    )}
                  </>
                )
              }
            >
              {comMes && mes && plano ? (
                <PotesDoMes
                  plano={comMes}
                  mes={mes}
                  partesDoPlano={plano.parts}
                  codigoDoModelo={codigoDoModeloAtivo}
                  contasBancarias={contas}
                  onPlano={setPlanoDoMes}
                  onMudou={recarregarMes}
                  onAbrirGasto={abrirGasto}
                  onAjustarRegra={
                    partilhaCompleta ? (poteId) => setAjustePotes({ aberto: true, focoPoteId: poteId }) : undefined
                  }
                  onEditarDestino={(poteId) => setDestinosPotes({ aberto: true, focoPoteId: poteId })}
                  onAvancarParaAplicacao={() => setEtapaManual(3)}
                />
              ) : (
                esperando("Os potes aparecem aqui depois que o plano estiver salvo.")
              )}
            </Etapa>
          )}

          {etapaAtiva === 3 && (
            <Etapa
              id={ETAPAS_DO_FLUXO[3].id}
              numero={4}
              titulo="Aplicação"
              explicacao="Leve o previsto de cada categoria para virar limite mensal nas Rotas."
              estado={etapas[3].estado}
              situacao={etapas[3].texto}
              ordem={ordem(1)}
            >
              {comMes && mes ? (
                <AplicacaoDoMes
                  plano={comMes}
                  mes={mes}
                  onPlano={(novo) => {
                    setPlanoDoMes(novo)
                    setEtapaManual(4)
                  }}
                  acabouDeAplicar={acabouDeAplicar}
                  reduzido={reduzido}
                  onAplicado={() => setAcabouDeAplicar(true)}
                  onIrParaTransacoes={() => setEtapaManual(4)}
                />
              ) : (
                esperando("Com o plano salvo, aqui você aplica os limites nas Rotas.")
              )}
            </Etapa>
          )}

          {etapaAtiva === 4 && (
            <Etapa
              id={ETAPAS_DO_FLUXO[4].id}
              numero={5}
              titulo="Transações"
              explicacao="Revise todas as transferências sugeridas para os potes. Nenhuma transação é criada até você confirmar."
              estado={etapas[4].estado}
              situacao={etapas[4].texto}
              ordem={ordem(1)}
              acoes={
                comMes?.editable && Boolean(plano?.parts?.length) ? (
                  <Button
                    variant="outline"
                    className="h-10 cursor-pointer px-3"
                    onClick={() => setDestinosPotes({ aberto: true, focoPoteId: null })}
                  >
                    <Landmark aria-hidden /> Editar destinos
                  </Button>
                ) : undefined
              }
            >
              {comMes && mes ? (
                <TransacoesDaPartilha
                  plano={comMes}
                  contasBancarias={contas}
                  acabouDeAplicar={acabouDeAplicar}
                  versaoDoPlano={versaoDoPlanoParaTransacoes}
                  divisoes={recentes}
                  onDividir={dividir}
                  onDivisoesGeradas={divisoesMudaram}
                  onDesfazer={setParaDesfazer}
                  onEditarDestino={(poteId) => setDestinosPotes({ aberto: true, focoPoteId: poteId ?? null })}
                  onIrParaPlano={() => setEtapaManual(0)}
                  onIrParaEntradas={() => setEtapaManual(1)}
                />
              ) : (
                esperando("Com o plano salvo, aqui você revisa e confirma as transações do salário para os potes.")
              )}
            </Etapa>
          )}
        </>
      )}

      {comMes && mes && (
        <>
          <EntradasDoMes
            aberto={entradasAbertas}
            onOpenChange={setEntradasAbertas}
            mes={mes}
            editavel={comMes.editable}
            onPlano={(novo) => {
              setPlanoDoMes(novo)
              setEtapaManual(null)
            }}
            potes={potesDoMes}
          />
          <PadroesDeGasto aberto={padroesAbertos} onOpenChange={setPadroesAbertos} mes={mes} />
          <GastoPlanejadoForm
            aberto={gastoAberto}
            onOpenChange={setGastoAberto}
            mes={mes}
            categorias={categoriasDoMes(comMes).map(({ id, name }) => ({ id, name }))}
            gasto={gastoEmFoco}
            onPlano={setPlanoDoMes}
          />
          {plano && (
            <>
              <ModalAjustarRegrasDosPotes
                aberto={ajustePotes.aberto}
                onFechar={() => setAjustePotes({ aberto: false, focoPoteId: null })}
                partesDoPlano={plano.parts}
                salarioDoMes={comMes.total ?? salarioDoMes?.amount ?? null}
                temDivisoesAtivas={comMes.has_active_divisions}
                focoPoteId={ajustePotes.focoPoteId}
                onSalvo={(salvo) => {
                  setPlano(salvo)
                  setPartesDoEditor(salvo.parts)
                  setVersaoDoEditor((v) => v + 1)
                  setVersaoDoPlanoParaTransacoes((v) => v + 1)
                  recarregarMes()
                }}
              />
              <ModalDestinosDosPotes
                aberto={destinosPotes.aberto}
                onFechar={() => setDestinosPotes({ aberto: false, focoPoteId: null })}
                partesDoPlano={plano.parts}
                contas={contas}
                metas={metas}
                focoPoteId={destinosPotes.focoPoteId}
                onContaCriada={carregarOpcoes}
                onSalvo={(salvo) => {
                  setPlano(salvo)
                  setPartesDoEditor(salvo.parts)
                  setVersaoDoEditor((v) => v + 1)
                  setVersaoDoPlanoParaTransacoes((v) => v + 1)
                  recarregarMes()
                }}
              />
            </>
          )}
        </>
      )}

      <ReceitasDoSalario
        aberto={receitasAbertas}
        onOpenChange={setReceitasAbertas}
        categorias={categorias}
        salvas={plano?.salary_categories ?? null}
        onSalvas={categoriasSalvas}
        onCategoriaCriada={carregarOpcoes}
      />

      <RevisaoDaDivisao
        recebimentoId={revisando}
        onOpenChange={fecharRevisao}
        onGerada={divisoesMudaram}
        onDesfazer={setParaDesfazer}
      />

      <DesfazerDivisao
        divisao={paraDesfazer}
        onOpenChange={(aberta) => !aberta && setParaDesfazer(null)}
        onDesfeita={() => {
          setParaDesfazer(null)
          fecharRevisao(false)
          divisoesMudaram()
        }}
      />
    </div>
  )
}
