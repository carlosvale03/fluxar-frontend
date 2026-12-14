"use client"

import * as React from "react"
import * as LucideIcons from "lucide-react"
import { Check, ChevronsUpDown, Plus, Search, Tag } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import type { Category } from "@/types/categories"

const COR_FALLBACK = "#64748B"

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

function resolverCorCategoria(cor?: string | null): string {
  if (cor && /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(cor.trim())) {
    return cor.trim()
  }
  return COR_FALLBACK
}

function resolverComponenteIcone(
  nome?: string | null
): React.ComponentType<{ className?: string }> | null {
  const limpo = nome?.trim() ?? ""
  if (!limpo || limpo === "circle" || limpo === "HelpCircle") return null
  if (!/^[A-Z][A-Za-z0-9]*$/.test(limpo)) return null
  if (!Object.prototype.hasOwnProperty.call(LucideIcons, limpo)) return null

  const candidato = (LucideIcons as Record<string, unknown>)[limpo]
  if (typeof candidato === "function" || (typeof candidato === "object" && candidato !== null)) {
    return candidato as React.ComponentType<{ className?: string }>
  }
  return null
}

function BadgeIconeCategoria({
  nomeIcone,
  cor,
  tamanho = "sm",
}: {
  nomeIcone?: string | null
  cor?: string | null
  tamanho?: "sm" | "md"
}) {
  const corFinal = resolverCorCategoria(cor)
  const Icone = resolverComponenteIcone(nomeIcone)

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg border border-border/60",
        tamanho === "md" ? "h-7 w-7" : "h-6 w-6"
      )}
      style={{
        backgroundColor: `color-mix(in srgb, ${corFinal} 14%, transparent)`,
        color: corFinal,
      }}
    >
      {Icone ? (
        <Icone className="h-3.5 w-3.5" />
      ) : (
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: corFinal }}
        />
      )}
    </span>
  )
}

interface CategoriaEncontrada {
  categoria: Category
  nomePai?: string | null
}

function buscarCategoriaPorId(
  categories: Category[],
  id: string
): CategoriaEncontrada | null {
  if (!id) return null
  for (const pai of categories) {
    if (pai.id === id) {
      return { categoria: pai, nomePai: pai.parent_name ?? null }
    }
    for (const sub of pai.subcategories ?? []) {
      if (sub.id === id) {
        return { categoria: sub, nomePai: sub.parent_name ?? pai.name }
      }
    }
  }
  return null
}

