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
  xs: "h-6 w-6 rounded-md",
  sm: "h-8 w-8 rounded-lg",
  md: "h-10 w-10 rounded-xl",
  lg: "h-12 w-12 rounded-xl",
} as const

const TAMANHO_ICONE = {
  xs: "h-3.5 w-3.5",
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-6 w-6",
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
  const corMarca = corFallback || instituicao?.cor

  if (url && !erroImagem) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden border border-border-subtle/60 p-0",
          TAMANHOS[tamanho],
          className
        )}
        style={{
          backgroundColor: corMarca
            ? `color-mix(in srgb, ${corMarca} 8%, #f1f5f9)`
            : "#f1f5f9",
        }}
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
