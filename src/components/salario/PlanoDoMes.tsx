"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { CheckCircle2, ChevronLeft, ChevronRight, Info, ListPlus, Lock, SlidersHorizontal } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { Skeleton } from "@/components/ui/skeleton"
import { GastoPlanejadoForm } from "@/components/salario/GastoPlanejadoForm"
import { PadroesDeGasto } from "@/components/salario/PadroesDeGasto"
import { ParteDoMes, SemParte } from "@/components/salario/ParteDoMes"
import { usePlan } from "@/hooks/use-plan"
import { nomeDoMes } from "@/lib/datas"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { salarioService } from "@/services/salario"
import type { ChaveDeRecurso } from "@/types/planos"
import type { GastoPlanejado, MesDoPlano, OrigemDoTotal, PlanoDoMes as Plano } from "@/types/salario"

export const SEM_PLANO_DE_DIVISAO = "Salve um plano de divisão para planejar as partes."

// PLANO-31: os dois recursos que o planejamento exige, com o nome do glossário
const RECURSOS: { chave: ChaveDeRecurso; nome: string }[] = [
  { chave: "gestao_do_salario", nome: "Partilha" },
  { chave: "orcamentos", nome: "Rotas" },
]

// PLANO-15 a PLANO-17: de onde vem o total do mês
const ORIGENS: Record<OrigemDoTotal, string> = {
  salario: "Soma dos salários do mês",
  estimativa: "Estimativa pela média dos últimos meses",
  informado: "Valor que você informou",
}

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

interface PlanoDoMesProps {
  // Se há plano de divisão salvo
  temPlano: boolean
  // Leva ao plano de divisão, para salvar um
  onIrParaPlano: () => void
}

