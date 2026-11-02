"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Info } from "lucide-react"

import { CabecalhoDePagina } from "@/components/layout/cabecalho-de-pagina"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { EditorDoPlano, type ParteInicial } from "@/components/salario/EditorDoPlano"
import { EscolhaDoModelo } from "@/components/salario/EscolhaDoModelo"
import { EtapasDoPlano } from "@/components/salario/EtapasDoPlano"
import { ReceitasDoSalario, type PainelDeReceitas } from "@/components/salario/ReceitasDoSalario"
import { ResumoDoPlano } from "@/components/salario/ResumoDoPlano"
import { ComprometidoNoMes, SeuHistorico } from "@/components/salario/ReferenciasDoMes"
import { DesfazerDivisao } from "@/components/salario/DesfazerDivisao"
import { DivisoesRecentes } from "@/components/salario/DivisoesRecentes"
import { PlanoDoMes } from "@/components/salario/PlanoDoMes"
import { RevisaoDaDivisao } from "@/components/salario/RevisaoDaDivisao"
import { SalariosADividir } from "@/components/salario/SalariosADividir"
import { tratarErro } from "@/lib/erros"
import { modeloCorrespondente } from "@/lib/salario"
import { cn } from "@/lib/utils"
import { accountsService } from "@/services/accounts"
import { getCategories } from "@/services/categories"
import { goalsService } from "@/services/goals"
import { salarioService } from "@/services/salario"
import type { Account } from "@/types/accounts"
import type { Category } from "@/types/categories"
import type { Goal } from "@/types/goals"
import type {
  DivisaoDoSalario,
  ModeloDeDivisao,
  PlanoDoSalario,
  RecebimentoDoSalario,
  ReferenciasDoSalario,
} from "@/types/salario"

type TelaDoPlano = "escolha" | "editor" | "resumo"

// Leva o painel ou a seção à vista, sem animar com movimento reduzido
function mostrar(elemento: HTMLElement | null) {
  const reduzido = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  elemento?.scrollIntoView?.({ behavior: reduzido ? "auto" : "smooth", block: "start" })
}

