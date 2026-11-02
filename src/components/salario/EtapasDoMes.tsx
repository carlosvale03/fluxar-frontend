"use client"

import { AlertTriangle, Check } from "lucide-react"

import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { PlanoDoMes } from "@/types/salario"

// O lugar da tela de cada pendência: a lista de entradas, o grupo "A
// distribuir" ou o pote que passa do valor
export type LugarDoMes = { bloco: "entradas" } | { bloco: "a-distribuir" } | { bloco: "pote"; id: string }

export type EstadoDaEtapa = "concluida" | "da-vez" | "pendente"

interface EtapasDoMesProps {
  plano: PlanoDoMes
  // Leva ao lugar da pendência
  onIrPara: (lugar: LugarDoMes) => void
}

interface Pendencia {
  chave: string
  texto: string
  lugar: LugarDoMes
  alerta: boolean
}

const ETAPAS = ["Entradas", "Potes", "Aplicar"]

const ESTADOS: Record<EstadoDaEtapa, string> = {
  concluida: "concluída",
  "da-vez": "a da vez",
  pendente: "pendente",
}

const categoriasADistribuir = (n: number) => `${n} ${n === 1 ? "categoria" : "categorias"} a distribuir`

// PMES-46: o que falta em cada etapa, na ordem das etapas
function pendencias(plano: PlanoDoMes) {
  const entradas: Pendencia[] = []
  if (plano.total_origin === "sugestao") {
    entradas.push({ chave: "entradas", texto: "Confirme as entradas", lugar: { bloco: "entradas" }, alerta: false })
  } else if (!plano.total_origin) {
    entradas.push({ chave: "entradas", texto: "Escolha as entradas", lugar: { bloco: "entradas" }, alerta: false })
  }

  const potes: Pendencia[] = []
  const aDistribuir = plano.to_distribute?.length ?? 0
  if (aDistribuir) {
    potes.push({ chave: "a-distribuir", texto: categoriasADistribuir(aDistribuir), lugar: { bloco: "a-distribuir" }, alerta: false })
  }
  for (const parte of plano.parts ?? []) {
    if (parte.excess === null || paraCentavos(parte.excess) <= 0) continue
    potes.push({
      chave: `pote-${parte.id}`,
      texto: `${parte.name} passa ${formatarMoeda(parte.excess)}`,
      lugar: { bloco: "pote", id: parte.id },
      alerta: true,
    })
  }
  return { entradas, potes }
}

// O estado de cada etapa: a primeira que ainda falta é a da vez; com o plano
// aplicado, as três estão concluídas
export function estadosDasEtapas(plano: PlanoDoMes): [EstadoDaEtapa, EstadoDaEtapa, EstadoDaEtapa] {
  if (plano.applied) return ["concluida", "concluida", "concluida"]
  const { entradas, potes } = pendencias(plano)
  const feitas = [!entradas.length, !potes.length, false]
  const daVez = feitas.indexOf(false)
  return feitas.map((feita, i) => (feita ? "concluida" : i === daVez ? "da-vez" : "pendente")) as [
    EstadoDaEtapa,
    EstadoDaEtapa,
    EstadoDaEtapa,
  ]
}

// PMES-46 e PMES-56: as etapas "Entradas", "Potes" e "Aplicar" no topo do
// plano, cada uma concluída, a da vez ou pendente, e a lista do que falta,
// cada item levando ao lugar dele
export function EtapasDoMes({ plano, onIrPara }: EtapasDoMesProps) {
  const estados = estadosDasEtapas(plano)
  const { entradas, potes } = plano.applied ? { entradas: [], potes: [] } : pendencias(plano)
  const faltam = [...entradas, ...potes]

  return (
    <div className="flex flex-col items-start gap-2.5 md:items-end">
      <ol aria-label="Etapas do mês" className="flex flex-wrap gap-2">
        {ETAPAS.map((nome, i) => {
          const estado = estados[i]
          return (
            <li
              key={nome}
              aria-current={estado === "da-vez" ? "step" : undefined}
              data-estado={estado}
              className={cn(
                "flex items-center gap-2.5 rounded-full border bg-surface py-1.5 pl-1.5 pr-3.5",
                estado === "da-vez" ? "border-info/60" : "border-border-subtle",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "grid h-7 w-7 place-items-center rounded-full font-mono text-[13px] font-medium",
                  estado === "concluida" && "bg-inflow/15 text-inflow",
                  estado === "da-vez" && "bg-info/15 text-info",
                  estado === "pendente" && "bg-elevated text-fg-muted",
                )}
              >
                {estado === "concluida" ? <Check className="h-4 w-4" strokeWidth={2.6} /> : i + 1}
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-xs text-fg-muted">Passo {i + 1}</span>
                <span className={cn("text-sm font-semibold", estado === "pendente" && "text-fg-secondary")}>
                  {nome}
                  <span className="sr-only"> ({ESTADOS[estado]})</span>
                </span>
              </span>
            </li>
          )
        })}
      </ol>

      {faltam.length > 0 && (
        <ul aria-label="O que falta" className="flex flex-wrap gap-2 md:justify-end">
          {faltam.map((item) => (
            <li key={item.chave}>
              <button
                type="button"
                onClick={() => onIrPara(item.lugar)}
                className={cn(
                  "inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium underline-offset-4 transition-colors duration-fast hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  item.alerta ? "bg-warn/12 text-warn" : "bg-info/10 text-fg",
                )}
              >
                {item.alerta ? (
                  <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
                ) : (
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-info" />
                )}
                {item.texto}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
