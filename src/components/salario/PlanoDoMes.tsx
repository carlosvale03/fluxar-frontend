"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { LayoutGroup } from "framer-motion"
import { CheckCircle2, ChevronLeft, ChevronRight, Info, ListPlus, Lock, SlidersHorizontal } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ADistribuir } from "@/components/salario/ADistribuir"
import { AssistenteDoPlano, CONFIGURACAO_SALVA } from "@/components/salario/AssistenteDoPlano"
import { BarraDeAcaoDoMes } from "@/components/salario/BarraDeAcaoDoMes"
import { EntradasDoMes } from "@/components/salario/EntradasDoMes"
import { EtapasDoMes, type LugarDoMes } from "@/components/salario/EtapasDoMes"
import { FluxoDoSalario } from "@/components/salario/FluxoDoSalario"
import { ForaDosPotes } from "@/components/salario/ForaDosPotes"
import { GastoPlanejadoForm } from "@/components/salario/GastoPlanejadoForm"
import { PadroesDeGasto } from "@/components/salario/PadroesDeGasto"
import { PoteDoMes, type CategoriaParaOPote } from "@/components/salario/PoteDoMes"
import { TotalDoMes } from "@/components/salario/TotalDoMes"
import { usePlan } from "@/hooks/use-plan"
import { useMovimentoReduzido, useTelaEstreita } from "@/hooks/use-midia"
import { nomeDoMes } from "@/lib/datas"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { textoDoPercentual } from "@/lib/salario"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { ChaveDeRecurso } from "@/types/planos"
import type { GastoPlanejado, MesDoPlano, ParteDoPlano, PlanoDoMes as Plano } from "@/types/salario"

export const SEM_PLANO_DE_DIVISAO = "Salve um plano de divisão para planejar as partes."

// PLANO-31: os dois recursos que o planejamento exige, com o nome do glossário
const RECURSOS: { chave: ChaveDeRecurso; nome: string }[] = [
  { chave: "gestao_do_salario", nome: "Partilha" },
  { chave: "orcamentos", nome: "Rotas" },
]

const ID_DO_TITULO = "plano-do-mes-titulo"

