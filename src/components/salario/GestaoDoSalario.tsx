"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ChevronLeft, ChevronRight, Info, ListPlus, Lock, PencilLine, Settings2, Shuffle, SlidersHorizontal, Pencil } from "lucide-react"

import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AplicacaoDoMes } from "@/components/salario/AplicacaoDoMes"
import { BarraDeAcaoDoMes } from "@/components/salario/BarraDeAcaoDoMes"
import { DesfazerDivisao } from "@/components/salario/DesfazerDivisao"
import { destinoDe } from "@/components/salario/DestinoDaEntrada"
import { EditorDoPlano, type ParteInicial } from "@/components/salario/EditorDoPlano"
import { EntradasDoMes } from "@/components/salario/EntradasDoMes"
import { EscolhaDoModelo } from "@/components/salario/EscolhaDoModelo"
import { Etapa, EtapaEsperando } from "@/components/salario/Etapa"
import { FluxoDoSalario } from "@/components/salario/FluxoDoSalario"
import { GastoPlanejadoForm } from "@/components/salario/GastoPlanejadoForm"
import { ETAPAS_DO_FLUXO, IndicadorDeEtapas, etapasDoFluxo, irParaEtapa, proximaAcao } from "@/components/salario/IndicadorDeEtapas"
import { PadroesDeGasto } from "@/components/salario/PadroesDeGasto"
import { PotesDoMes, categoriasDoMes } from "@/components/salario/PotesDoMes"
import { QuadroDoMes } from "@/components/salario/QuadroDoMes"
import { ReceitasDoSalario } from "@/components/salario/ReceitasDoSalario"
import { ResumoDoPlano } from "@/components/salario/ResumoDoPlano"
import { RevisaoDaDivisao } from "@/components/salario/RevisaoDaDivisao"
import { TotalDoMes } from "@/components/salario/TotalDoMes"
import { ComprometidoDoMes } from "@/components/salario/ComprometidoDoMes"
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