export interface SeletorCategoriaProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "value" | "onChange" | "type"
  > {
  categories: Category[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  emptyMessage?: string
  fallbackCategory?: Partial<Category> | null
  onCriarNova?: () => void
  rotuloCriarNova?: string
}

export const SeletorCategoria = React.forwardRef<
  HTMLButtonElement,
  SeletorCategoriaProps
>(function SeletorCategoria(
  {
    categories,
    value,
    onChange,
    placeholder = "Escolha uma categoria",
    emptyMessage = "Nenhuma categoria encontrada.",
    fallbackCategory,
    onCriarNova,
    rotuloCriarNova = "Nova categoria",
    disabled,
    className,
    ...triggerProps
  },
  ref
) {
  const [aberto, setAberto] = React.useState(false)
  const [busca, setBusca] = React.useState("")

  React.useEffect(() => {
    if (!aberto) {
      setBusca("")
    }
  }, [aberto])

  const selecionada = React.useMemo(() => {
    const encontrada = buscarCategoriaPorId(categories, value)
    if (encontrada) return encontrada
    if (value && fallbackCategory?.name) {
      return {
        categoria: {
          id: value,
          name: fallbackCategory.name,
          color: fallbackCategory.color ?? COR_FALLBACK,
          icon: fallbackCategory.icon ?? "",
          parent_name: fallbackCategory.parent_name ?? null,
        } as Category,
        nomePai: fallbackCategory.parent_name ?? null,
      }
    }
    return null
  }, [categories, value, fallbackCategory])

  const gruposFiltrados = React.useMemo(() => {
    const termo = normalizarTexto(busca.trim())
    if (!termo) {
      return categories.map((pai) => ({
        pai,
        subcategorias: pai.subcategories ?? [],
      }))
    }

    return categories
      .map((pai) => {
        const paiCorresponde = normalizarTexto(pai.name).includes(termo)
        const subs = pai.subcategories ?? []
        const subsCorrespondentes = paiCorresponde
          ? subs
          : subs.filter((sub) => normalizarTexto(sub.name).includes(termo))

        if (!paiCorresponde && subsCorrespondentes.length === 0) {
          return null
        }

        return {
          pai,
          subcategorias: subsCorrespondentes,
        }
      })
      .filter((grupo): grupo is { pai: Category; subcategorias: Category[] } => grupo !== null)
  }, [categories, busca])

  const escolherCategoria = (id: string) => {
    onChange(id)
    setAberto(false)
  }

  return (
    <Popover open={aberto} onOpenChange={setAberto} modal>
      <PopoverTrigger asChild>
        <Button
          ref={ref}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          aria-haspopup="listbox"
          disabled={disabled}
          className={cn("w-full justify-between px-3 font-normal", className)}
          {...triggerProps}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            {selecionada ? (
              <>
                <BadgeIconeCategoria
                  nomeIcone={selecionada.categoria.icon}
                  cor={selecionada.categoria.color}
                />
                <span className="truncate text-foreground">
                  {selecionada.nomePai ? (
                    <>
                      <span className="text-muted-foreground">{selecionada.nomePai} · </span>
                      <span>{selecionada.categoria.name}</span>
                    </>
                  ) : (
                    selecionada.categoria.name
                  )}
                </span>
              </>
            ) : (
              <>
                <Tag className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate text-muted-foreground">{placeholder}</span>
              </>
            )}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0"
      >
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar categoria ou subcategoria"
            aria-label="Buscar categoria"
            className="h-7 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </div>

        <div
          role="listbox"
          aria-label="Categorias"
          className="max-h-[260px] space-y-1 overflow-y-auto p-1.5"
        >
          {gruposFiltrados.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              {emptyMessage}
            </p>
          ) : (
            gruposFiltrados.map(({ pai, subcategorias }) => {
              const paiSelecionado = value === pai.id
              return (
                <div key={pai.id} className="space-y-0.5">
                  <button
                    type="button"
                    role="option"
                    aria-selected={paiSelecionado}
                    onClick={() => escolherCategoria(pai.id)}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-elevated",
                      paiSelecionado && "bg-elevated font-medium"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <BadgeIconeCategoria nomeIcone={pai.icon} cor={pai.color} />
                      <span className="truncate font-medium text-foreground">{pai.name}</span>
                    </span>
                    {paiSelecionado && (
                      <Check className="h-4 w-4 shrink-0 text-gold-line" aria-hidden="true" />
                    )}
                  </button>

                  {subcategorias.length > 0 && (
                    <div className="ml-5 space-y-0.5 border-l border-border/80 pl-2.5">
                      {subcategorias.map((sub) => {
                        const subSelecionada = value === sub.id
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            role="option"
                            aria-selected={subSelecionada}
                            onClick={() => escolherCategoria(sub.id)}
                            className={cn(
                              "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-elevated",
                              subSelecionada && "bg-elevated font-medium"
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <BadgeIconeCategoria
                                nomeIcone={sub.icon}
                                cor={sub.color || pai.color}
                              />
                              <span className="truncate text-fg-secondary">{sub.name}</span>
                            </span>
                            {subSelecionada && (
                              <Check className="h-4 w-4 shrink-0 text-gold-line" aria-hidden="true" />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        {onCriarNova && (
          <div className="border-t border-border p-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-full justify-start gap-2 text-xs font-medium text-gold-line hover:bg-elevated hover:text-foreground"
              onClick={() => {
                setAberto(false)
                onCriarNova()
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {rotuloCriarNova}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
})
