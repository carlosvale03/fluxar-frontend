"use client"

import { BarChart3, Pencil, Tag as TagIcon, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Tag as TagType } from "@/types/categories"

interface TagCardProps {
  tag: TagType
  analisePorTag: boolean
  proporcaoUso?: number
  onAnalisar: (tag: TagType) => void
  onEditar: (tag: TagType) => void
  onExcluir: (tag: TagType) => void
}

const COR_FALLBACK_TAG = "#6366f1"

// Card estilo pasta com recorte (notch) no canto superior direito para ações
// rápidas do marcador e destaque visual na cor escolhida pelo usuário.
export function TagCard({
  tag,
  analisePorTag,
  proporcaoUso,
  onAnalisar,
  onEditar,
  onExcluir,
}: TagCardProps) {
  const cor = tag.color || COR_FALLBACK_TAG
  const larguraBarra =
    typeof proporcaoUso === "number" && proporcaoUso > 0
      ? Math.min(100, Math.max(8, Math.round(proporcaoUso)))
      : 100

  return (
    <Card className="group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border-border bg-card transition-all duration-fast hover:border-border-strong">
      {/* Topo estilo pasta com faixa suave na cor do marcador e notch no canto direito */}
      <div
        className="relative flex items-start justify-between gap-2 pb-3 pl-4 pt-4"
        style={{
          background: `linear-gradient(135deg, color-mix(in srgb, ${cor} 18%, transparent) 0%, color-mix(in srgb, ${cor} 5%, transparent) 60%, transparent 100%)`,
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 pr-1">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border-subtle"
            style={{
              color: cor,
              backgroundColor: `color-mix(in srgb, ${cor} 14%, var(--az-surface-elevated, transparent))`,
            }}
          >
            <TagIcon className="h-4 w-4" />
          </span>

          <div className="flex min-w-0 flex-col">
            <h3 className="truncate text-sm font-semibold text-foreground">{tag.name}</h3>
            <span className="font-mono text-[11px] uppercase text-muted-foreground">{cor}</span>
          </div>
        </div>

        {/* Notch superior direito com ações sempre acessíveis */}
        <div className="flex shrink-0 items-center gap-0.5 self-start rounded-bl-2xl border-b border-l border-border/80 bg-surface/95 px-2 py-1 text-fg-secondary shadow-[inset_0_-1px_0_rgba(0,0,0,0.02)]">
          {analisePorTag && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-fg-muted hover:text-foreground"
              title="Analisar marcador"
              aria-label={`Ver a análise do marcador ${tag.name}`}
              onClick={(e) => {
                e.stopPropagation()
                onAnalisar(tag)
              }}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-foreground"
            title="Editar marcador"
            aria-label={`Editar o marcador ${tag.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onEditar(tag)
            }}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-fg-muted hover:text-outflow"
            title="Excluir marcador"
            aria-label={`Excluir o marcador ${tag.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onExcluir(tag)
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Corpo com barra proporcional/acento na cor e atalho para análise */}
      <div className="flex flex-1 flex-col justify-between gap-3 px-4 pb-4 pt-2">
        <div className="space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
            <div
              className="h-full rounded-full transition-all duration-fast"
              style={{
                width: `${larguraBarra}%`,
                backgroundColor: cor,
              }}
            />
          </div>
          {typeof tag.usage_count === "number" && (
            <p className="text-[11px] text-muted-foreground">
              {tag.usage_count === 0
                ? "Sem lançamentos vinculados"
                : `${tag.usage_count} ${tag.usage_count === 1 ? "lançamento" : "lançamentos"}`}
            </p>
          )}
        </div>

        {analisePorTag && (
          <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: cor }}
              />
              Monitor de foco
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onAnalisar(tag)}
              className="h-7 gap-1 px-2 text-xs text-fg-secondary hover:text-foreground"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              Ver análise
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
