"use client"

import { Tag, X } from "lucide-react"

import { cn } from "@/lib/utils"

interface MarcadorTagProps {
  nome: string
  cor?: string | null
  tamanho?: "xs" | "sm"
  onRemover?: () => void
  className?: string
}

const COR_PADRAO_TAG = "#6366f1"

export function MarcadorTag({
  nome,
  cor,
  tamanho = "sm",
  onRemover,
  className,
}: MarcadorTagProps) {
  const corSegura = cor?.trim() || COR_PADRAO_TAG

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1 rounded-full border font-medium",
        tamanho === "xs"
          ? "px-2 py-0.5 text-[11px] leading-tight"
          : cn("py-0.5 pl-2.5 text-xs", onRemover ? "pr-1" : "pr-2.5"),
        className
      )}
      style={{
        backgroundColor: `color-mix(in srgb, ${corSegura} 14%, transparent)`,
        borderColor: `color-mix(in srgb, ${corSegura} 34%, transparent)`,
        color: `color-mix(in srgb, ${corSegura} 78%, var(--az-text-primary, currentColor))`,
      }}
    >
      <Tag
        className={tamanho === "xs" ? "h-2.5 w-2.5 shrink-0" : "h-3 w-3 shrink-0"}
        style={{ color: corSegura }}
        aria-hidden="true"
      />
      <span className="truncate">{nome}</span>
      {onRemover ? (
        <button
          type="button"
          aria-label={`Remover o marcador ${nome}`}
          onClick={(e) => {
            e.stopPropagation()
            onRemover()
          }}
          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-current/70 transition-colors duration-fast hover:bg-black/10 hover:text-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      ) : null}
    </span>
  )
}