// A Partilha num fluxo só, por mês (fluxo.md, AD-064): Plano → Entradas →
// Potes → Aplicação, cada etapa com o estado dela, e a barra fixa com a
// próxima ação. Montada só com o recurso liberado (SALARIO-15, SALARIO-16).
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
  // Troca a cada modelo escolhido ou plano salvo, para o editor recomeçar
  const [versaoDoEditor, setVersaoDoEditor] = useState(0)
  // Posição do pote cujo destino recebe o foco ao abrir o editor
  const [destinoEmFoco, setDestinoEmFoco] = useState<number | null>(null)
  // Código do modelo escolhido para o editor; null segue o plano salvo
  const [modeloEscolhido, setModeloEscolhido] = useState<string | null>(null)

  // O plano do mês (etapas 2 a 4)
  const [planoDoMes, setPlanoDoMes] = useState<PlanoDoMes | null>(null)
  const [mes, setMes] = useState<MesDoPlano | null>(null)
  // O mês atual, para saber até onde se pode avançar (o seguinte)
  const [atual, setAtual] = useState<MesDoPlano | null>(null)
  const [travadoPelaApi, setTravadoPelaApi] = useState<ChaveDeRecurso | null>(null)
  const [acabouDeAplicar, setAcabouDeAplicar] = useState(false)
  const pedido = useRef(0)

  // Painéis
  const [entradasAbertas, setEntradasAbertas] = useState(false)
  const [receitasAbertas, setReceitasAbertas] = useState(false)
  const [padroesAbertos, setPadroesAbertos] = useState(false)
  const [gastoAberto, setGastoAberto] = useState(false)
  const [gastoEmFoco, setGastoEmFoco] = useState<GastoPlanejado | null>(null)

  // A entrada na revisão da divisão
  const [revisando, setRevisando] = useState<string | null>(null)
  // SALARIO-22: entrada que espera o plano ser salvo para ir à revisão
  const [dividirDepois, setDividirDepois] = useState<string | null>(null)
  // SALARIO-45: divisão na confirmação do desfazer
  const [paraDesfazer, setParaDesfazer] = useState<DivisaoDoSalario | null>(null)
  // SALARIO-45 e SALARIO-49: divisões que ainda podem ser desfeitas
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

  // Destinos dos potes e categorias de salário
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
      const lido = await salarioService.getPlanoDoMes(alvo ?? undefined)
      // Sem o mês na resposta, não há plano do mês para mostrar
      if (numero !== pedido.current || typeof lido?.year !== "number") return
      setPlanoDoMes(lido)
      setMes({ year: lido.year, month: lido.month })
      if (lido.is_current_month) setAtual({ year: lido.year, month: lido.month })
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
    void carregarRecentes()
    void carregarReferencias()
    void carregarPlano()
    void carregarOpcoes()
    // Só na abertura da página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (podeCarregarOMes) void carregarMes(null)
    // Na abertura e quando o acesso fica conhecido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podeCarregarOMes])

  const irParaMes = (alvo: MesDoPlano) => {
    setMes(alvo)
    setAcabouDeAplicar(false)
    void carregarMes(alvo)
  }

  // SALARIO-21 e SALARIO-22: com plano, abre a revisão; sem plano, abre antes
  // a escolha do modelo
  function iniciarDivisao(entradaId: string, temPlano: boolean) {
    if (temPlano) {
      setRevisando(entradaId)
    } else {
      setDividirDepois(entradaId)
      setTelaDoPlano("escolha")
      irParaEtapa(ETAPAS_DO_FLUXO[0].id)
    }
  }

  // /salario?dividir=<id>, vindo do aviso do salário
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

  // Depois de dividir ou desfazer, o plano do mês (o estado de cada entrada)
  // e as divisões são relidos
  const divisoesMudaram = () => {
    recarregarMes()
    void carregarRecentes()
  }

  // Plano salvo: o mês é relido com os potes novos, e a entrada que esperava
  // o plano vai para a revisão
  function planoSalvo(salvo: PlanoDoSalario) {
    abrirPlano(salvo)
    recarregarMes()
    if (salvo.has_plan && dividirDepois) {
      setRevisando(dividirDepois)
      setDividirDepois(null)
    }
  }

  // SALARIO-14: as categorias de salário mudaram; o plano fica como está e a
  // sugestão das entradas do mês é relida
  const categoriasSalvas = (salvo: PlanoDoSalario) => {
    setPlano((atualPlano) => (atualPlano ? { ...atualPlano, salary_categories: salvo.salary_categories } : salvo))
    recarregarMes()
  }

  // O plano salvo vai para o editor, no mesmo lugar do resumo; de "Escolher
  // para onde vai", com o foco no destino do pote
  const editarPlano = (focarDestino: number | null = null) => {
    if (!plano) return
    setPartesDoEditor(plano.parts)
    setModeloEscolhido(null)
    setDestinoEmFoco(focarDestino)
    setTelaDoPlano("editor")
    setVersaoDoEditor((v) => v + 1)
  }

  // SALARIO-02, SALARIO-03 e SALARIO-06: o modelo monta os potes no editor;
  // o plano só muda ao salvar
  const escolherModelo = (modelo: ModeloDeDivisao) => {
    setPartesDoEditor(modelo.parts)
    setModeloEscolhido(modelo.code)
    setDestinoEmFoco(null)
    setTelaDoPlano("editor")
    setVersaoDoEditor((v) => v + 1)
  }

  const abrirGasto = (gasto: GastoPlanejado | null) => {
    setGastoEmFoco(gasto)
    setGastoAberto(true)
  }

  // O modelo que o plano salvo segue, quando tem exatamente os potes dele
  const modeloDoPlanoSalvo = plano?.has_plan ? modeloCorrespondente(plano.parts, modelos) : null
  const temPlano = plano ? plano.has_plan : null
  const comMes = temPlano && !travado && planoDoMes?.has_plan && mes ? planoDoMes : null
  const etapas = etapasDoFluxo(temPlano, travado ? null : planoDoMes)
  const proxima = travado ? null : proximaAcao(comMes)
  const mesNaTela = mes ?? mesDeHoje()
  const proximoBloqueado = !mes || !atual || !depoisDe(somarMeses(atual, 1), mes)
  const nomeDoMesNaTela = nomeDoMes(mesNaTela.month)
  const salarioDoMes = comMes?.total ? { month: comMes.month, amount: comMes.total } : referencias?.month_salary
  const ordem = (n: number) => (reduzido ? null : n)
  // AD-066: os potes do plano do mês, para o destino de cada entrada
  const potesDoMes = (comMes?.parts ?? []).map(({ id, name }) => ({ id, name }))

  // O que as etapas 2 a 4 mostram quando ainda não há o que mostrar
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
    <div className="mx-auto w-full max-w-[1080px] space-y-12">
      <div className={reduzido ? "space-y-6" : "animate-az-enter space-y-6"}>
        <CabecalhoDePagina
          titulo="Partilha"
          apoio="O salário do mês, do plano até o dinheiro em cada pote"
          className="pb-0"
          periodo={seletorDoMes}
        />
        {!travado && (
          <QuadroDoMes
            temPlano={temPlano}
            partesDoPlano={plano?.parts}
            planoDoMes={planoDoMes}
            mes={mesNaTela}
            referencias={referencias}
            onDividir={dividir}
            onConfirmarEntradas={() => setEntradasAbertas(true)}
          />
        )}
        <IndicadorDeEtapas etapas={etapas} />
        {comMes && !comMes.editable && (
          <p className="flex items-center gap-2 text-[14px] text-fg-secondary">
            <Lock aria-hidden className="h-4 w-4" />
            Mês passado: só leitura.
          </p>
        )}
        {/* AD-069: o que já tem dono no mês, antes das etapas */}
        {comMes?.committed && mes && (
          <ComprometidoDoMes
            comprometido={comMes.committed}
            total={comMes.total ?? null}
            mes={mes}
            editavel={comMes.editable}
            onPlano={setPlanoDoMes}
          />
        )}
      </div>

      {/* 1. Plano */}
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
              codigoDoModelo={modeloDoPlanoSalvo?.code}
              salarioDoMes={salarioDoMes}
              mediaDoSalario={referencias?.history.salary_average}
              onEscolherDestino={editarPlano}
            />
          ) : telaDoPlano === "escolha" ? (
            <EscolhaDoModelo
              modelos={modelos}
              referencias={referencias}
              onEscolher={escolherModelo}
              onCancelar={plano.has_plan ? () => abrirPlano(plano) : undefined}
              temPlanoSalvo={plano.has_plan}
              partilhaCompleta={partilhaCompleta}
            />
          ) : (
            <EditorDoPlano
              key={versaoDoEditor}
              partesIniciais={partesDoEditor}
              focarDestino={destinoEmFoco}
              codigoDoModelo={modeloEscolhido ?? modeloDoPlanoSalvo?.code}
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

      {/* 2. Entradas */}
      <Etapa
        id={ETAPAS_DO_FLUXO[1].id}
        numero={2}
        titulo="Entradas"
        explicacao="As receitas que pagam este mês. A soma delas é o salário do mês."
        estado={etapas[1].estado}
        situacao={etapas[1].texto}
        ordem={ordem(2)}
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
            onPlano={setPlanoDoMes}
            potes={potesDoMes}
            contasBancarias={contas}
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

      {/* 3. Potes */}
      <Etapa
        id={ETAPAS_DO_FLUXO[2].id}
        numero={3}
        titulo="Potes"
        explicacao={`Quanto cabe em cada pote em ${nomeDoMesNaTela} e o previsto das categorias que saem dele.`}
        estado={etapas[2].estado}
        situacao={etapas[2].texto}
        ordem={ordem(3)}
        acoes={
          comMes && (
            <>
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
            codigoDoModelo={modeloDoPlanoSalvo?.code}
            contasBancarias={contas}
            onPlano={setPlanoDoMes}
            onMudou={recarregarMes}
            onAbrirGasto={abrirGasto}
          />
        ) : (
          esperando("Os potes aparecem aqui depois que o plano estiver salvo.")
        )}
      </Etapa>

      {/* 4. Aplicação */}
      <Etapa
        id={ETAPAS_DO_FLUXO[3].id}
        numero={4}
        titulo="Aplicação"
        explicacao="Leve o previsto para as Rotas e o dinheiro de cada entrada para as contas dos potes."
        estado={etapas[3].estado}
        situacao={etapas[3].texto}
        ordem={ordem(4)}
      >
        {comMes && mes ? (
          <AplicacaoDoMes
            plano={comMes}
            mes={mes}
            onPlano={setPlanoDoMes}
            acabouDeAplicar={acabouDeAplicar}
            reduzido={reduzido}
            onAplicado={() => setAcabouDeAplicar(true)}
            onDividir={dividir}
            divisoes={recentes}
            onDesfazer={setParaDesfazer}
          />
        ) : (
          esperando("Com o plano salvo, aqui você aplica os limites nas Rotas e divide o dinheiro nos potes.")
        )}
      </Etapa>

      {/* A barra fixa ocupa o seu espaço no fim da página, sem cobrir o conteúdo */}
      {comMes && mes && (
        <BarraDeAcaoDoMes
          plano={comMes}
          mes={mes}
          proxima={proxima}
          editandoPlano={telaDoPlano === "editor"}
          onPlano={setPlanoDoMes}
          onAplicado={() => setAcabouDeAplicar(true)}
          onDividir={dividir}
          onConfirmarEntradas={() => setEntradasAbertas(true)}
        />
      )}

      {comMes && mes && (
        <>
          <EntradasDoMes
            aberto={entradasAbertas}
            onOpenChange={setEntradasAbertas}
            mes={mes}
            editavel={comMes.editable}
            onPlano={setPlanoDoMes}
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
          // SALARIO-47: a entrada volta a "A dividir", e a divisão sai das
          // divisões recentes
          setParaDesfazer(null)
          fecharRevisao(false)
          divisoesMudaram()
        }}
      />
    </div>
  )
}
