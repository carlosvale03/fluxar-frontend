"use client"

import { useId, useState } from "react"
import { ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CategoriaDoPlano } from "@/components/salario/CategoriaDoPlano"
import { useMovimentoReduzido } from "@/hooks/use-midia"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { CategoriaDoPlanoDoMes, GastoPlanejado, MesDoPlano, PlanoDoMes, SemParteDoMes } from "@/types/salario"

interface ForaDosPotesProps {
  grupo: SemParteDoMes
  // Os potes do plano, na ordem, para "Mudar de pote"
  potes: { id: string; name: string }[]
  mes: MesDoPlano
  // PLANO-25: falso nos meses passados
  editavel: boolean
  onPlano: (plano: PlanoDoMes) => void
  // Uma categoria mudou de pote: o plano do mês é relido
  onMovida: () => void
  onAbrirGasto?: (gasto: GastoPlanejado) => void
}

const quantidadeDeCategorias = (n: number) => `${n} ${n === 1 ? "categoria" : "categorias"}`

// PMES-32 (com PLANO-23): as categorias "Fora dos potes" com previsto num
// grupo recolhido depois dos potes, com o total. As sem previsto ficam à
// mão dentro do grupo, para ganhar um pote quando o usuário quiser.
export function ForaDosPotes({ grupo, potes, mes, editavel, onPlano, onMovida, onAbrirGasto }: ForaDosPotesProps) {
  const reduzido = useMovimentoReduzido()
  const idDoCorpo = useId()
  const [aberto, setAberto] = useState(false)
  const [mostrarSemPrevisto, setMostrarSemPrevisto] = useState(false)

  const comPrevisto = grupo.categories.filter((c) => paraCentavos(c.forecast) > 0)
  if (!comPrevisto.length) return null

  const semPrevisto = grupo.without_forecast
  const comGasto = grupo.spent !== null && paraCentavos(grupo.spent) > 0

  const lista = (categorias: CategoriaDoPlanoDoMes[], rotulo: string) => (
    <ul aria-label={rotulo} className="divide-y divide-border-subtle px-2">
      {categorias.map((categoria) => (
        <CategoriaDoPlano
          key={categoria.category}
          categoria={categoria}
          potes={potes}
          mes={mes}
          editavel={editavel}
          onPlano={onPlano}
          onMovida={onMovida}
          onAbrirGasto={onAbrirGasto}
        />
      ))}
    </ul>
  )

  return (
    <section aria-label="Fora dos potes" className="overflow-hidden rounded-xl border border-dashed border-border-strong bg-surface">
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={idDoCorpo}
          onClick={() => setAberto((a) => !a)}
          className="flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3.5 text-left transition-colors duration-fast hover:bg-elevated/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="display-s">Fora dos potes</span>
            <span className="text-[13px] text-fg-secondary">
              {quantidadeDeCategorias(comPrevisto.length)} · o gasto delas não sai de nenhum pote
            </span>
          </span>
          <span className="flex items-baseline gap-2 text-[13px] text-fg-secondary">
            Total previsto <span className="value-m text-fg">{formatarMoeda(grupo.forecast_total)}</span>
          </span>
          <ChevronDown
            aria-hidden
            className={cn("h-5 w-5 text-fg-secondary transition-transform duration-base", aberto && "rotate-180")}
          />
        </button>
      </h3>

      {comGasto && (
        <p className="flex items-baseline justify-end gap-2 px-4 pb-3 text-[13px] text-fg-secondary sm:px-5">
          Realizado <span className="value-m">{formatarMoeda(grupo.spent)}</span>
        </p>
      )}

      {aberto && (
        <div
          id={idDoCorpo}
          className={cn(
            "border-t border-border-subtle px-2 pb-2 pt-1 sm:px-3",
            !reduzido && "animate-in fade-in slide-in-from-top-1 duration-base",
          )}
        >
          {lista(comPrevisto, "Categorias fora dos potes")}
          {semPrevisto.length > 0 &&
            (mostrarSemPrevisto ? (
              lista(semPrevisto, "Categorias fora dos potes sem previsto")
            ) : (
              <Button variant="ghost" size="sm" className="ml-2 mt-1" onClick={() => setMostrarSemPrevisto(true)}>
                Mais {semPrevisto.length} sem previsto
              </Button>
            ))}
        </div>
      )}
    </section>
  )
}
