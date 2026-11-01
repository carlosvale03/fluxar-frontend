import * as LucideIcons from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

interface QuadradoDaCategoriaProps {
  nome: string
  // O nome do ícone do lucide e a cor cadastrados na categoria
  icone: string | null
  cor: string | null
  // 40px nas linhas dos potes, 32px nas pílulas
  pequeno?: boolean
}

// O ícone cadastrado, se ele existe no lucide
function iconeDe(nome: string | null): LucideIcon | null {
  if (!nome) return null
  const icone = (LucideIcons as unknown as Record<string, LucideIcon | undefined>)[nome]
  return icone ?? null
}

// PMES-59 e o "Quadrado de categoria" do DESIGN.md: o ícone na cor da
// categoria sobre a mesma cor a 15%. Sem cor ou ícone, a cor neutra e a
// inicial do nome. A cor vem do cadastro do usuário, por isso fica no style.
export function QuadradoDaCategoria({ nome, icone, cor, pequeno = false }: QuadradoDaCategoriaProps) {
  const Icone = iconeDe(icone)
  const comCor = Boolean(cor && Icone)

  return (
    <span
      aria-hidden="true"
      data-quadrado-da-categoria=""
      className={cn(
        "grid shrink-0 place-items-center rounded-[10px] font-semibold",
        pequeno ? "h-8 w-8 text-sm" : "h-10 w-10 text-base",
        !comCor && "bg-fg-secondary/15 text-fg-secondary",
      )}
      style={comCor ? { color: cor!, backgroundColor: `color-mix(in srgb, ${cor} 15%, transparent)` } : undefined}
    >
      {comCor && Icone ? (
        <Icone className={pequeno ? "h-4 w-4" : "h-[18px] w-[18px]"} data-icone={icone ?? undefined} />
      ) : (
        nome.trim().charAt(0).toUpperCase()
      )}
    </span>
  )
}
