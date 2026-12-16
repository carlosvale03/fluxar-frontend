"use client"

import { useId, useState } from "react"
import { ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import { CategoriaDoPlano, type OpcaoDePote } from "@/components/salario/CategoriaDoPlano"
import { useMovimentoReduzido } from "@/hooks/use-midia"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { Account } from "@/types/accounts"
import type { CategoriaDoPlanoDoMes, GastoPlanejado, MesDoPlano, PlanoDoMes, SemParteDoMes } from "@/types/salario"

interface ForaDosPotesProps {
  grupo: SemParteDoMes
  // Os potes do plano, na ordem, para "Mudar de pote"
  potes: OpcaoDePote[]
  mes: MesDoPlano
  // PLANO-25: falso nos meses passados
  editavel: boolean
  onPlano: (plano: PlanoDoMes) => void
  // Uma categoria mudou de pote: o plano do mês é relido
  onMovida: () => void
  onAbrirGasto?: (gasto: GastoPlanejado) => void
  contasBancarias?: Account[]
  classesVigiadas?: string[]
}

const quantidadeDeCategorias = (n: number) => `${n} ${n === 1 ? "categoria" : "categorias"}`

// PMES-32 (com PLANO-23): as categorias "Fora dos potes" com previsto num
// grupo recolhido depois dos potes, com o total. As sem previsto ficam à
// mão dentro do grupo, para ganhar um pote quando o usuário quiser.
export function ForaDosPotes({
  grupo,
  potes,
  mes,
  editavel,
  onPlano,
  onMovida,
  onAbrirGasto,
  contasBancarias,
  classesVigiadas = [],
}: ForaDosPotesProps) {
  const reduzido = useMovimentoReduzido()
  const idDoCorpo = useId()
  const [aberto, setAberto] = useState(false)
  const [mostrarSemPrevisto, setMostrarSemPrevisto] = useState(false)

  const comPrevisto = grupo.categories.filter((c) => paraCentavos(c.forecast) > 0)
  if (!comPrevisto.length) return null

  const semPrevisto = grupo.without_forecast
  const comGasto = grupo.spent !== null && paraCentavos(grupo.spent) > 0

  const lista = (categorias: CategoriaDoPlanoDoMes[], rotulo: string) => (
    <ul aria-label={rotulo} className="divide-y divide-border-subtle">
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
          contasBancarias={contasBancarias}
          classesVigiadas={classesVigiadas}
        />
      ))}
    </ul>
  )

  return (
    <section
      aria-label="Fora dos potes"
      className="overflow-hidden rounded-2xl border border-border/80 bg-surface/80 px-5 py-3"
    >
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={idDoCorpo}
          onClick={() => setAberto((a) => !a)}
          className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-2 py-2 text-left transition-colors duration-fast hover:bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[16px] font-semibold">Fora dos potes</span>
            <span className="text-[14px] text-fg-secondary">
              {quantidadeDeCategorias(comPrevisto.length)} · o gasto delas não sai de nenhum pote
            </span>
          </span>
          <span className="flex items-baseline gap-2 text-[14px] text-fg-secondary">
            Total previsto <span className="value-m text-fg">{formatarMoeda(grupo.forecast_total)}</span>
          </span>
          <ChevronDown
            aria-hidden
            className={cn("h-5 w-5 text-fg-secondary transition-transform duration-base", aberto && "rotate-180")}
          />
        </button>
      </h3>

      {comGasto && (
        <p className="flex items-baseline justify-end gap-2 pt-1 text-[14px] text-fg-secondary">
          Já saiu <span className="value-m">{formatarMoeda(grupo.spent)}</span>
        </p>
      )}

      {aberto && (
        <div
          id={idDoCorpo}
          className={cn(
            "mt-2 border-t border-border-subtle",
            !reduzido && "animate-in fade-in slide-in-from-top-1 duration-base",
          )}
        >
          {lista(comPrevisto, "Categorias fora dos potes")}
          {semPrevisto.length > 0 &&
            (mostrarSemPrevisto ? (
              lista(semPrevisto, "Categorias fora dos potes sem previsto")
            ) : (
              <Button variant="ghost" className="ml-1 mt-1 h-10 px-3" onClick={() => setMostrarSemPrevisto(true)}>
                Mais {semPrevisto.length} sem previsto
              </Button>
            ))}
        </div>
      )}
    </section>
  )
}
