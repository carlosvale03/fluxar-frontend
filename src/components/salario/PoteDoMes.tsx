"use client"

import { useEffect, useId, useRef, useState } from "react"
import { AlertTriangle, ChevronDown, Plus } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { BarraDeRota } from "@/components/ui/medicao"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { corDaParte, varDaParte } from "@/components/salario/BarraDaDivisao"
import { CategoriaDoPlano } from "@/components/salario/CategoriaDoPlano"
import { useMovimentoReduzido } from "@/hooks/use-midia"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { GastoPlanejado, MesDoPlano, ParteDoPlanoDoMes, PlanoDoMes } from "@/types/salario"

// Uma categoria do plano, com o pote atual: o id, null para "Fora dos potes"
// e undefined para "A distribuir"
export interface CategoriaParaOPote {
  id: string
  name: string
  part: string | null | undefined
}

interface PoteDoMesProps {
  parte: ParteDoPlanoDoMes
  // A posição do pote no plano, que escolhe a cor (a mesma do "Seu plano")
  indice: number
  // A regra do pote no plano de divisão ("55%" ou "R$ 500,00")
  regra?: string | null
  // Os potes do plano, na ordem, para "Mudar de pote"
  potes: { id: string; name: string }[]
  // PMES-21: todas as categorias do plano; as que já estão no pote ficam fora
  categorias: CategoriaParaOPote[]
  mes: MesDoPlano
  // PLANO-25: falso nos meses passados
  editavel: boolean
  // O plano do mês que a API devolveu depois de um ajuste
  onPlano: (plano: PlanoDoMes) => void
  // Uma categoria mudou de pote: o plano do mês é relido
  onMovida: () => void
  onAbrirGasto?: (gasto: GastoPlanejado) => void
  // Abre já na montagem (no desktop, os potes com categorias); o pote que
  // passa do valor vem aberto sempre
  abertoDeInicio?: boolean
}

const quantidadeDeCategorias = (n: number) => `${n} ${n === 1 ? "categoria" : "categorias"}`

// PMES-60 e o "Pote" do DESIGN.md: recipiente na cor do pote com o líquido
// no nível do previsto sobre o valor, limitado a 100%, e a onda no topo. Acima
// do valor, borda e líquido em alerta. O nível sobe por transform (motion-fill).
function NivelDoPote({ indice, nivel, passa }: { indice: number; nivel: number; passa: boolean }) {
  const reduzido = useMovimentoReduzido()
  const recipiente = useRef<HTMLSpanElement>(null)
  // A onda só roda com o pote na tela
  const [visivel, setVisivel] = useState(true)

  useEffect(() => {
    const alvo = recipiente.current
    if (!alvo || typeof IntersectionObserver === "undefined") return
    const observador = new IntersectionObserver(([entrada]) => setVisivel(entrada.isIntersecting))
    observador.observe(alvo)
    return () => observador.disconnect()
  }, [])

  const cor = passa ? "var(--az-warn)" : varDaParte(indice)

  return (
    <span
      ref={recipiente}
      aria-hidden="true"
      data-pote=""
      className="relative block h-[52px] w-11 shrink-0 overflow-hidden rounded-[10px_10px_14px_14px] border-2 bg-canvas"
      style={{ borderColor: cor }}
    >
      <span
        data-nivel={nivel}
        className={cn(
          "absolute inset-0 block opacity-85",
          passa ? "bg-warn" : corDaParte(indice),
          !reduzido && "animate-az-fill transition-transform duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
        )}
        style={{ transform: `translateY(${100 - nivel}%)` }}
      >
        {nivel > 0 && (
          <svg
            viewBox="0 0 88 10"
            className={cn("absolute -top-2 left-0 h-2.5 w-[88px]", !reduzido && visivel && "animate-az-onda")}
            style={{ fill: cor }}
          >
            <path d="M0 6 Q 5.5 0 11 6 T 22 6 T 33 6 T 44 6 T 55 6 T 66 6 T 77 6 T 88 6 V10 H0 Z" />
          </svg>
        )}
      </span>
    </span>
  )
}

