"use client"

import { useState, type ReactNode } from "react"
import { format } from "date-fns"
import { CheckCircle2, Circle, CircleDot, Lock, Route, Split } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { DivisoesRecentes } from "@/components/salario/DivisoesRecentes"
import { aDividir } from "@/components/salario/IndicadorDeEtapas"
import { EstadoDaDivisao } from "@/components/salario/TotalDoMes"
import { lerData } from "@/lib/datas"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { DivisaoDoSalario, MesDoPlano, PlanoDoMes } from "@/types/salario"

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
        <Button variant={destaque ? "default" : "outline"} className="h-10 px-5">
          {rotulo}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" side={destaque ? "top" : "bottom"} className="w-72 space-y-3">
        <p className="text-[15px] font-semibold">{textoDaPrevia(previa)}</p>
        <p className="text-[14px] text-fg-secondary">{EXPLICACAO_DAS_ROTAS}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" className="h-10" onClick={() => setAberta(false)}>
            Cancelar
          </Button>
          <Button variant="outline" className="h-10" loading={aplicando} onClick={aplicar}>
            Confirmar
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

type EstadoDaAcao = "feita" | "a-fazer" | "esperando"

// Uma linha de ação da etapa 4: o ícone e o texto do estado, o título, a
// explicação e o botão (ou o selo) à direita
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
    <section aria-label={titulo} data-acao-estado={estado} className="space-y-4 py-5 first:pt-0 last:pb-0">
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
        {acao && <div className="flex w-full justify-end sm:w-auto sm:self-center">{acao}</div>}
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
  // Abre a revisão da divisão da entrada
  onDividir: (entradaId: string) => void
  divisoes: DivisaoDoSalario[] | null
  onDesfazer: (divisao: DivisaoDoSalario) => void
}

// Fluxo da Partilha, etapa 4: as duas ações do mês, nesta ordem, cada uma
// com o estado dela. (a) O previsto vira o limite das Rotas (AD-058). (b) O
// dinheiro de cada entrada vai para as contas dos potes pela revisão da
// divisão, que desconta o que já saiu (AD-057); as divisões feitas ficam
// listadas com "Desfazer" enquanto vale o prazo (AD-064).
export function AplicacaoDoMes({
  plano,
  mes,
  onPlano,
  acabouDeAplicar,
  reduzido,
  onAplicado,
  onDividir,
  divisoes,
  onDesfazer,
}: AplicacaoDoMesProps) {
  const previa = plano.apply_preview ?? { create: 0, update: 0 }
  const pendentesRotas = plano.applied ? previa.create : previa.create + previa.update
  const precisaAtualizar = plano.applied && plano.editable && previa.create > 0
  const entradas = plano.incomes ?? []
  const pendentes = entradas.filter(aDividir)
  // AD-066: a entrada que já está numa conta do pote dela aparece como "Já
  // está em {pote}", sem "Dividir"
  const divisiveis = entradas.filter((e) => e.division || e.can_divide || e.state === "ja_no_pote")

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

  const estadoDoDinheiro: EstadoDaAcao = !divisiveis.length ? "esperando" : pendentes.length ? "a-fazer" : "feita"
  const textoDoDinheiro = !entradas.length
    ? "Escolha as entradas na etapa 2 para dividir o dinheiro delas."
    : !divisiveis.length
      ? "Nenhuma entrada do mês pode ser dividida agora."
      : pendentes.length
        ? `${pendentes.length} ${pendentes.length === 1 ? "entrada a dividir" : "entradas a dividir"}`
        : divisiveis.every((e) => e.division)
          ? "Todas as entradas foram divididas."
          : "Nada a dividir: as entradas que faltam já estão nos potes."

  return (
    <div className="divide-y divide-border-subtle">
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
          ) : plano.editable ? (
            <AplicarNasRotas plano={plano} mes={mes} onPlano={onPlano} onAplicado={onAplicado} destaque />
          ) : (
            <p className="inline-flex items-center gap-2 text-[14px] text-fg-secondary">
              <Lock aria-hidden className="h-4 w-4" /> Só leitura
            </p>
          )
        }
      />

      <LinhaDeAcao
        titulo="Dinheiro nos potes"
        explicacao="Transfere para a primeira conta de cada pote o valor dele, descontando o que já saiu da conta da entrada desde que ela caiu."
        estado={estadoDoDinheiro}
        textoDoEstado={textoDoDinheiro}
        icone={<Split className="h-5 w-5" />}
      >
        {divisiveis.length > 0 && (
          <ul aria-label="Entradas para dividir" className="divide-y divide-border-subtle border-y border-border-subtle sm:ml-14">
            {divisiveis.map((entrada) => (
              <li
                key={entrada.id}
                aria-label={entrada.description}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
              >
                <span className="flex min-w-0 flex-1 basis-48 flex-col">
                  <span className="text-[15px] font-semibold [overflow-wrap:anywhere]">{entrada.description}</span>
                  <span className="text-[14px] text-fg-secondary tabular-nums">
                    {format(lerData(entrada.date), "dd/MM")}
                    {entrada.account_name && ` · ${entrada.account_name}`}
                  </span>
                </span>
                <span className="font-mono text-[15px] font-medium tabular-nums">{formatarMoeda(entrada.amount)}</span>
                <span className="ml-auto flex justify-end sm:min-w-[9.5rem]">
                  {aDividir(entrada) ? (
                    <Button
                      variant="outline"
                      className="h-10 px-4"
                      aria-label={`Dividir ${entrada.description}`}
                      onClick={() => onDividir(entrada.id)}
                    >
                      Dividir
                    </Button>
                  ) : (
                    <EstadoDaDivisao entrada={entrada} />
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="sm:ml-14">
          <DivisoesRecentes divisoes={divisoes} onDesfazer={onDesfazer} />
        </div>
      </LinhaDeAcao>
    </div>
  )
}
