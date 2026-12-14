"use client"

import { CornerDownRight, Pencil, PlusCircle, Trash2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { LucideIcon } from "@/components/ui/icon-picker"
import { COR_SEM_CLASSE, ROTULO_SEM_CLASSE } from "@/lib/classes"
import { cn } from "@/lib/utils"
import { Category } from "@/types/categories"

const CATEGORY_ICON_MAP: Record<string, string> = {
  moradia: "Home",
  alimentação: "Utensils",
  transporte: "Car",
  saúde: "HeartPulse",
  educação: "GraduationCap",
  lazer: "Gamepad2",
  salário: "Banknote",
  outros: "Tag",
  investimentos: "TrendingUp",
  presentes: "Gift",
  mercado: "ShoppingBasket",
  restaurante: "Coffee",
  assinaturas: "Tv",
  internet: "Wifi",
  telefone: "Smartphone",
  luz: "Zap",
  água: "Droplets",
}

export function getCategoryIcon(category: Category): string {
  if (category.icon && category.icon !== "Tag" && category.icon !== "circle" && category.icon !== "") {
    return category.icon
  }
  return CATEGORY_ICON_MAP[category.name.toLowerCase()] || "Tag"
}

// CLASSE-19: a classe efetiva com a cor dela, e "(herdada)" quando vem da mãe.
export function ClasseDaCategoria({ categoria }: { categoria: Category }) {
  const classe = categoria.effective_class
  const cor = classe?.color ?? COR_SEM_CLASSE
  const texto = classe ? `${classe.name}${categoria.class_inherited ? " (herdada)" : ""}` : ROTULO_SEM_CLASSE
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border-strong px-2 py-0.5 text-xs font-medium"
      style={{ color: cor }}
    >
      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: cor }} />
      {texto}
    </span>
  )
}

export function IconeDaCategoria({
  cor,
  icone,
  pequeno = false,
}: {
  cor: string
  icone: string
  pequeno?: boolean
}) {
  const corSegura = cor || "#64748B"
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl border border-border-subtle",
        pequeno ? "h-7 w-7 rounded-lg" : "h-10 w-10"
      )}
      style={{
        color: corSegura,
        backgroundColor: `color-mix(in srgb, ${corSegura} 14%, var(--az-surface-elevated, transparent))`,
      }}
    >
      <LucideIcon name={icone} className={pequeno ? "h-3.5 w-3.5" : "h-5 w-5"} />
    </span>
  )
}

interface CategoriaCardProps {
  categoria: Category
  subcategoriasAtivasCount: number
  limiteDeSubcategorias: number | null
  subcategoriasNoLimite: boolean
  onNovaSubcategoria: (cat: Category) => void
  onEditar: (cat: Category) => void
  onExcluir: (cat: Category) => void
}

export function CategoriaCard({
  categoria,
  subcategoriasAtivasCount,
  limiteDeSubcategorias,
  subcategoriasNoLimite,
  onNovaSubcategoria,
  onEditar,
  onExcluir,
}: CategoriaCardProps) {
  const cor = categoria.color || "#64748B"
  const subcategorias = categoria.subcategories ?? []
  const ehDespesa = categoria.type === "EXPENSE"
  const percentualSub =
    limiteDeSubcategorias && limiteDeSubcategorias > 0
      ? Math.min(100, Math.round((subcategoriasAtivasCount / limiteDeSubcategorias) * 100))
      : subcategoriasAtivasCount > 0
        ? Math.min(100, Math.max(16, subcategoriasAtivasCount * 20))
        : 14

  return (
    <Card className="group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/80 transition-all duration-fast hover:border-border-strong">
      {/* Topo estilo pasta com faixa suave na cor da categoria e notch no canto direito */}
      <div
        className="relative flex items-start justify-between gap-2 pb-3 pl-5 pt-4"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${cor} 16%, transparent) 0%, color-mix(in srgb, ${cor} 5%, transparent) 55%, transparent 100%)`,
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 pr-2">
          <IconeDaCategoria cor={cor} icone={getCategoryIcon(categoria)} />

          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="display-s truncate text-foreground">{categoria.name}</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={ehDespesa ? "destructive" : "success"} className="text-[11px]">
                {ehDespesa ? "Saída" : "Entrada"}
              </Badge>
              {categoria.is_default && (
                <Badge variant="secondary" className="text-[11px]">
                  Padrão
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Notch superior direito com ações acessíveis */}
        <div className="flex shrink-0 items-center gap-0.5 self-start rounded-bl-2xl border-b border-l border-border/80 bg-surface/95 px-2 py-1 text-fg-secondary">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-foreground"
            onClick={() => onNovaSubcategoria(categoria)}
            disabled={subcategoriasNoLimite}
            title="Nova subcategoria"
            aria-label={`Nova subcategoria em ${categoria.name}`}
          >
            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          {!categoria.is_default && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-fg-muted hover:text-foreground"
                onClick={() => onEditar(categoria)}
                title="Editar categoria"
                aria-label={`Editar ${categoria.name}`}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-fg-muted hover:text-outflow"
                onClick={() => onExcluir(categoria)}
                title="Excluir categoria"
                aria-label={`Excluir ${categoria.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Corpo: classe, barra proporcional e subcategorias */}
      <div className="flex flex-1 flex-col gap-3.5 px-5 pb-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {ehDespesa ? (
            <ClasseDaCategoria categoria={categoria} />
          ) : (
            <span className="text-xs text-muted-foreground">Categoria de entrada</span>
          )}
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {subcategoriasAtivasCount}
            {limiteDeSubcategorias !== null ? ` / ${limiteDeSubcategorias}` : ""}{" "}
            {subcategoriasAtivasCount === 1 && limiteDeSubcategorias === null ? "subcategoria" : ""}
          </span>
        </div>

        {/* Barra na cor da categoria */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
          <div
            className="h-full rounded-full transition-all duration-fast"
            style={{
              width: `${percentualSub}%`,
              backgroundColor: cor,
            }}
          />
        </div>

        {subcategorias.length > 0 ? (
          <ul className="mt-1 space-y-1.5 border-t border-border-subtle pt-3">
            {subcategorias.map((sub) => (
              <li
                key={sub.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-surface/60 px-2.5 py-1.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <IconeDaCategoria cor={sub.color} icone={getCategoryIcon(sub)} pequeno />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-fg-secondary">{sub.name}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {ehDespesa && <ClasseDaCategoria categoria={sub} />}
                  {!sub.is_default && (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-fg-muted hover:text-foreground"
                        onClick={() => onEditar(sub)}
                        aria-label={`Editar ${sub.name}`}
                        title="Editar"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-fg-muted hover:text-outflow"
                        onClick={() => onExcluir(sub)}
                        aria-label={`Excluir ${sub.name}`}
                        title="Excluir"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-auto border-t border-border-subtle pt-3 text-xs text-muted-foreground">
            Nenhuma subcategoria vinculada.
          </p>
        )}
      </div>
    </Card>
  )
}