function rotuloDoMes({ year, month }: MesDoPlano): string {
  const nome = nomeDoMes(month)
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${year}`
}

function somarMeses({ year, month }: MesDoPlano, quantos: number): MesDoPlano {
  const indice = year * 12 + (month - 1) + quantos
  return { year: Math.floor(indice / 12), month: (indice % 12) + 1 }
}

const depoisDe = (a: MesDoPlano, b: MesDoPlano) => a.year * 12 + a.month > b.year * 12 + b.month

// A regra do pote no plano de divisão: "55%" ou "R$ 500,00"
function regraDaParte(parte: ParteDoPlano | undefined): string | null {
  if (!parte) return null
  return parte.rule_type === "PERCENT" ? textoDoPercentual(paraCentavos(parte.value)) : formatarMoeda(parte.value)
}

// O recurso do 403 de trava (`plan_locked`), ou null quando o erro é outro
function recursoTravado(erro: unknown): ChaveDeRecurso | null {
  const resposta = (erro as { response?: { status?: number; data?: Record<string, unknown> } } | null)?.response
  const dados = resposta?.data
  if (resposta?.status !== 403 || dados?.code !== "plan_locked") return null
  return (typeof dados.feature === "string" ? dados.feature : "gestao_do_salario") as ChaveDeRecurso
}

function Travado({ recurso }: { recurso: ChaveDeRecurso }) {
  const nome = RECURSOS.find((r) => r.chave === recurso)?.nome ?? recurso
  return (
    <div
      role="note"
      className="flex flex-wrap items-center gap-2 rounded-r-md border border-border border-l-[3px] border-l-warn bg-card px-3 py-2 text-sm text-fg-secondary"
    >
      <Lock className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
      <span>O plano do mês precisa do recurso {nome}, que não está disponível no seu plano.</span>
      <Link href="/planos" className="ml-auto font-semibold text-gold-line underline underline-offset-2">
        Ver planos
      </Link>
    </div>
  )
}

// PMES-62 (motion-enter): cada bloco entra subindo 10px, 50ms depois do
// anterior; com movimento reduzido, já aparece pronto
function Bloco({
  ordem,
  reduzido,
  nome,
  children,
  className,
}: {
  ordem: number
  reduzido: boolean
  nome: string
  children: ReactNode
  className?: string
}) {
  return (
    <div
      data-bloco={nome}
      className={cn(!reduzido && "animate-az-enter", className)}
      style={reduzido ? undefined : { animationDelay: `${ordem * 50}ms` }}
    >
      {children}
    </div>
  )
}

interface PlanoDoMesProps {
  // Se há plano de divisão salvo
  temPlano: boolean
  // As partes do plano de divisão salvo, para a regra de cada pote
  partesDoPlano?: ParteDoPlano[]
  // Leva ao plano de divisão, para salvar um
  onIrParaPlano: () => void
}

// PMES-14, PMES-25 e PMES-62 (com PLANO-25 e PLANO-31): o plano do mês numa
// coluna, com os blocos entrando em sequência: o mês e as etapas, o salário
// com o fluxo, "A distribuir", os potes, "Fora dos potes" e a barra de ação.
// O mês atual e o seguinte se planejam; os anteriores, só leitura.
export function PlanoDoMes({ temPlano, partesDoPlano, onIrParaPlano }: PlanoDoMesProps) {
  const { podeUsar } = usePlan()
  const faltando = RECURSOS.find((r) => podeUsar(r.chave) === false)?.chave ?? null
  const acessoCarregado = RECURSOS.every((r) => podeUsar(r.chave) !== null)
  const podeCarregar = temPlano && acessoCarregado && !faltando
  const reduzido = useMovimentoReduzido()
  const estreita = useTelaEstreita()

  const [plano, setPlano] = useState<Plano | null>(null)
  const [mes, setMes] = useState<MesDoPlano | null>(null)
  // O mês atual, para saber até onde se pode avançar (o seguinte)
  const [atual, setAtual] = useState<MesDoPlano | null>(null)
  const [travadoPelaApi, setTravadoPelaApi] = useState<ChaveDeRecurso | null>(null)
  const [entradasAbertas, setEntradasAbertas] = useState(false)
  const [padroesAbertos, setPadroesAbertos] = useState(false)
  const [gastoAberto, setGastoAberto] = useState(false)
  const [gastoEmFoco, setGastoEmFoco] = useState<GastoPlanejado | null>(null)
  // PMES-44 e PMES-45: o assistente fechado nesta visita, e se foi concluído
  const [assistenteFechado, setAssistenteFechado] = useState(false)
  const [configuracaoSalva, setConfiguracaoSalva] = useState(false)
  // Só a resposta do último mês pedido entra na tela
  const pedido = useRef(0)
  const blocoADistribuir = useRef<HTMLDivElement>(null)
  const blocoDosPotes = useRef<HTMLDivElement>(null)

  async function carregar(alvo: MesDoPlano | null) {
    const numero = ++pedido.current
    try {
      const lido = await salarioService.getPlanoDoMes(alvo ?? undefined)
      if (numero !== pedido.current) return
      setPlano(lido)
      setMes({ year: lido.year, month: lido.month })
      if (lido.is_current_month) setAtual({ year: lido.year, month: lido.month })
    } catch (erro) {
      if (numero !== pedido.current) return
      const recurso = recursoTravado(erro)
      if (recurso) {
        setTravadoPelaApi(recurso)
        return
      }
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar o plano do mês. Tente de novo.", tentarDeNovo: () => carregar(alvo) })
    }
  }

  useEffect(() => {
    if (podeCarregar) void carregar(null)
    // Na abertura e quando o acesso fica conhecido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podeCarregar])

  const irPara = (alvo: MesDoPlano) => {
    setMes(alvo)
    void carregar(alvo)
  }

  const recarregar = () => mes && carregar(mes)

  const abrirGasto = (gasto: GastoPlanejado | null) => {
    setGastoEmFoco(gasto)
    setGastoAberto(true)
  }

  // PMES-46: cada pendência das etapas leva ao lugar dela
  const irParaLugar = (lugar: LugarDoMes) => {
    if (lugar.bloco === "entradas") {
      setEntradasAbertas(true)
      return
    }
    const alvo =
      lugar.bloco === "a-distribuir"
        ? blocoADistribuir.current
        : blocoDosPotes.current?.querySelector<HTMLElement>(`[data-pote-id="${lugar.id}"]`)
    alvo?.scrollIntoView?.({ behavior: reduzido ? "auto" : "smooth", block: "center" })
    alvo?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true })
  }

  const travado = faltando ?? travadoPelaApi
  const comPlano = plano?.has_plan === true
  const editavel = comPlano && plano.editable
  const partes = plano?.parts ?? []
  const potes = partes.map((p) => ({ id: p.id, name: p.name }))
  const aDistribuir = plano?.to_distribute ?? []
  const fora = plano?.unassigned
  // Todas as categorias do mês, com o pote atual de cada uma
  const categorias: CategoriaParaOPote[] = [
    ...partes.flatMap((p) => p.categories.map((c) => ({ id: c.category, name: c.category_name, part: p.id }))),
    ...[...(fora?.categories ?? []), ...(fora?.without_forecast ?? [])].map((c) => ({
      id: c.category,
      name: c.category_name,
      part: null,
    })),
    ...aDistribuir.map((c) => ({ id: c.category, name: c.category_name, part: undefined })),
  ].sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))
  const proximoBloqueado = !mes || !atual || !depoisDe(somarMeses(atual, 1), mes)

  const conteudo = () => {
    if (travado) return <Travado recurso={travado} />
    if (!temPlano || (plano && !plano.has_plan)) {
      return (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed border-border-strong p-4 text-sm">
          <Info aria-hidden className="h-4 w-4 shrink-0 text-info" />
          <p className="flex-1">{SEM_PLANO_DE_DIVISAO}</p>
          <Button variant="outline" size="sm" onClick={onIrParaPlano}>
            Ir para o plano
          </Button>
        </div>
      )
    }
    if (!plano || !mes) return <Skeleton className="h-48 w-full rounded-lg" />

    // PMES-40: na primeira vez, o assistente ocupa a seção
    if (plano.first_time && plano.editable && !assistenteFechado) {
      return (
        <AssistenteDoPlano
          plano={plano}
          mes={mes}
          onPlano={setPlano}
          onRecarregar={recarregar}
          reduzido={reduzido}
          onFechar={(concluido) => {
            setAssistenteFechado(true)
            setConfiguracaoSalva(concluido)
          }}
        />
      )
    }

    return (
      // A transição de layout leva a categoria de "A distribuir" até o pote
      <LayoutGroup>
        <div className="flex flex-col gap-5">
          {/* PMES-45 */}
          {configuracaoSalva && (
            <p role="status" className="flex items-center gap-2 rounded-md bg-inflow/10 px-3 py-2 text-sm text-fg">
              <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0 text-inflow" />
              {CONFIGURACAO_SALVA}
            </p>
          )}

          <Bloco ordem={0} reduzido={reduzido} nome="etapas" className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" aria-label="Mês anterior" onClick={() => irPara(somarMeses(mes, -1))}>
                  <ChevronLeft aria-hidden />
                </Button>
                <p className="display-m min-w-48 text-center" aria-live="polite">
                  {rotuloDoMes(mes)}
                </p>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Próximo mês"
                  disabled={proximoBloqueado}
                  onClick={() => irPara(somarMeses(mes, 1))}
                >
                  <ChevronRight aria-hidden />
                </Button>
              </div>
              <EtapasDoMes plano={plano} onIrPara={irParaLugar} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setPadroesAbertos(true)}>
                <SlidersHorizontal aria-hidden /> Padrões de gasto
              </Button>
              {editavel && (
                <Button variant="ghost" size="sm" onClick={() => abrirGasto(null)}>
                  <ListPlus aria-hidden /> Novo gasto planejado
                </Button>
              )}
              {!plano.editable && (
                <p className="ml-auto flex items-center gap-2 text-sm text-fg-secondary">
                  <Lock aria-hidden className="h-3.5 w-3.5" />
                  Mês passado: só leitura.
                </p>
              )}
            </div>
          </Bloco>

          <Bloco ordem={1} reduzido={reduzido} nome="total">
            <TotalDoMes
              plano={plano}
              mes={mes}
              editavel={editavel}
              onEscolherEntradas={() => setEntradasAbertas(true)}
              onPlano={setPlano}
            >
              {plano.total && (
                <FluxoDoSalario
                  total={plano.total}
                  entradas={plano.incomes ?? []}
                  potes={partes.map((p) => ({ id: p.id, name: p.name, amount: p.amount }))}
                />
              )}
            </TotalDoMes>
          </Bloco>

          {aDistribuir.length > 0 && (
            <Bloco ordem={2} reduzido={reduzido} nome="a-distribuir">
              <div ref={blocoADistribuir} className="scroll-mt-24">
                <ADistribuir categorias={aDistribuir} potes={potes} editavel={editavel} onMudou={recarregar} />
              </div>
            </Bloco>
          )}

          <Bloco ordem={3} reduzido={reduzido} nome="potes" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="display-s">Potes</p>
              <p className="text-xs text-fg-muted">O previsto de cada categoria vem dos últimos meses e vale só para este mês.</p>
            </div>
            <div ref={blocoDosPotes} className="flex flex-col gap-3">
              {partes.map((parte, indice) => (
                <div key={parte.id} data-pote-id={parte.id} className="scroll-mt-24">
                  <PoteDoMes
                    parte={parte}
                    indice={indice}
                    regra={regraDaParte(partesDoPlano?.find((p) => p.id === parte.id))}
                    potes={potes}
                    categorias={categorias}
                    mes={mes}
                    editavel={editavel}
                    onPlano={setPlano}
                    onMovida={recarregar}
                    onAbrirGasto={abrirGasto}
                    abertoDeInicio={!estreita && parte.categories.length > 0}
                  />
                </div>
              ))}
            </div>
          </Bloco>

          {fora && (
            <Bloco ordem={4} reduzido={reduzido} nome="fora-dos-potes" className="empty:hidden">
              <ForaDosPotes
                grupo={fora}
                potes={potes}
                mes={mes}
                editavel={editavel}
                onPlano={setPlano}
                onMovida={recarregar}
                onAbrirGasto={abrirGasto}
              />
            </Bloco>
          )}

          <EntradasDoMes
            aberto={entradasAbertas}
            onOpenChange={setEntradasAbertas}
            mes={mes}
            editavel={editavel}
            onPlano={setPlano}
          />
          <PadroesDeGasto aberto={padroesAbertos} onOpenChange={setPadroesAbertos} mes={mes} />
          <GastoPlanejadoForm
            aberto={gastoAberto}
            onOpenChange={setGastoAberto}
            mes={mes}
            categorias={categorias.map(({ id, name }) => ({ id, name }))}
            gasto={gastoEmFoco}
            onPlano={setPlano}
          />

          {/* PMES-61: fixa no rodapé enquanto a seção está na tela */}
          <BarraDeAcaoDoMes plano={plano} mes={mes} onPlano={setPlano} />
        </div>
      </LayoutGroup>
    )
  }

  return (
    <section aria-labelledby={ID_DO_TITULO} className="space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6">
      <div className="space-y-1">
        <h2 id={ID_DO_TITULO} className="display-s">
          Plano do mês
        </h2>
        <p className="text-sm text-muted-foreground">Quanto entrou, para onde vai, o que falta decidir e o que fazer agora</p>
      </div>
      {conteudo()}
    </section>
  )
}
