"use client"

import { useEffect, useState } from "react"
import { Building2, PiggyBank, TrendingUp, Utensils, Wallet } from "lucide-react"

import type { InstituicaoResolvida } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { AccountType } from "@/types/accounts"

interface LogoInstituicaoProps {
  instituicao?: InstituicaoResolvida | null
  corFallback?: string
  tipoConta?: AccountType | string
  tamanho?: "xs" | "sm" | "md" | "lg"
  className?: string
}

const TAMANHOS = {
  xs: "h-5 w-5 rounded-[5px]",
  sm: "h-7 w-7 rounded-md",
  md: "h-10 w-10 rounded-lg",
  lg: "h-11 w-11 rounded-lg",
} as const

const TAMANHO_ICONE = {
  xs: "h-3 w-3",
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-5 w-5",
} as const

function iniciais(nome: string): string {
  const palavras = nome
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 1 && !["banco", "de", "do", "da"].includes(p.toLowerCase()))
  if (palavras.length >= 2) {
    return `${palavras[0][0]}${palavras[1][0]}`.toUpperCase()
  }
  return nome.trim().slice(0, 2).toUpperCase()
}

export function LogoInstituicao({
  instituicao,
  corFallback,
  tipoConta,
  tamanho = "md",
  className,
}: LogoInstituicaoProps) {
  const [erroImagem, setErroImagem] = useState(false)
  const url = instituicao?.logoUrl ?? null

  useEffect(() => {
    setErroImagem(false)
  }, [url])

  const cor = corFallback || instituicao?.cor || "var(--az-text-muted)"

  if (url && !erroImagem) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden border border-border-subtle bg-white p-1 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.04)]",
          TAMANHOS[tamanho],
          className
        )}
      >
        <img
          src={url}
          alt=""
          loading="lazy"
          onError={() => setErroImagem(true)}
          className="h-full w-full object-contain"
        />
      </span>
    )
  }

  // Fallback semântico ou monograma na cor da marca
  const iconeClasse = TAMANHO_ICONE[tamanho]
  let conteudo: React.ReactNode = <Wallet className={iconeClasse} />

  if (instituicao?.categoria === "beneficio" || tipoConta === AccountType.VOUCHER) {
    conteudo = <Utensils className={iconeClasse} />
  } else if (instituicao?.categoria === "corretora" || tipoConta === AccountType.INVESTMENT) {
    conteudo = <TrendingUp className={iconeClasse} />
  } else if (tipoConta === AccountType.PIGGY_BANK || tipoConta === AccountType.SAVINGS) {
    conteudo = <PiggyBank className={iconeClasse} />
  } else if (instituicao?.nome && instituicao.categoria !== "carteira") {
    conteudo = (
      <span className={cn("font-mono font-bold leading-none", tamanho === "xs" ? "text-[9px]" : "text-xs")}>
        {iniciais(instituicao.nome)}
      </span>
    )
  } else if (instituicao?.categoria === "banco") {
    conteudo = <Building2 className={iconeClasse} />
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center border border-border bg-elevated",
        TAMANHOS[tamanho],
        className
      )}
      style={{
        color: cor,
        backgroundColor: `color-mix(in srgb, ${cor} 12%, var(--az-surface-elevated, transparent))`,
      }}
    >
      {conteudo}
    </span>
  )
}
