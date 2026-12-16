"use client"

import { useState, type ReactNode } from "react"
import { format } from "date-fns"
import { ArrowRight, CheckCircle2, Circle, CircleDot, Info, Lock, Route } from "lucide-react"
import { toast } from "sonner"

import { PontoDaCor, corDaParte } from "@/components/salario/BarraDaDivisao"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { MesDoPlano, PlanoDoMes } from "@/types/salario"

// AD-066: só as categorias que estão em potes viram Rota
export const SO_EM_POTES = "Só as categorias que estão em potes viram Rota."
const EXPLICACAO_DAS_ROTAS = `O previsto de cada categoria vira a Rota dela no mês. ${SO_EM_POTES}`

// PMES-48: "Vai criar 2 Rotas e atualizar 1"
export function textoDaPrevia({ create, update }: { create: number; update: number }): string {
  return `Vai criar ${create} ${create === 1 ? "Rota" : "Rotas"} e atualizar ${update}`
}

interface AplicarNasRotasProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  onPlano: (plano: PlanoDoMes) => void
  onAplicado: () => void
  // Na barra fixa, o botão é a próxima ação da página, em ouro
  destaque?: boolean
  rotulo?: string
}

// PLANO-26 e PMES-48: "Aplicar nas Rotas" com a prévia antes de gravar
export function AplicarNasRotas({
  plano,
  mes,
  onPlano,
  onAplicado,
  destaque = false,
  rotulo = "Aplicar nas Rotas",
}: AplicarNasRotasProps) {
  const [aberta, setAberta] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const previa = plano.apply_preview ?? { create: 0, update: 0 }

  const aplicar = async () => {
    setAplicando(true)
    try {
      const novo = await salarioService.aplicar(mes)
      setAberta(false)
      onAplicado()
      onPlano(novo)
      toast.success("Plano aplicado nas Rotas.")
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível aplicar o plano nas Rotas. Tente de novo.", tentarDeNovo: aplicar })
    } finally {
      setAplicando(false)
    }
  }

  return (
    <Popover open={aberta} onOpenChange={setAberta}>
      <PopoverTrigger asChild>
        <Button variant={destaque ? "default" : "outline"} className="h-10 cursor-pointer px-5">
          {rotulo}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" side={destaque ? "top" : "bottom"} className="w-72 space-y-3">
        <p className="text-[15px] font-semibold">{textoDaPrevia(previa)}</p>
        <p className="text-[14px] text-fg-secondary">{EXPLICACAO_DAS_ROTAS}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" className="h-10 cursor-pointer" onClick={() => setAberta(false)}>
            Cancelar
          </Button>
          <Button variant="outline" className="h-10 cursor-pointer" loading={aplicando} onClick={aplicar}>
            Confirmar
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

type EstadoDaAcao = "feita" | "a-fazer" | "esperando"

function LinhaDeAcao({
  titulo,
  explicacao,
  estado,
  textoDoEstado,
  icone,
  acao,
  children,
}: {
  titulo: string
  explicacao: string
  estado: EstadoDaAcao
  textoDoEstado: string
  icone: ReactNode
  acao?: ReactNode
  children?: ReactNode
}) {
  const IconeDoEstado = estado === "feita" ? CheckCircle2 : estado === "a-fazer" ? CircleDot : Circle
  return (
    <section aria-label={titulo} data-acao-estado={estado} className="space-y-4">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-elevated text-fg-secondary">
          {icone}
        </span>
        <div className="min-w-[12rem] flex-1 space-y-1">
          <h3 className="text-[16px] font-semibold leading-[22px]">{titulo}</h3>
          <p className="text-[14px] text-fg-secondary">{explicacao}</p>
          <p
            className={cn(
              "flex items-center gap-1.5 pt-0.5 text-[14px] font-medium",
              estado === "feita" && "text-inflow",
              estado === "a-fazer" && "text-fg",
              estado === "esperando" && "text-fg-secondary",
            )}
          >
            <IconeDoEstado aria-hidden className={cn("h-4 w-4 shrink-0", estado === "a-fazer" && "text-info")} />
            {textoDoEstado}
          </p>
        </div>
        {acao && <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto sm:self-center">{acao}</div>}
      </div>
      {children}
    </section>
  )
}

interface AplicacaoDoMesProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  onPlano: (plano: PlanoDoMes) => void
  // A aplicação acabou de acontecer: o selo pulsa uma vez (motion-done)
  acabouDeAplicar: boolean
  reduzido: boolean
  onAplicado: () => void
  onIrParaTransacoes?: () => void
}

// Fluxo da Partilha, etapa 4: aplica ou atualiza os limites nas Rotas (AD-058)
// sem criar transações financeiras agora. Depois de aplicar, o usuário vai para
// a etapa 5 (Transações) para revisar e decidir sobre as transferências.
export function AplicacaoDoMes({
  plano,
  mes,
  onPlano,
  acabouDeAplicar,
  reduzido,
  onAplicado,
  onIrParaTransacoes,
}: AplicacaoDoMesProps) {
  const previa = plano.apply_preview ?? { create: 0, update: 0 }
  const pendentesRotas = plano.applied ? previa.create : previa.create + previa.update
  const precisaAtualizar = plano.applied && plano.editable && previa.create > 0

  const estadoDasRotas: EstadoDaAcao = !plano.editable
    ? plano.applied
      ? "feita"
      : "esperando"
    : plano.applied && pendentesRotas === 0
      ? "feita"
      : "a-fazer"
  const textoDasRotas = precisaAtualizar
    ? `Há mudanças pendentes: ${textoDaPrevia(previa)}.`
    : plano.applied
      ? plano.applied_at
        ? `Aplicado nas Rotas em ${format(new Date(plano.applied_at), "dd/MM/yyyy")}. As mudanças vão direto para as Rotas.`
        : "Aplicado nas Rotas. As mudanças vão direto para as Rotas."
      : plano.editable
        ? textoDaPrevia(previa)
        : "Mês passado: só leitura."

  const potesComRotas = (plano.parts ?? [])
    .map((pote, indice) => {
      const categoriasAtivas = pote.categories.filter((c) => paraCentavos(c.forecast) > 0)
      return { pote, indice, quantidade: categoriasAtivas.length }
    })
    .filter(({ quantidade }) => quantidade > 0)

  return (
    <div className="space-y-4">
      <LinhaDeAcao
        titulo="Limites nas Rotas"
        explicacao={EXPLICACAO_DAS_ROTAS}
        estado={estadoDasRotas}
        textoDoEstado={textoDasRotas}
        icone={<Route className="h-5 w-5" />}
        acao={
          precisaAtualizar ? (
            <AplicarNasRotas
              plano={plano}
              mes={mes}
              onPlano={onPlano}
              onAplicado={onAplicado}
              destaque
              rotulo={`Atualizar Rotas (${pendentesRotas})`}
            />
          ) : plano.applied ? (
            <>
              <p
                role="status"
                className={cn(
                  "inline-flex min-h-10 items-center gap-2 rounded-md border border-inflow/60 px-4 text-[14px] font-semibold text-inflow",
                  acabouDeAplicar && !reduzido && "animate-az-done",
                )}
              >
                <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
                Aplicado
              </p>
              {onIrParaTransacoes && (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 cursor-pointer px-4"
                  onClick={onIrParaTransacoes}
                >
                  Ver transações sugeridas
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </>
          ) : plano.editable ? (
            <AplicarNasRotas plano={plano} mes={mes} onPlano={onPlano} onAplicado={onAplicado} destaque />
          ) : (
            <p className="inline-flex items-center gap-2 text-[14px] text-fg-secondary">
              <Lock aria-hidden className="h-4 w-4" /> Só leitura
            </p>
          )
        }
      >
        {potesComRotas.length > 0 && (
          <ul
            aria-label="Resumo das Rotas por pote"
            className="grid grid-cols-1 gap-2 sm:ml-14 sm:grid-cols-2"
          >
            {potesComRotas.map(({ pote, indice, quantidade }) => (
              <li
                key={pote.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface/60 px-3.5 py-2.5"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <PontoDaCor className={corDaParte(indice)} />
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold text-foreground">{pote.name}</span>
                    <span className="block text-[12px] text-fg-secondary">
                      {quantidade} {quantidade === 1 ? "categoria" : "categorias"}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[13.5px] font-medium text-foreground tabular-nums">
                  {formatarMoeda(pote.forecast_total)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <p className="flex items-start gap-2 rounded-xl bg-surface/70 px-3.5 py-2.5 text-[13px] text-fg-secondary sm:ml-14">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
          <span>
            Aplicar cria apenas os limites nas Rotas. Nenhuma transação será criada agora: no próximo passo você revisa e decide se quer registrar as transferências.
          </span>
        </p>
      </LinhaDeAcao>
    </div>
  )
}