// PMES-21: a lista das categorias que não estão no pote; escolher uma move
// a categoria para ele, para todos os meses
function AdicionarCategorias({
  parte,
  categorias,
  onMovida,
}: {
  parte: { id: string; name: string }
  categorias: CategoriaParaOPote[]
  onMovida: () => void
}) {
  const [aberta, setAberta] = useState(false)
  const [gravando, setGravando] = useState(false)
  const idDoRotulo = useId()
  const fora = categorias
    .filter((c) => c.part !== parte.id)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))

  const adicionar = async (categoria: CategoriaParaOPote) => {
    setGravando(true)
    try {
      await salarioService.moverCategoria(categoria.id, parte.id)
      toast.success("Salvo para os próximos meses.")
      setAberta(false)
      onMovida()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível mudar o pote da categoria. Tente de novo." })
    } finally {
      setGravando(false)
    }
  }

  return (
    <Popover open={aberta} onOpenChange={setAberta}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm">
          <Plus aria-hidden /> Adicionar categorias
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1.5">
        <p id={idDoRotulo} className="label px-2.5 pb-1.5 pt-1 text-fg-muted">
          Adicionar a {parte.name}
        </p>
        {fora.length ? (
          <ul aria-labelledby={idDoRotulo} aria-busy={gravando || undefined} className="max-h-72 space-y-0.5 overflow-y-auto">
            {fora.map((categoria) => (
              <li key={categoria.id}>
                <button
                  type="button"
                  disabled={gravando}
                  onClick={() => void adicionar(categoria)}
                  className="flex min-h-9 w-full items-center rounded-md px-2.5 py-1.5 text-left text-sm outline-none transition-colors duration-fast hover:bg-elevated focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {categoria.name}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2.5 py-2 text-sm text-fg-secondary">Todas as categorias já estão neste pote.</p>
        )}
      </PopoverContent>
    </Popover>
  )
}

// PMES-21, PMES-25 a PMES-27, PMES-30, PMES-31, PMES-34 e PMES-60 (com
// PLANO-14, PLANO-22 e PLANO-33): um pote do mês. A linha-resumo traz o
// pote com o nível, o nome, a regra, a barra do previsto, o valor e o livre
// ou "Passa R$ X"; o realizado só com gasto. Abre e fecha as categorias, e
// vem aberto quando o previsto passa do valor.
export function PoteDoMes({
  parte,
  indice,
  regra,
  potes,
  categorias,
  mes,
  editavel,
  onPlano,
  onMovida,
  onAbrirGasto,
  abertoDeInicio = false,
}: PoteDoMesProps) {
  const reduzido = useMovimentoReduzido()
  const idDoCorpo = useId()
  const passa = parte.excess !== null && paraCentavos(parte.excess) > 0
  const [aberto, setAberto] = useState(passa || abertoDeInicio)
  const [passavaAntes, setPassavaAntes] = useState(passa)

  // PMES-26: o pote que passa a estourar depois de um ajuste se abre
  if (passa !== passavaAntes) {
    setPassavaAntes(passa)
    if (passa) setAberto(true)
  }

  const valor = parte.amount !== null ? paraCentavos(parte.amount) : 0
  const previsto = paraCentavos(parte.forecast_total)
  const razao = valor > 0 ? Math.min(previsto / valor, 1) : previsto > 0 ? 1 : 0
  const nivel = Math.round(razao * 1000) / 10
  // PMES-30: realizado e barra só com gasto no mês
  const comGasto = parte.spent !== null && paraCentavos(parte.spent) > 0

  const situacao = passa ? `passa ${formatarMoeda(parte.excess)}` : `livre ${parte.free === null ? "—" : formatarMoeda(parte.free)}`
  const rotulo = `${parte.name}: previsto ${formatarMoeda(parte.forecast_total)} de ${
    parte.amount === null ? "—" : formatarMoeda(parte.amount)
  }, ${situacao}`

  return (
    <section
      aria-label={parte.name}
      className={cn(
        "overflow-hidden rounded-xl border bg-surface shadow-[inset_0_1px_0_var(--az-sheen)]",
        passa ? "border-warn/60" : "border-border-subtle",
      )}
    >
      <h3 className="m-0">
        <button
          type="button"
          aria-label={rotulo}
          aria-expanded={aberto}
          aria-controls={idDoCorpo}
          onClick={() => setAberto((a) => !a)}
          className="grid w-full cursor-pointer grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-4 px-4 py-4 text-left transition-colors duration-fast hover:bg-elevated/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[44px_minmax(0,1fr)_auto_20px] sm:gap-5 sm:px-5"
        >
          <NivelDoPote indice={indice} nivel={nivel} passa={passa} />

          <span className="flex min-w-0 flex-col gap-1.5">
            <span className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="display-s truncate">{parte.name}</span>
              {regra && <span className="font-mono text-xs text-fg-muted">{regra}</span>}
            </span>
            {/* A barra do previsto na cor do pote; muda por transform */}
            <span className="block h-1.5 overflow-hidden rounded-full bg-elevated">
              <span
                data-barra-do-previsto=""
                className={cn(
                  "block h-full origin-left rounded-full",
                  passa ? "bg-warn" : corDaParte(indice),
                  !reduzido && "transition-transform duration-[800ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
                )}
                style={{ transform: `scaleX(${razao})` }}
              />
            </span>
            <span className="flex flex-wrap gap-x-4 text-[13px] text-fg-secondary">
              <span>
                Previsto <span className="font-mono font-medium text-fg tabular-nums">{formatarMoeda(parte.forecast_total)}</span>
              </span>
              <span>{quantidadeDeCategorias(parte.categories.length)}</span>
            </span>
          </span>

          <span className="flex flex-col items-end gap-1">
            <span className="value-l tabular-nums">{parte.amount === null ? "—" : formatarMoeda(parte.amount)}</span>
            {passa ? (
              // PMES-26 e PMES-34: fundo tingido e ícone, sem listra lateral
              <span
                data-excesso=""
                className="inline-flex items-center gap-1 rounded-md bg-warn/12 px-2 py-0.5 font-mono text-[13px] text-warn tabular-nums"
              >
                <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
                Passa {formatarMoeda(parte.excess)}
              </span>
            ) : (
              parte.free !== null && (
                <span
                  className={cn(
                    "font-mono text-[13px] tabular-nums",
                    paraCentavos(parte.free) < 0 ? "text-outflow" : "text-inflow",
                  )}
                >
                  Livre {formatarMoeda(parte.free)}
                </span>
              )
            )}
          </span>

          <ChevronDown
            aria-hidden
            className={cn(
              "hidden h-5 w-5 text-fg-secondary transition-transform duration-base sm:block",
              aberto && "rotate-180",
            )}
          />
        </button>
      </h3>

      {comGasto && (
        <div className="px-4 pb-3 sm:px-5">
          {previsto > 0 ? (
            <BarraDeRota nome="Realizado" gasto={parte.spent!} limite={parte.forecast_total} />
          ) : (
            // Sem previsto, não há desvio a medir
            <p className="flex items-baseline justify-between gap-3 text-sm">
              <span>Realizado</span>
              <span className="value-m text-fg-secondary">{formatarMoeda(parte.spent)}</span>
            </p>
          )}
        </div>
      )}

      {aberto && (
        <div
          id={idDoCorpo}
          className={cn(
            "border-t border-border-subtle px-2 pb-2 pt-1 sm:px-3",
            !reduzido && "animate-in fade-in slide-in-from-top-1 duration-base",
          )}
        >
          {parte.categories.length ? (
            <ul aria-label={`Categorias de ${parte.name}`} className="divide-y divide-border-subtle px-2">
              {parte.categories.map((categoria) => (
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
          ) : (
            // PMES-31
            <p className="px-2 py-4 text-sm text-fg-secondary">Nenhuma categoria neste pote.</p>
          )}
          {editavel && (
            <div className="flex justify-end px-2 pb-1 pt-2">
              <AdicionarCategorias parte={parte} categorias={categorias} onMovida={onMovida} />
            </div>
          )}
        </div>
      )}
    </section>
  )
}