// Conteúdo da página da gestão do salário, montado só com o recurso
// liberado (SALARIO-15, SALARIO-16)
export function GestaoDoSalario() {
  const router = useRouter()
  const paramDividir = useSearchParams().get("dividir")
  const [pendentes, setPendentes] = useState<RecebimentoDoSalario[] | null>(null)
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
  // Posição da parte cujo destino recebe o foco ao abrir o editor
  const [destinoEmFoco, setDestinoEmFoco] = useState<number | null>(null)
  // Código do modelo escolhido para o editor; null segue o plano salvo
  const [modeloEscolhido, setModeloEscolhido] = useState<string | null>(null)
  // Recebimento na revisão da divisão
  const [revisando, setRevisando] = useState<string | null>(null)
  // SALARIO-22: recebimento que espera o plano ser salvo para ir à revisão
  const [dividirDepois, setDividirDepois] = useState<string | null>(null)
  // SALARIO-45: divisão na confirmação do desfazer
  const [paraDesfazer, setParaDesfazer] = useState<DivisaoDoSalario | null>(null)
  // SALARIO-45 e SALARIO-49: divisões que ainda podem ser desfeitas
  const [recentes, setRecentes] = useState<DivisaoDoSalario[] | null>(null)
  // SALARIO-13 e SALARIO-63: o campo da simulação, o mesmo no resumo e no
  // editor, que já vem com o salário recebido mais recente
  const [valorSimulado, setValorSimulado] = useState("")
  const [recebidoAnterior, setRecebidoAnterior] = useState<string | undefined>(undefined)
  // Depois que o usuário mexe no campo, o salário recebido não o preenche mais
  const [campoTocado, setCampoTocado] = useState(false)
  const ultimoParam = useRef<string | null>(null)
  const painelDeReceitas = useRef<PainelDeReceitas>(null)
  const secaoDoPlano = useRef<HTMLElement>(null)

  // PMES-50 e PMES-51: com as entradas do mês atual confirmadas, o total do
  // mês é a base das prévias; sem elas, o salário recebido mais recente
  const valorRecebido =
    referencias?.month_salary?.amount ??
    pendentes?.reduce<RecebimentoDoSalario | null>(
      (maisRecente, r) => (!maisRecente || r.date > maisRecente.date ? r : maisRecente),
      null,
    )?.amount
  // O salário recebido pode chegar depois do plano, e a lista é relida a cada
  // divisão: o campo acompanha o mais recente só enquanto o usuário não mexeu
  // nele, para não voltar a se preencher depois de limpo
  if (valorRecebido !== recebidoAnterior) {
    setRecebidoAnterior(valorRecebido)
    if (!campoTocado) setValorSimulado(valorRecebido ?? "")
  }

  const mudarValorSimulado = (valor: string) => {
    // O campo também entrega o valor ao sair dele, sem mudança
    if (valor === valorSimulado) return
    setCampoTocado(true)
    setValorSimulado(valor)
  }

  async function carregarPendentes() {
    try {
      setPendentes(await salarioService.getPendentes())
    } catch (erro) {
      setPendentes([])
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar os salários a dividir. Tente de novo.", tentarDeNovo: carregarPendentes })
    }
  }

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

  // Plano salvo: o salário que esperava o plano vai para a revisão
  function planoSalvo(salvo: PlanoDoSalario) {
    abrirPlano(salvo)
    if (salvo.has_plan && dividirDepois) {
      setRevisando(dividirDepois)
      setDividirDepois(null)
    }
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

  // Destinos das partes e categorias de salário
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

  useEffect(() => {
    void carregarPendentes()
    void carregarRecentes()
    void carregarReferencias()
    void carregarPlano()
    void carregarOpcoes()
    // Só na abertura da página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Do aviso de nenhum salário a dividir para o painel Receitas de salário,
  // aberto e com o foco na primeira categoria
  const irParaReceitas = () => painelDeReceitas.current?.abrir()

  // SALARIO-21 e SALARIO-22: com plano, abre a revisão; sem plano, abre antes
  // a escolha do modelo
  function iniciarDivisao(recebimentoId: string, temPlano: boolean) {
    if (temPlano) {
      setRevisando(recebimentoId)
    } else {
      setDividirDepois(recebimentoId)
      setTelaDoPlano("escolha")
      mostrar(secaoDoPlano.current)
    }
  }

  // /salario?dividir=<id>, vindo do aviso do salário
  useEffect(() => {
    if (!plano || !paramDividir || paramDividir === ultimoParam.current) return
    ultimoParam.current = paramDividir
    iniciarDivisao(paramDividir, plano.has_plan)
  }, [plano, paramDividir])

  const dividir = (recebimento: RecebimentoDoSalario) => {
    if (plano) iniciarDivisao(recebimento.id, plano.has_plan)
  }

  const fecharRevisao = (aberta: boolean) => {
    if (aberta) return
    setRevisando(null)
    if (paramDividir) router.replace("/salario")
  }

  // SALARIO-14: as categorias de salário mudaram; o plano fica como está e
  // os salários a dividir são relidos com as novas categorias
  const categoriasSalvas = (salvo: PlanoDoSalario) => {
    setPlano((atual) => (atual ? { ...atual, salary_categories: salvo.salary_categories } : salvo))
    void carregarPendentes()
  }

  // O plano salvo vai para o editor, no mesmo lugar do resumo; de "Escolher
  // destino", com o foco no destino da parte
  const editarPlano = (focarDestino: number | null = null) => {
    if (!plano) return
    setPartesDoEditor(plano.parts)
    setModeloEscolhido(null)
    setDestinoEmFoco(focarDestino)
    setTelaDoPlano("editor")
    setVersaoDoEditor((v) => v + 1)
  }

  // SALARIO-02, SALARIO-03 e SALARIO-06: o modelo monta as partes no editor;
  // o plano só muda ao salvar
  const escolherModelo = (modelo: ModeloDeDivisao) => {
    setPartesDoEditor(modelo.parts)
    setModeloEscolhido(modelo.code)
    setDestinoEmFoco(null)
    setTelaDoPlano("editor")
    setVersaoDoEditor((v) => v + 1)
  }

  // O modelo que o plano salvo segue, quando tem exatamente as partes dele
  const modeloDoPlanoSalvo = plano?.has_plan ? modeloCorrespondente(plano.parts, modelos) : null

  // Status do cabeçalho: o modelo do plano salvo, ou quantas partes ele tem
  const status = !plano
    ? null
    : plano.has_plan
      ? `Plano ativo: ${modeloDoPlanoSalvo?.name ?? `${plano.parts.length} ${plano.parts.length === 1 ? "pote" : "potes"}`}`
      : "Sem plano ainda"

  return (
    <div className="space-y-6">
      <CabecalhoDePagina
        titulo="Partilha"
        apoio="Divisão do salário"
        className="pb-0"
        acoes={
          status && (
            <p className="flex items-center gap-2 text-sm text-fg-secondary">
              <span
                aria-hidden
                className={cn("h-2 w-2 rounded-full", plano?.has_plan ? "bg-inflow" : "bg-border-strong")}
              />
              {status}
            </p>
          )
        }
      />

      <SalariosADividir recebimentos={pendentes} onDividir={dividir} onEscolherReceitas={irParaReceitas} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start">
        <section ref={secaoDoPlano} aria-labelledby="seu-plano-titulo" className="space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6 lg:col-span-2 scroll-mt-24">
          <h2 id="seu-plano-titulo" className="display-s">
            Seu plano
          </h2>

          {dividirDepois && telaDoPlano === "escolha" && (
            <Alert variant="info" role="status">
              <Info aria-hidden className="h-4 w-4" />
              <AlertDescription>
                Escolha um modelo e salve o seu plano. Em seguida, a revisão da divisão do salário abre.
              </AlertDescription>
            </Alert>
          )}

          {plano && !plano.has_plan && telaDoPlano !== "resumo" && (
            <EtapasDoPlano
              etapa={telaDoPlano === "escolha" ? 2 : 3}
              categoriasDoSalario={plano.salary_categories}
              categorias={categorias}
              onEscolherReceitas={irParaReceitas}
            />
          )}

          {plano === null ? (
            <Skeleton className="h-64 w-full rounded-lg" />
          ) : telaDoPlano === "resumo" ? (
            <ResumoDoPlano
              partes={plano.parts}
              referencias={referencias}
              onEditar={() => editarPlano()}
              onTrocarModelo={() => setTelaDoPlano("escolha")}
              codigoDoModelo={modeloDoPlanoSalvo?.code}
              onEscolherDestino={editarPlano}
              valorSimulado={valorSimulado}
              onValorSimulado={mudarValorSimulado}
              valorRecebido={valorRecebido}
            />
          ) : telaDoPlano === "escolha" ? (
            <EscolhaDoModelo
              modelos={modelos}
              referencias={referencias}
              onEscolher={escolherModelo}
              onCancelar={plano.has_plan ? () => abrirPlano(plano) : undefined}
              temPlanoSalvo={plano.has_plan}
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
              valorSimulado={valorSimulado}
              onValorSimulado={mudarValorSimulado}
              valorRecebido={valorRecebido}
              onSalvo={planoSalvo}
              onTrocarModelo={() => setTelaDoPlano("escolha")}
              onCancelar={plano.has_plan ? () => abrirPlano(plano) : undefined}
            />
          )}
        </section>

        <aside aria-label="Entradas e referências do mês" className="space-y-6">
          <ReceitasDoSalario
            ref={painelDeReceitas}
            categorias={categorias}
            salvas={plano?.salary_categories ?? null}
            temSalarioADividir={pendentes === null ? null : pendentes.length > 0}
            onSalvas={categoriasSalvas}
          />
          <ComprometidoNoMes referencias={referencias} />
          <SeuHistorico referencias={referencias} />
          <DivisoesRecentes divisoes={recentes} onDesfazer={setParaDesfazer} />
        </aside>
      </div>

      {/* PLANO-14 a PLANO-37: o plano do mês, relido quando as partes do plano
          de divisão mudam */}
      {plano && (
        <PlanoDoMes
          key={plano.parts.map((p) => p.id).join(",")}
          temPlano={plano.has_plan}
          partesDoPlano={plano.parts}
          onIrParaPlano={() => {
            if (!plano.has_plan) setTelaDoPlano("escolha")
            mostrar(secaoDoPlano.current)
          }}
        />
      )}

      <RevisaoDaDivisao
        recebimentoId={revisando}
        onOpenChange={fecharRevisao}
        onGerada={() => {
          void carregarPendentes()
          void carregarRecentes()
        }}
        onDesfazer={setParaDesfazer}
      />

      <DesfazerDivisao
        divisao={paraDesfazer}
        onOpenChange={(aberta) => !aberta && setParaDesfazer(null)}
        onDesfeita={() => {
          // SALARIO-47: o salário volta à lista de salários a dividir, e a
          // divisão sai das divisões recentes
          setParaDesfazer(null)
          fecharRevisao(false)
          void carregarPendentes()
          void carregarRecentes()
        }}
      />
    </div>
  )
}
