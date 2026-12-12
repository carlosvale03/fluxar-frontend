"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle, FileArrowUp, Path, Scales, X } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/use-auth"

interface OnboardingRumoProps {
  /** Se o usuário já tem movimentações ou rotas configuradas no mês */
  temDadosNoMes: boolean
}

const PASSOS = [
  {
    titulo: "Subir 1 extrato ou fatura",
    descricao: "Importe OFX, CSV ou XLSX em menos de 1 minuto.",
    acao: "Importar",
    href: "/importar",
    icone: FileArrowUp,
  },
  {
    titulo: "Escolher modelo de Partilha",
    descricao: "Divida o salário em potes antes de virar fatura.",
    acao: "Abrir Partilha",
    href: "/salario",
    icone: Scales,
  },
  {
    titulo: "Traçar suas Rotas",
    descricao: "Defina limites por categoria e acompanhe o Desvio.",
    acao: "Configurar",
    href: "/orcamentos",
    icone: Path,
  },
] as const

/**
 * Trilha inicial compacta na Ponte de Comando (sem cards aninhados e com
 * indicador de progresso inicial — Efeito Gradiente de Meta).
 */
export function OnboardingRumo({ temDadosNoMes }: OnboardingRumoProps) {
  const { user } = useAuth()
  const chave = user ? `azimute.onboarding_dispensado.${user.id}` : "azimute.onboarding_dispensado"
  const [visivel, setVisivel] = useState(false)

  useEffect(() => {
    if (temDadosNoMes) {
      setVisivel(false)
      return
    }
    try {
      setVisivel(window.localStorage.getItem(chave) !== "1")
    } catch {
      setVisivel(true)
    }
  }, [chave, temDadosNoMes])

  if (!visivel) return null

  const dispensar = () => {
    setVisivel(false)
    try {
      window.localStorage.setItem(chave, "1")
    } catch {
      setVisivel(false)
    }
  }

  return (
    <section
      aria-labelledby="titulo-onboarding"
      className="overflow-hidden rounded-xl border border-gold/30 bg-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id="titulo-onboarding" className="display-s text-foreground">
            Primeiros passos no Azimute
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-inflow">
            <CheckCircle size={15} weight="fill" aria-hidden="true" />
            Conta criada (1 de 4)
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div
            aria-label="Progresso inicial: 25%"
            className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-elevated sm:block"
          >
            <div className="h-full w-1/4 rounded-full bg-gold" />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={dispensar}
            aria-label="Dispensar guia inicial"
            className="min-h-11 min-w-11 shrink-0 p-0 text-fg-muted hover:text-foreground md:min-h-8 md:min-w-8"
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="grid divide-y divide-border-subtle md:grid-cols-3 md:divide-x md:divide-y-0">
        {PASSOS.map((passo) => {
          const Icone = passo.icone
          return (
            <Link
              key={passo.href}
              href={passo.href}
              className="group flex flex-col justify-between gap-2.5 px-5 py-4 transition-colors duration-fast hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-start sm:gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <Icone size={17} weight="duotone" className="shrink-0 text-gold-line" aria-hidden="true" />
                  <p className="text-sm font-semibold text-foreground">{passo.titulo}</p>
                </div>
                <p className="text-xs leading-relaxed text-fg-secondary">{passo.descricao}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-xs font-medium text-gold-line group-hover:underline">
                {passo.acao}
                <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
