"use client"

import { useId, useState } from "react"
import { AlertTriangle } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { CategoriaDoPlano } from "@/components/salario/CategoriaDoPlano"
import { formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type {
  CategoriaDoPlanoDoMes,
  GastoPlanejado,
  MesDoPlano,
  ParteDoPlanoDoMes,
  PlanoDoMes,
  SemParteDoMes,
} from "@/types/salario"

interface ComumProps {
  partes: { id: string; name: string }[]
  mes: MesDoPlano
  editavel: boolean
  onPlano: (plano: PlanoDoMes) => void
  onMovida: () => void
  onAbrirGasto?: (gasto: GastoPlanejado) => void
}

function Linha({ rotulo, valor, className }: { rotulo: string; valor: string | null; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 py-1.5 text-sm", className)}>
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="value-m">{valor === null ? "—" : formatarMoeda(valor)}</span>
    </div>
  )
}

// PLANO-33 e PLANO-34: o realizado da parte e, com previsto, o desvio
function Realizado({ gasto, desvio }: { gasto: string | null; desvio: number | null }) {
  if (gasto === null) return null
  return (
    <>
      <Linha rotulo="Realizado" valor={gasto} />
      {desvio !== null && (
        <p className={cn("text-right text-xs", desvio > 0 ? "text-warn" : "text-muted-foreground")}>
          Desvio de {desvio < 0 ? "−" : ""}
          {formatarPercentual(desvio)}
        </p>
      )}
    </>
  )
}

function ListaDeCategorias({
  rotulo,
  categorias,
  comum,
}: {
  rotulo: string
  categorias: CategoriaDoPlanoDoMes[]
  comum: ComumProps
}) {
  return (
    <ul aria-label={rotulo} className="divide-y divide-border">
      {categorias.map((categoria) => (
        <CategoriaDoPlano
          key={categoria.category}
          categoria={categoria}
          partes={comum.partes}
          mes={comum.mes}
          editavel={comum.editavel}
          onPlano={comum.onPlano}
          onMovida={comum.onMovida}
          onAbrirGasto={comum.onAbrirGasto}
        />
      ))}
    </ul>
  )
}

// PLANO-14, PLANO-22, PLANO-33 e PLANO-34: uma parte no plano do mês, com o
// valor, a soma dos previstos, o livre, o excesso e as categorias dela
export function ParteDoMes({ parte, ...comum }: ComumProps & { parte: ParteDoPlanoDoMes }) {
  const id = useId()
  const livreNegativo = parte.free !== null && paraCentavos(parte.free) < 0
  const excesso = parte.excess !== null && paraCentavos(parte.excess) > 0 ? parte.excess : null

  return (
    <section aria-labelledby={id} className="space-y-3 rounded-lg border border-border bg-card p-4 sm:p-5">
      <h3 id={id} className="display-s">
        {parte.name}
      </h3>

      <div className="divide-y divide-border">
        <Linha rotulo="Valor da parte" valor={parte.amount} />
        <Linha rotulo="Previsto" valor={parte.forecast_total} />
        <Linha rotulo="Livre" valor={parte.free} className={cn(livreNegativo && "text-outflow")} />
      </div>

      <Realizado gasto={parte.spent} desvio={parte.deviation} />

      {excesso && (
        <Alert variant="warning">
          <AlertTriangle aria-hidden className="h-4 w-4" />
          <AlertDescription>
            O previsto passa desta parte em {formatarMoeda(excesso)}. Mova categorias ou reduza previstos.
          </AlertDescription>
        </Alert>
      )}

      {parte.categories.length ? (
        <ListaDeCategorias rotulo={`Categorias de ${parte.name}`} categorias={parte.categories} comum={comum} />
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma categoria nesta parte.</p>
      )}
    </section>
  )
}

// PLANO-23: as categorias sem parte com previsto ficam num grupo próprio,
// com o total e sem livre; as sem previsto ficam recolhidas, para ganhar uma
// parte quando o usuário quiser
export function SemParte({ grupo, ...comum }: ComumProps & { grupo: SemParteDoMes }) {
  const id = useId()
  const [mostrarTodas, setMostrarTodas] = useState(false)
  const comPrevisto = grupo.categories.filter((c) => paraCentavos(c.forecast) > 0)
  const semPrevisto = grupo.categories.filter((c) => !(paraCentavos(c.forecast) > 0))

  if (!grupo.categories.length) return null

  return (
    <section aria-labelledby={id} className="space-y-3 rounded-lg border border-dashed border-border-strong bg-card p-4 sm:p-5">
      <h3 id={id} className="display-s">
        Sem parte
      </h3>

      <div className="divide-y divide-border">
        <Linha rotulo="Total previsto" valor={grupo.forecast_total} />
      </div>

      <Realizado gasto={grupo.spent} desvio={grupo.deviation} />

      {comPrevisto.length > 0 && (
        <ListaDeCategorias rotulo="Categorias sem parte" categorias={comPrevisto} comum={comum} />
      )}

      {semPrevisto.length > 0 &&
        (mostrarTodas ? (
          <ListaDeCategorias rotulo="Categorias sem parte e sem previsto" categorias={semPrevisto} comum={comum} />
        ) : (
          <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setMostrarTodas(true)}>
            Mostrar as categorias sem previsto ({semPrevisto.length})
          </Button>
        ))}
    </section>
  )
}
