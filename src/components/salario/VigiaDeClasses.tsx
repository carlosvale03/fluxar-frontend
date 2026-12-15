"use client"

import { Eye, X } from "lucide-react"

import { Zimi } from "@/components/brand/zimi"
import { COR_SEM_CLASSE, ROTULO_SEM_CLASSE, VALOR_SEM_CLASSE } from "@/lib/classes"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { CategoriaDoPlanoDoMes, PlanoDoMes } from "@/types/salario"

interface CategoriaVigiadaResumo {
  category: string
  categoryName: string
  previstoCentavos: number
  partId: string | null
  partName: string
}

interface ClasseAgrupada {
  id: string
  name: string
  color: string
  previstoCentavos: number
  gastoCentavos: number
  quantidade: number
  categorias: CategoriaVigiadaResumo[]
}

export function idDaClasseDaCategoria(categoria: CategoriaDoPlanoDoMes): string | null {
  if (categoria.expense_class === undefined) return null
  return categoria.expense_class ? categoria.expense_class.id : VALOR_SEM_CLASSE
}

export function infoDaClasseDaCategoria(
  categoria: CategoriaDoPlanoDoMes,
): { id: string; name: string; color: string } | null {
  if (categoria.expense_class === undefined) return null
  if (categoria.expense_class === null) {
    return { id: VALOR_SEM_CLASSE, name: ROTULO_SEM_CLASSE, color: COR_SEM_CLASSE }
  }
  return categoria.expense_class
}

interface VigiaDeClassesProps {
  plano: PlanoDoMes
  classesVigiadas: string[]
  onAlternarClasse: (classeId: string) => void
  onLimpar: () => void
  onIrParaPote: (poteId: string) => void
}

