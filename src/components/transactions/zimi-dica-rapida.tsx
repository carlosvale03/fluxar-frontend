"use client"

import { useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowUpRight, Compass, X } from "lucide-react"

import { Zimi } from "@/components/brand/zimi"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

interface ZimiDicaRapidaProps {
  nomeContaExemplo?: string
  nomeCartaoExemplo?: string
  onSelecionarExemplo: (texto: string) => void
  alinhamento?: "start" | "end"
  className?: string
}

function resumirNome(nome: string | undefined, fallback: string): string {
  if (!nome?.trim()) return fallback
  const limpo = nome.trim()
  if (limpo.length <= 16) return limpo.toLowerCase()
  const primeira = limpo.split(/\s+/)[0]
  return (primeira || fallback).toLowerCase()
}

export function ZimiDicaRapida({
  nomeContaExemplo,
  nomeCartaoExemplo,
  onSelecionarExemplo,
  alinhamento = "end",
  className,
}: ZimiDicaRapidaProps) {
  const [aberto, setAberto] = useState(false)
  const reduzido = useReducedMotion()

  const conta = resumirNome(nomeContaExemplo, "nubank")
  const cartao = resumirNome(nomeCartaoExemplo, "inter")

  const exemplos = [
    {
      texto: `45,90 mercado ${conta}`,
      tag: "Saída",
      classeTag: "border-outflow/25 bg-outflow/10 text-outflow",
      explicacao: "Preenche valor, descrição, conta e categoria.",
    },
    {
      texto: `120 tenis 3x ${cartao}`,
      tag: "Cartão 3x",
      classeTag: "border-border-strong bg-elevated text-foreground",
      explicacao: "Detecta cartão e parcelamento automático.",
    },
    {
      texto: `+3500 salario ${conta}`,
      tag: "Entrada",
      classeTag: "border-inflow/25 bg-inflow/10 text-inflow",
      explicacao: "O sinal + marca o lançamento como entrada.",
    },
    {
      texto: `38,50 farmacia pix ${conta}`,
      tag: "Pix / Débito",
      classeTag: "border-info/25 bg-info/10 text-info",
      explicacao: "Use pix ou débito para priorizar a conta.",
    },
  ]

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Abrir dicas do Zimi para digitação rápida"
          title="Ver exemplos com o Zimi"
          className={cn(
            "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            aberto
              ? "border-gold/50 bg-gold/10 text-foreground"
              : "border-border bg-surface text-fg-secondary hover:border-gold/40 hover:bg-elevated hover:text-foreground",
            className
          )}
        >
          <Compass className="h-3.5 w-3.5 text-gold-line" aria-hidden="true" />
          <span>Zimi</span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align={alinhamento}
        sideOffset={8}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="z-[60] w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-xl border-border-strong bg-elevated p-0 shadow-[0_14px_34px_rgba(11,18,32,0.18)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.55)]"
      >
        <motion.div
          initial={reduzido ? false : { opacity: 0, y: 6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Cabeçalho com o Zimi */}
          <div className="flex items-start gap-3 border-b border-border-subtle bg-surface px-4 py-3">
            <div className="shrink-0 -mt-1">
              <Zimi estado="analisando" tamanho={52} interativo ignorarPreferencia />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-foreground">Digitação rápida</p>
                <button
                  type="button"
                  onClick={() => setAberto(false)}
                  aria-label="Fechar dicas do Zimi"
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-elevated hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-fg-secondary">
                Escreva valor, descrição e conta ou cartão numa linha só. Clique num exemplo para testar.
              </p>
            </div>
          </div>

          {/* Lista interativa de exemplos */}
          <div className="space-y-1.5 p-2.5">
            {exemplos.map((ex) => (
              <button
                key={ex.texto}
                type="button"
                onClick={() => {
                  onSelecionarExemplo(ex.texto)
                  setAberto(false)
                }}
                className="group flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg border border-border-subtle bg-surface/80 px-3 py-2 text-left transition-colors duration-fast hover:border-gold/40 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <code className="font-mono text-xs font-medium text-foreground">
                      {ex.texto}
                    </code>
                    <span
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none",
                        ex.classeTag
                      )}
                    >
                      {ex.tag}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{ex.explicacao}</p>
                </div>
                <ArrowUpRight
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gold-line"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>

          {/* Rodapé educativo curto */}
          <div className="border-t border-border-subtle bg-surface/60 px-3.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Dica: o nome ou apelido do banco (nu, inter, itau, bb, c6) escolhe a conta ou cartão.
          </div>
        </motion.div>
      </PopoverContent>
    </Popover>
  )
}
