"use client"

import type { MouseEvent } from "react"

import { NOMES_DOS_ESTADOS, NumeroDaEtapa, type EstadoDaEtapa } from "@/components/salario/Etapa"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { EntradaDoMes, PlanoDoMes } from "@/types/salario"

// Fluxo da Partilha (fluxo.md): Plano → Entradas → Potes → Aplicação
export const ETAPAS_DO_FLUXO = [
  { id: "etapa-plano", nome: "Plano" },
  { id: "etapa-entradas", nome: "Entradas" },
  { id: "etapa-potes", nome: "Potes" },
  { id: "etapa-aplicacao", nome: "Aplicação" },
] as const

export interface SituacaoDaEtapa {
  estado: EstadoDaEtapa
  // O que falta, em poucas palavras; "Concluída" quando nada falta
  texto: string
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

// Entrada que ainda não foi dividida entre as contas dos potes
export const aDividir = (entrada: EntradaDoMes) => entrada.can_divide === true && !entrada.division

// A próxima ação pendente da etapa 4, na ordem: limites nas Rotas e depois o
// dinheiro de cada entrada nos potes
export type ProximaAcao = { tipo: "aplicar" } | { tipo: "dividir"; entrada: EntradaDoMes }

export function proximaAcao(plano: PlanoDoMes | null): ProximaAcao | null {
  if (!plano?.has_plan) return null
  if (!plano.applied && plano.editable) return { tipo: "aplicar" }
  const entrada = (plano.incomes ?? []).find(aDividir)
  return entrada ? { tipo: "dividir", entrada } : null
}

// O que falta em cada etapa; a primeira que não está concluída é a da vez
export function etapasDoFluxo(temPlano: boolean | null, plano: PlanoDoMes | null): SituacaoDaEtapa[] {
  const comMes = temPlano === true && plano?.has_plan === true ? plano : null
  const faltas: (string | null)[] = []

  faltas.push(temPlano === true ? null : "Escolha um modelo")

  if (!comMes) {
    faltas.push(temPlano === true ? "Pendente" : "Depois do plano", "Pendente", "Pendente")
  } else {
    const aplicado = comMes.applied
    const origem = comMes.total_origin ?? null
    faltas.push(
      aplicado || origem === "entradas" || origem === "informado"
        ? null
        : origem === "sugestao"
          ? "Confirme as entradas"
          : "Escolha as entradas",
    )

    const semPote = comMes.to_distribute?.length ?? 0
    const passam = (comMes.parts ?? []).filter((p) => p.excess !== null && paraCentavos(p.excess) > 0)
    faltas.push(
      aplicado
        ? null
        : semPote
          ? plural(semPote, "categoria a distribuir", "categorias a distribuir")
          : passam.length === 1
            ? `${passam[0].name} passa ${formatarMoeda(passam[0].excess)}`
            : passam.length
              ? `${passam.length} potes passam do valor`
              : null,
    )

    const dividir = (comMes.incomes ?? []).filter(aDividir).length
    faltas.push(
      !aplicado && comMes.editable
        ? "Falta aplicar nas Rotas"
        : dividir
          ? plural(dividir, "entrada a dividir", "entradas a dividir")
          : null,
    )
  }

  const daVez = faltas.findIndex((f) => f !== null)
  return faltas.map((falta, i) => {
    if (falta === null) return { estado: "concluida", texto: NOMES_DOS_ESTADOS.concluida }
    return { estado: i === daVez ? "da-vez" : "pendente", texto: falta }
  })
}

// Leva a seção da etapa à vista e põe o foco nela, sem animar com movimento
// reduzido
export function irParaEtapa(id: string) {
  const secao = typeof document !== "undefined" ? document.getElementById(id) : null
  if (!secao) return
  const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  secao.scrollIntoView?.({ behavior: reduzido ? "auto" : "smooth", block: "start" })
  secao.focus({ preventScroll: true })
}

// O indicador das 4 etapas no topo: "Passo N de 4" e cada etapa como âncora
// para a seção dela, com o estado em ícone e texto (aria-current="step" na
// da vez)
export function IndicadorDeEtapas({ etapas }: { etapas: SituacaoDaEtapa[] }) {
  const daVez = etapas.findIndex((e) => e.estado === "da-vez")
  const resumo = daVez === -1 ? "As 4 etapas estão concluídas" : `Passo ${daVez + 1} de ${ETAPAS_DO_FLUXO.length}`

  const rolar = (evento: MouseEvent<HTMLAnchorElement>, id: string) => {
    evento.preventDefault()
    irParaEtapa(id)
  }

  return (
    <nav aria-label="Etapas do mês" className="space-y-3">
      <p className="text-[14px] font-medium text-fg-secondary" aria-live="polite">
        {resumo}
      </p>
      <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {ETAPAS_DO_FLUXO.map((etapa, i) => {
          const { estado } = etapas[i]
          return (
            <li key={etapa.id} data-estado={estado}>
              <a
                href={`#${etapa.id}`}
                aria-current={estado === "da-vez" ? "step" : undefined}
                onClick={(evento) => rolar(evento, etapa.id)}
                className={cn(
                  "flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2 transition-colors duration-fast hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                  estado === "da-vez" ? "border-info/60 bg-info/8" : "border-border-subtle bg-card",
                )}
              >
                <NumeroDaEtapa numero={i + 1} estado={estado} className="h-8 w-8 text-[14px]" />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className={cn("text-[15px] font-semibold", estado === "pendente" && "text-fg-secondary")}>
                    {etapa.nome}
                  </span>
                  <span className="text-[13px] text-fg-secondary">{NOMES_DOS_ESTADOS[estado]}</span>
                </span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