export function VigiaDeClasses({
  plano,
  classesVigiadas,
  onAlternarClasse,
  onLimpar,
  onIrParaPote,
}: VigiaDeClassesProps) {
  const entradas: { categoria: CategoriaDoPlanoDoMes; partId: string | null; partName: string }[] = [
    ...(plano.parts ?? []).flatMap((p) => p.categories.map((c) => ({ categoria: c, partId: p.id, partName: p.name }))),
    ...(plano.to_distribute ?? []).map((c) => ({ categoria: c, partId: null, partName: "A distribuir" })),
    ...(plano.unassigned?.categories ?? []).map((c) => ({ categoria: c, partId: null, partName: "Fora dos potes" })),
  ]

  // Em mocks antigos que ainda não trazem `expense_class`, não exibimos o painel.
  const possuiInformacaoDeClasse = entradas.some(({ categoria }) => categoria.expense_class !== undefined)
  if (!possuiInformacaoDeClasse) return null

  const mapa = new Map<string, ClasseAgrupada>()
  for (const { categoria, partId, partName } of entradas) {
    const info = infoDaClasseDaCategoria(categoria)
    if (!info) continue
    const previstoCentavos = paraCentavos(categoria.forecast)
    const gastoCentavos = categoria.spent ? paraCentavos(categoria.spent) : 0
    const existente = mapa.get(info.id)
    const resumoCat: CategoriaVigiadaResumo = {
      category: categoria.category,
      categoryName: categoria.category_name,
      previstoCentavos,
      partId,
      partName,
    }
    if (existente) {
      existente.previstoCentavos += previstoCentavos
      existente.gastoCentavos += gastoCentavos
      existente.quantidade += 1
      existente.categorias.push(resumoCat)
    } else {
      mapa.set(info.id, {
        id: info.id,
        name: info.name,
        color: info.color,
        previstoCentavos,
        gastoCentavos,
        quantidade: 1,
        categorias: [resumoCat],
      })
    }
  }

  const classesDisponiveis = Array.from(mapa.values()).sort((a, b) => {
    if (a.id === VALOR_SEM_CLASSE) return 1
    if (b.id === VALOR_SEM_CLASSE) return -1
    return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" })
  })

  if (!classesDisponiveis.length) return null

  const selecionadas = classesDisponiveis.filter((c) => classesVigiadas.includes(c.id))
  const totalPrevistoCentavos = selecionadas.reduce((soma, c) => soma + c.previstoCentavos, 0)
  const totalGastoCentavos = selecionadas.reduce((soma, c) => soma + c.gastoCentavos, 0)
  const salarioCentavos = plano.total ? paraCentavos(plano.total) : 0
  const percentualSalario =
    salarioCentavos > 0 ? Math.round((totalPrevistoCentavos / salarioCentavos) * 1000) / 10 : null
  const larguraBarra = percentualSalario !== null ? Math.min(100, Math.round(percentualSalario)) : 0
  const alertaAlto = percentualSalario !== null && percentualSalario > 30
  const nomesSelecionados = selecionadas.map((c) => c.name).join(" + ")
  const corUnica = selecionadas.length === 1 ? selecionadas[0].color : "var(--az-gold-line)"

  const principaisCategorias = selecionadas
    .flatMap((c) => c.categorias)
    .filter((c) => c.previstoCentavos > 0)
    .sort((a, b) => b.previstoCentavos - a.previstoCentavos)
    .slice(0, 4)

  return (
    <section
      aria-label="Vigia de classe de saída"
      className="rounded-2xl border border-border bg-card px-4 py-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface text-fg-secondary"
          >
            <Eye className="h-4 w-4" />
          </span>
          <h3 className="m-0 text-[14px] font-semibold text-foreground">Vigia de classe de saída</h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {classesDisponiveis.map((item) => {
            const ativa = classesVigiadas.includes(item.id)
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={ativa}
                onClick={() => onAlternarClasse(item.id)}
                className={cn(
                  "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  ativa
                    ? "border-gold-line/60 bg-gold/12 text-foreground"
                    : "border-border bg-surface/60 text-fg-secondary hover:border-border-strong hover:text-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.name}</span>
                <span className="font-mono text-[11px] text-fg-muted tabular-nums">{item.quantidade}</span>
              </button>
            )
          })}

          {selecionadas.length > 0 && (
            <button
              type="button"
              onClick={onLimpar}
              className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-medium text-fg-secondary hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Limpar
            </button>
          )}
        </div>
      </div>

      {selecionadas.length === 0 ? (
        <p className="mt-2 text-[13px] text-fg-secondary">
          Marque uma classe (ex.: Dispensável) para acompanhar quanto do salário vai para ela antes de aplicar.
        </p>
      ) : (
        <div className="mt-3 space-y-2.5 rounded-xl bg-surface/70 p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-[12.5px] font-medium text-fg-secondary">Previsto em {nomesSelecionados}</span>
              <span className="font-mono text-[17px] font-semibold text-foreground tabular-nums">
                {formatarMoeda(deCentavos(totalPrevistoCentavos))}
              </span>
              {percentualSalario !== null && (
                <span
                  className={cn(
                    "rounded-md px-1.5 py-0.5 font-mono text-[12px] font-medium tabular-nums",
                    alertaAlto ? "bg-warn/12 text-warn" : "bg-card text-fg-secondary",
                  )}
                >
                  {percentualSalario.toLocaleString("pt-BR")}% do salário
                </span>
              )}
            </div>

            {totalGastoCentavos > 0 && (
              <span className="text-[12.5px] text-fg-secondary tabular-nums">
                Já saiu{" "}
                <span className="font-mono font-medium text-foreground">
                  {formatarMoeda(deCentavos(totalGastoCentavos))}
                </span>
              </span>
            )}
          </div>

          {percentualSalario !== null && (
            <div
              role="img"
              aria-label={`Peso de ${nomesSelecionados} no salário: ${percentualSalario.toLocaleString("pt-BR")}%`}
              className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle"
            >
              <div
                className={cn("h-full rounded-full transition-all duration-300", alertaAlto && "bg-warn")}
                style={{
                  width: `${larguraBarra}%`,
                  backgroundColor: alertaAlto ? undefined : corUnica,
                }}
              />
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <div className="shrink-0">
              <Zimi estado={alertaAlto ? "desvio" : "no-rumo"} tamanho={28} ignorarPreferencia />
            </div>
            <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-fg-secondary">
              {alertaAlto
                ? `Você está prevendo ${formatarMoeda(deCentavos(totalPrevistoCentavos))} (${percentualSalario?.toLocaleString("pt-BR")}% do salário) em ${nomesSelecionados}. Vale revisar as maiores categorias antes de aplicar.`
                : `Previsto de ${formatarMoeda(deCentavos(totalPrevistoCentavos))}${
                    percentualSalario !== null ? ` (${percentualSalario.toLocaleString("pt-BR")}% do salário)` : ""
                  } em ${nomesSelecionados}, dentro de uma faixa confortável para o mês.`}
            </p>
          </div>

          {principaisCategorias.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11.5px] font-medium text-fg-muted">Maiores:</span>
              {principaisCategorias.map((cat) =>
                cat.partId ? (
                  <button
                    key={cat.category}
                    type="button"
                    onClick={() => onIrParaPote(cat.partId!)}
                    className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-card px-2 py-0.5 text-[12px] text-foreground transition-colors hover:border-border-strong hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="truncate max-w-[140px]">{cat.categoryName}</span>
                    <span className="font-mono text-[11.5px] text-fg-secondary tabular-nums">
                      {formatarMoeda(deCentavos(cat.previstoCentavos))}
                    </span>
                  </button>
                ) : (
                  <span
                    key={cat.category}
                    className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-card px-2 py-0.5 text-[12px] text-fg-secondary"
                  >
                    <span className="truncate max-w-[140px]">{cat.categoryName}</span>
                    <span className="font-mono text-[11.5px] tabular-nums">
                      {formatarMoeda(deCentavos(cat.previstoCentavos))}
                    </span>
                  </span>
                ),
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
