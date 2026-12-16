"use client"

import type { MouseEvent } from "react"

import { NOMES_DOS_ESTADOS, NumeroDaEtapa, type EstadoDaEtapa } from "@/components/salario/Etapa"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { EntradaDoMes, PlanoDoMes } from "@/types/salario"

// Fluxo da Partilha: Plano → Entradas → Potes → Aplicação → Transações
export const ETAPAS_DO_FLUXO = [
  { id: "etapa-plano", nome: "Plano" },
  { id: "etapa-entradas", nome: "Entradas" },
  { id: "etapa-potes", nome: "Potes" },
  { id: "etapa-aplicacao", nome: "Aplicação" },
  { id: "etapa-transacoes", nome: "Transações" },
] as const

export interface SituacaoDaEtapa {
  estado: EstadoDaEtapa
  // O que falta, em poucas palavras; "Concluída" quando nada falta
  texto: string
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

// Entrada que ainda não foi dividida entre as contas dos potes; a que já
// está numa conta do pote dela não tem nada a dividir (AD-066)
export const aDividir = (entrada: EntradaDoMes) =>
  entrada.can_divide === true && !entrada.division && entrada.state !== "ja_no_pote"

// As entradas do mês foram confirmadas (na API antiga, pela origem do total)
export const entradasConfirmadas = (plano: PlanoDoMes) => plano.incomes_confirmed ?? plano.total_origin === "entradas"

// A próxima ação do mês, na ordem das etapas (fluxo.md): confirmar as
// entradas, distribuir as categorias, aplicar nas Rotas e dividir cada
// entrada. null é o mês feito. O mês passado só divide
export type ProximaAcao =
  | { tipo: "confirmar" }
  | { tipo: "distribuir"; quantas: number }
  | { tipo: "aplicar" }
  | { tipo: "dividir"; entrada: EntradaDoMes }

export function proximaAcao(plano: PlanoDoMes | null): ProximaAcao | null {
  if (!plano?.has_plan) return null
  if (plano.editable) {
    if (!entradasConfirmadas(plano)) return { tipo: "confirmar" }
    const quantas = plano.to_distribute?.length ?? 0
    if (quantas) return { tipo: "distribuir", quantas }
    if (!plano.applied) return { tipo: "aplicar" }
  }
  const entrada = (plano.incomes ?? []).find(aDividir)
  return entrada ? { tipo: "dividir", entrada } : null
}

export const textoDeDistribuir = (n: number) => `Distribuir ${n} ${n === 1 ? "categoria" : "categorias"}`

// O que falta em cada etapa, pela mesma ordem da próxima ação; a primeira que
// não está concluída é a da vez
export function etapasDoFluxo(temPlano: boolean | null, plano: PlanoDoMes | null): SituacaoDaEtapa[] {
  const comMes = temPlano === true && plano?.has_plan === true ? plano : null
  const faltas: (string | null)[] = []

  faltas.push(temPlano === true ? null : "Escolha um modelo")

  if (!comMes) {
    faltas.push(temPlano === true ? "Pendente" : "Depois do plano", "Pendente", "Pendente", "Pendente")
  } else {
    const editavel = comMes.editable
    faltas.push(
      !editavel || entradasConfirmadas(comMes)
        ? null
        : comMes.total_origin === "sugestao"
          ? "Confirme as entradas"
          : "Escolha as entradas",
    )

    const semPote = editavel ? (comMes.to_distribute?.length ?? 0) : 0
    const passam = (comMes.parts ?? []).filter((p) => p.excess !== null && paraCentavos(p.excess) > 0)
    faltas.push(
      semPote
        ? plural(semPote, "categoria a distribuir", "categorias a distribuir")
        : comMes.applied
          ? null
          : passam.length === 1
            ? `${passam[0].name} passa ${formatarMoeda(passam[0].excess)}`
            : passam.length
              ? `${passam.length} potes passam do valor`
              : null,
    )

    faltas.push(!comMes.applied && editavel ? "Falta aplicar nas Rotas" : null)

    const dividir = (comMes.incomes ?? []).filter(aDividir).length
    faltas.push(
      dividir
        ? plural(dividir, "entrada a dividir", "entradas a dividir")
        : !comMes.applied && editavel
          ? "Depois de aplicar"
          : null,
    )
  }

  const daVez = faltas.findIndex((f) => f !== null)
  return faltas.map((falta, i) => {
    if (falta === null) return { estado: "concluida", texto: NOMES_DOS_ESTADOS.concluida }
    return { estado: i === daVez ? "da-vez" : "pendente", texto: falta }
  })
}

// Leva a seção da etapa (ou outro alvo da página, como a faixa "A
// distribuir") à vista e põe o foco nela, sem animar com movimento reduzido
export function irParaEtapa(id: string) {
  const secao = typeof document !== "undefined" ? document.getElementById(id) : null
  if (!secao) return
  const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  secao.scrollIntoView?.({ behavior: reduzido ? "auto" : "smooth", block: "start" })
  secao.focus({ preventScroll: true })
}

// O id da faixa "A distribuir" da etapa 3, alvo de "Distribuir N categorias"
export const ID_DE_A_DISTRIBUIR = "potes-a-distribuir"

// O indicador das 4 etapas no topo: "Passo N de 4" e cada etapa navegável
// (troca a etapa ativa quando `onSelecionar` está presente, ou rola até a seção)
export function IndicadorDeEtapas({
  etapas,
  etapaAtiva,
  onSelecionar,
}: {
  etapas: SituacaoDaEtapa[]
  etapaAtiva?: number
  onSelecionar?: (indice: number) => void
}) {
  const daVez = etapas.findIndex((e) => e.estado === "da-vez")
  const resumo = daVez === -1 ? "As 5 etapas estão concluídas" : `Passo ${daVez + 1} de ${ETAPAS_DO_FLUXO.length}`

  const navegar = (evento: MouseEvent<HTMLAnchorElement>, indice: number, id: string) => {
    evento.preventDefault()
    if (onSelecionar) {
      onSelecionar(indice)
    } else {
      irParaEtapa(id)
    }
  }

  return (
    <nav aria-label="Etapas do mês" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[14px] font-medium text-fg-secondary" aria-live="polite">
          {resumo}
        </p>
      </div>
      <ol className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {ETAPAS_DO_FLUXO.map((etapa, i) => {
          const { estado, texto } = etapas[i]
          const selecionada = etapaAtiva !== undefined ? etapaAtiva === i : estado === "da-vez"
          const subtitulo =
            estado === "concluida"
              ? NOMES_DOS_ESTADOS.concluida
              : estado === "da-vez"
                ? texto || NOMES_DOS_ESTADOS["da-vez"]
                : texto || NOMES_DOS_ESTADOS.pendente

          return (
            <li key={etapa.id} data-estado={estado} data-ativa={selecionada ? "true" : undefined}>
              <a
                href={`#${etapa.id}`}
                aria-current={selecionada ? "step" : undefined}
                onClick={(evento) => navegar(evento, i, etapa.id)}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors duration-fast hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  selecionada
                    ? "border-gold-line/60 bg-gold/8"
                    : estado === "da-vez"
                      ? "border-info/50 bg-info/6"
                      : "border-border-subtle bg-card",
                )}
              >
                <NumeroDaEtapa numero={i + 1} estado={estado} className="h-8 w-8 text-[14px]" />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className={cn("text-[15px] font-semibold", estado === "pendente" && !selecionada && "text-fg-secondary")}>
                    {etapa.nome}
                  </span>
                  <span className="truncate text-[13px] text-fg-secondary">{subtitulo}</span>
                </span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
