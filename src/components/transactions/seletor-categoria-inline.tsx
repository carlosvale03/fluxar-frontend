"use client"

import { useMemo, useState } from "react"
import { CornerDownRight, Search } from "lucide-react"

import { Input } from "@/components/ui/input"
import { LucideIcon } from "@/components/ui/icon-picker"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Category } from "@/types/categories"

interface CategoriaItem extends Category {
  isSubcategory: boolean
  parentIcon?: string
  parentColor?: string
}

export function achatarCategoriasPorTipo(
  categorias: Category[],
  tipo: "INCOME" | "EXPENSE"
): CategoriaItem[] {
  const lista: CategoriaItem[] = []
  categorias
    .filter((c) => c.type === tipo && c.is_active !== false)
    .forEach((parent) => {
      lista.push({ ...parent, isSubcategory: false })
      if (parent.subcategories) {
        parent.subcategories
          .filter((s) => s.is_active !== false)
          .forEach((child) => {
            lista.push({
              ...child,
              isSubcategory: true,
              parentIcon: parent.icon,
              parentColor: parent.color,
            })
          })
      }
    })
  return lista
}

interface SeletorCategoriaInlineProps {
  categorias: Category[]
  tipo: "INCOME" | "EXPENSE"
  categoriaAtualId?: string | null
  disabled?: boolean
  trigger: React.ReactNode
  onSelecionar: (categoryId: string) => Promise<void> | void
  align?: "start" | "center" | "end"
}

export function SeletorCategoriaInline({
  categorias,
  tipo,
  categoriaAtualId,
  disabled = false,
  trigger,
  onSelecionar,
  align = "start",
}: SeletorCategoriaInlineProps) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState("")
  const [salvando, setSalvando] = useState(false)

  const opcoes = useMemo(() => {
    const todas = achatarCategoriasPorTipo(categorias, tipo)
    const termo = busca.trim().toLowerCase()
    if (!termo) return todas
    return todas.filter((c) => c.name.toLowerCase().includes(termo))
  }, [categorias, tipo, busca])

  const escolher = async (id: string) => {
    if (id === categoriaAtualId) {
      setAberto(false)
      return
    }
    setSalvando(true)
    try {
      await onSelecionar(id)
      setAberto(false)
      setBusca("")
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Popover
      open={aberto}
      onOpenChange={(next) => {
        if (disabled) return
        setAberto(next)
        if (!next) setBusca("")
      }}
    >
      <PopoverTrigger asChild disabled={disabled}>
        {trigger}
      </PopoverTrigger>
      <PopoverContent align={align} sideOffset={4} className="w-64 overflow-hidden p-0">
        <div className="border-b border-border-subtle p-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar categoria"
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
        <ScrollArea className="max-h-64 p-1">
          {opcoes.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">Nenhuma categoria.</p>
          ) : (
            opcoes.map((cat) => {
              const selecionada = cat.id === categoriaAtualId
              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={salvando}
                  onClick={() => void escolher(cat.id)}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-elevated ${
                    cat.isSubcategory ? "pl-6" : "font-medium"
                  } ${selecionada ? "bg-elevated text-foreground" : "text-fg-secondary"}`}
                >
                  {cat.isSubcategory && (
                    <CornerDownRight className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                  <LucideIcon
                    name={cat.icon || cat.parentIcon || "Tag"}
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: cat.color || cat.parentColor }}
                  />
                  <span className="truncate">{cat.name}</span>
                </button>
              )
            })
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