// PLANO-14 a PLANO-37 na Partilha: o plano do mês com o total, as partes, o
// valor esperado, os padrões de gasto, os gastos planejados e a aplicação
// nas Rotas. O mês atual e o seguinte se planejam; os anteriores, só leitura.
export function PlanoDoMes({ temPlano, onIrParaPlano }: PlanoDoMesProps) {
  const { podeUsar } = usePlan()
  const faltando = RECURSOS.find((r) => podeUsar(r.chave) === false)?.chave ?? null
  const acessoCarregado = RECURSOS.every((r) => podeUsar(r.chave) !== null)
  const podeCarregar = temPlano && acessoCarregado && !faltando

  const [plano, setPlano] = useState<Plano | null>(null)
  const [mes, setMes] = useState<MesDoPlano | null>(null)
  // O mês atual, para saber até onde se pode avançar (o seguinte)
  const [atual, setAtual] = useState<MesDoPlano | null>(null)
  const [travadoPelaApi, setTravadoPelaApi] = useState<ChaveDeRecurso | null>(null)
  const [valorEsperado, setValorEsperado] = useState("")
  const [aplicando, setAplicando] = useState(false)
  const [padroesAbertos, setPadroesAbertos] = useState(false)
  const [gastoAberto, setGastoAberto] = useState(false)
  const [gastoEmFoco, setGastoEmFoco] = useState<GastoPlanejado | null>(null)
  // Só a resposta do último mês pedido entra na tela
  const pedido = useRef(0)

  async function carregar(alvo: MesDoPlano | null) {
    const numero = ++pedido.current
    try {
      const lido = await salarioService.getPlanoDoMes(alvo ?? undefined)
      if (numero !== pedido.current) return
      setPlano(lido)
      setMes({ year: lido.year, month: lido.month })
      setValorEsperado(lido.expected_amount ?? "")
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

  const atualizar = (novo: Plano) => {
    setPlano(novo)
    setValorEsperado(novo.expected_amount ?? "")
  }

  const salvarValorEsperado = async () => {
    if (!mes) return
    try {
      atualizar(await salarioService.salvarValorEsperado(mes, valorEsperado || null))
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível salvar o valor esperado. Tente de novo." })
    }
  }

  const aplicar = async () => {
    if (!mes) return
    setAplicando(true)
    try {
      atualizar(await salarioService.aplicar(mes))
      toast.success("Plano aplicado nas Rotas.")
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível aplicar o plano nas Rotas. Tente de novo.", tentarDeNovo: aplicar })
    } finally {
      setAplicando(false)
    }
  }

  const abrirGasto = (gasto: GastoPlanejado | null) => {
    setGastoEmFoco(gasto)
    setGastoAberto(true)
  }

  const travado = faltando ?? travadoPelaApi
  const comPlano = plano?.has_plan === true
  const editavel = comPlano && plano.editable
  const partes = plano?.parts ?? []
  const categorias = [
    ...partes.flatMap((p) => p.categories),
    ...(plano?.unassigned?.categories ?? []),
    ...(plano?.unassigned?.without_forecast ?? []),
  ]
    .map((c) => ({ id: c.category, name: c.category_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))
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

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => irPara(somarMeses(mes, -1))}>
              <ChevronLeft aria-hidden />
            </Button>
            <p className="min-w-40 text-center font-medium" aria-live="polite">
              {rotuloDoMes(mes)}
            </p>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Próximo mês"
              disabled={proximoBloqueado}
              onClick={() => irPara(somarMeses(mes, 1))}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setPadroesAbertos(true)}>
              <SlidersHorizontal aria-hidden /> Padrões de gasto
            </Button>
            {editavel && (
              <Button variant="outline" size="sm" onClick={() => abrirGasto(null)}>
                <ListPlus aria-hidden /> Novo gasto planejado
              </Button>
            )}
          </div>
        </div>

        {!plano.editable && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Lock aria-hidden className="h-3.5 w-3.5" />
            Mês passado: só leitura.
          </p>
        )}

        <div className="space-y-2 rounded-md bg-elevated p-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-muted-foreground">Total do mês</span>
            <span className="value-l">{plano.total ? formatarMoeda(plano.total) : "—"}</span>
          </div>
          {plano.total_origin && <p className="text-xs text-muted-foreground">{ORIGENS[plano.total_origin]}</p>}
          {editavel && (plano.total === null || plano.total === undefined || plano.total_origin === "informado") && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label htmlFor="valor-esperado-do-mes" className="text-sm font-medium">
                Quanto você espera receber neste mês
              </label>
              <MoneyInput
                id="valor-esperado-do-mes"
                value={valorEsperado}
                onValueChange={(valor) => setValorEsperado(valor ?? "")}
                className="h-9 w-36 rounded-md tabular-nums"
              />
              <Button size="sm" aria-label="Salvar valor esperado" onClick={salvarValorEsperado}>
                Salvar
              </Button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {partes.map((parte) => (
            <ParteDoMes
              key={parte.id}
              parte={parte}
              partes={partes}
              mes={mes}
              editavel={editavel}
              onPlano={atualizar}
              onMovida={recarregar}
              onAbrirGasto={abrirGasto}
            />
          ))}
          {plano.unassigned && (
            <SemParte
              grupo={plano.unassigned}
              partes={partes}
              mes={mes}
              editavel={editavel}
              onPlano={atualizar}
              onMovida={recarregar}
              onAbrirGasto={abrirGasto}
            />
          )}
        </div>

        {plano.applied ? (
          <p className="flex items-center gap-2 text-sm text-inflow">
            <CheckCircle2 aria-hidden className="h-4 w-4" />
            {plano.applied_at
              ? `Plano aplicado nas Rotas em ${format(new Date(plano.applied_at), "dd/MM/yyyy")}.`
              : "Plano aplicado nas Rotas."}
          </p>
        ) : (
          editavel && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <p className="text-xs text-muted-foreground">O previsto de cada categoria vira a Rota dela no mês.</p>
              <Button disabled={aplicando} onClick={aplicar}>
                Aplicar nas Rotas
              </Button>
            </div>
          )
        )}

        <PadroesDeGasto
          aberto={padroesAbertos}
          onOpenChange={setPadroesAbertos}
          categorias={categorias}
          onMudou={recarregar}
        />
        <GastoPlanejadoForm
          aberto={gastoAberto}
          onOpenChange={setGastoAberto}
          mes={mes}
          categorias={categorias}
          gasto={gastoEmFoco}
          onPlano={atualizar}
        />
      </div>
    )
  }

  return (
    <section aria-labelledby={ID_DO_TITULO} className="space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6">
      <div className="space-y-1">
        <h2 id={ID_DO_TITULO} className="display-s">
          Plano do mês
        </h2>
        <p className="text-sm text-muted-foreground">Cada parte com o previsto das categorias dela e o que sobra livre</p>
      </div>
      {conteudo()}
    </section>
  )
}
