"use client"

import { useId, useState } from "react"
import { motion } from "framer-motion"
import { Boxes } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EscolhaDoPote } from "@/components/salario/EscolhaDoPote"
import { QuadradoDaCategoria } from "@/components/salario/QuadradoDaCategoria"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { salarioService } from "@/services/salario"
import type { CategoriaADistribuir } from "@/types/salario"

interface ADistribuirProps {
  categorias: CategoriaADistribuir[]
  // Os potes do plano, na ordem, para a lista de potes
  potes: { id: string; name: string }[]
  // PLANO-25: falso nos meses passados
  editavel: boolean
  // Uma categoria ganhou pote: o plano do mês é relido
  onMudou: () => void
}

const comPrevisto = (c: CategoriaADistribuir) => paraCentavos(c.forecast) > 0

interface PilulaProps {
  categoria: CategoriaADistribuir
  potes: { id: string; name: string }[]
  editavel: boolean
  ocupada: boolean
  onAceitar: (categoria: CategoriaADistribuir) => void
  onMudou: () => void
}

// Uma categoria sem pote: o quadrado, o nome (que abre a lista de potes), o
// previsto, a marca "Nova" e a sugestão de pote
function Pilula({ categoria, potes, editavel, ocupada, onAceitar, onMudou }: PilulaProps) {
  const nome = categoria.category_name
  const sugestao = categoria.suggested_part

  return (
    // A mesma chave de layout da linha no pote: aceitar leva a pílula até ele
    <motion.li
      layoutId={`categoria-${categoria.category}`}
      aria-label={nome}
      className="flex min-h-14 max-w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-border-strong bg-surface py-2 pl-2 pr-3"
    >
      <QuadradoDaCategoria nome={nome} icone={categoria.category_icon} cor={categoria.category_color} pequeno />
      <div className="flex min-w-0 flex-col">
        <span className="flex items-center gap-2">
          {editavel ? (
            <EscolhaDoPote
              categoria={{ id: categoria.category, name: nome }}
              potes={potes}
              atual={undefined}
              onMovida={onMudou}
            >
              <button
                type="button"
                aria-haspopup="listbox"
                className="truncate rounded-sm text-left text-[15px] font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {nome}
              </button>
            </EscolhaDoPote>
          ) : (
            <span className="truncate text-[15px] font-semibold">{nome}</span>
          )}
          {/* PMES-23 */}
          {categoria.is_new && <Badge variant="info">Nova</Badge>}
        </span>
        <span className="font-mono text-[14px] tabular-nums text-fg-secondary">{formatarMoeda(categoria.forecast)}</span>
      </div>
      <div className="flex items-center gap-2 text-[13px] text-fg-secondary sm:ml-1 sm:border-l sm:border-border-subtle sm:pl-3">
        {sugestao ? (
          <>
            <span>Sugerido: {sugestao.name}</span>
            {editavel && (
              <Button
                variant="outline"
                className="h-10 px-3 text-[13px]"
                disabled={ocupada}
                onClick={() => onAceitar(categoria)}
              >
                Aceitar
              </Button>
            )}
          </>
        ) : (
          <span>Sem sugestão</span>
        )}
      </div>
    </motion.li>
  )
}

// PMES-16 a PMES-18 e PMES-23: as categorias sem pote gravado, no topo da
// etapa 3 (Potes), num bloco tingido, sem borda. As com previsto vêm primeiro; as sem previsto ficam recolhidas.
export function ADistribuir({ categorias, potes, editavel, onMudou }: ADistribuirProps) {
  const idDoTitulo = useId()
  const [mostrarSemPrevisto, setMostrarSemPrevisto] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)

  if (!categorias.length) return null

  const primeiro = categorias.filter(comPrevisto)
  const semPrevisto = categorias.filter((c) => !comPrevisto(c))
  const algumaSugestao = categorias.some((c) => c.suggested_part)

  // PMES-17: grava o pote sugerido de uma categoria
  const aceitar = async (categoria: CategoriaADistribuir) => {
    if (!categoria.suggested_part) return
    setOcupado(categoria.category)
    try {
      await salarioService.moverCategoria(categoria.category, categoria.suggested_part.id)
      toast.success("Salvo para os próximos meses.")
      onMudou()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível mudar o pote da categoria. Tente de novo." })
    } finally {
      setOcupado(null)
    }
  }

  // PMES-18: as sem sugestão continuam aqui
  const aceitarTodas = async () => {
    setOcupado("todas")
    try {
      await salarioService.aceitarSugestoesDePote()
      toast.success("Salvo para os próximos meses.")
      onMudou()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível aceitar as sugestões. Tente de novo.", tentarDeNovo: aceitarTodas })
    } finally {
      setOcupado(null)
    }
  }

  const pilulas = (lista: CategoriaADistribuir[], rotulo: string) => (
    <ul aria-label={rotulo} className="flex flex-wrap gap-2.5">
      {lista.map((categoria) => (
        <Pilula
          key={categoria.category}
          categoria={categoria}
          potes={potes}
          editavel={editavel}
          ocupada={ocupado !== null}
          onAceitar={aceitar}
          onMudou={onMudou}
        />
      ))}
    </ul>
  )

  return (
    <section
      aria-labelledby={idDoTitulo}
      className="space-y-4 rounded-lg bg-info/5 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-info/15 text-info">
            <Boxes className="h-[18px] w-[18px]" />
          </span>
          <div>
            <h3 id={idDoTitulo} className="text-[16px] font-semibold">
              A distribuir ({categorias.length})
            </h3>
            <p className="text-[14px] text-fg-secondary">Categorias sem pote. Até ganhar um pote, o previsto delas não conta em nenhum.</p>
          </div>
        </div>
        {editavel && algumaSugestao && (
          <Button variant="outline" className="h-10" disabled={ocupado !== null} onClick={aceitarTodas}>
            Aceitar sugestões
          </Button>
        )}
      </div>

      {primeiro.length > 0 && pilulas(primeiro, "Categorias a distribuir")}

      {semPrevisto.length > 0 &&
        (mostrarSemPrevisto ? (
          pilulas(semPrevisto, "Categorias a distribuir sem previsto")
        ) : (
          <Button variant="ghost" className="-ml-3 h-10 px-3" onClick={() => setMostrarSemPrevisto(true)}>
            Mais {semPrevisto.length} sem previsto
          </Button>
        ))}
    </section>
  )
}
