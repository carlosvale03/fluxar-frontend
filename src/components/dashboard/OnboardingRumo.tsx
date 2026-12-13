"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, CheckCircle, FileArrowUp, Path, Scales, X } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/use-auth"
import { usePlan } from "@/hooks/use-plan"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"

interface OnboardingRumoProps {
  /** Se o usuário já possui entradas ou saídas registradas no mês */
  temLancamentos?: boolean
  /** Se o usuário já possui rotas (orçamentos) configuradas no mês */
  temRotas?: boolean
  /** Compatibilidade legada */
  temDadosNoMes?: boolean
}

/**
 * Trilha inicial progressiva na Ponte de Comando: acompanha o avanço real
 * (conta criada, movimentações, Partilha e Rotas) e só recolhe quando tudo
 * foi concluído ou dispensado pelo usuário.
 */
export function OnboardingRumo({
  temLancamentos,
  temRotas,
  temDadosNoMes,
}: OnboardingRumoProps) {
  const { user } = useAuth()
  const { podeUsar } = usePlan()
  const partilhaLiberada = podeUsar("gestao_do_salario") === true
  const chave = user ? `azimute.onboarding_dispensado.${user.id}` : "azimute.onboarding_dispensado"

  const [dispensado, setDispensado] = useState(true)
  const [temPartilha, setTemPartilha] = useState(false)

  useEffect(() => {
    try {
      setDispensado(window.localStorage.getItem(chave) === "1")
    } catch {
      setDispensado(false)
    }
  }, [chave])

  useEffect(() => {
    if (!partilhaLiberada || dispensado) return
    let ativo = true
    salarioService
      .getPlano()
      .then((plano) => {
        if (ativo) setTemPartilha(plano.has_plan === true)
      })
      .catch(() => {
        // Falha não deve bloquear a Ponte de Comando
      })
    return () => {
      ativo = false
    }
  }, [partilhaLiberada, dispensado])

  const lancamentosFeitos = temLancamentos ?? temDadosNoMes ?? false
  const rotasFeitas = temRotas ?? false

  const passos = [
    {
      titulo: "Subir extrato ou registrar gasto",
      descricao: "Importe OFX/CSV ou registre seu primeiro lançamento.",
      acao: "Importar",
      href: "/importar",
      icone: FileArrowUp,
      concluido: lancamentosFeitos,
    },
    ...(partilhaLiberada
      ? [
          {
            titulo: "Escolher modelo de Partilha",
            descricao: "Divida o salário em potes antes de virar fatura.",
            acao: "Abrir Partilha",
            href: "/salario",
            icone: Scales,
            concluido: temPartilha,
          },
        ]
      : []),
    {
      titulo: "Traçar suas Rotas",
      descricao: "Defina limites por categoria e acompanhe o Desvio.",
      acao: "Configurar",
      href: "/orcamentos",
      icone: Path,
      concluido: rotasFeitas,
    },
  ]

  const totalEtapas = 1 + passos.length
  const etapasConcluidas = 1 + passos.filter((p) => p.concluido).length
  const percentual = Math.round((etapasConcluidas / totalEtapas) * 100)
  const tudoConcluido = etapasConcluidas >= totalEtapas

  if (dispensado || tudoConcluido) return null

  const dispensar = () => {
    setDispensado(true)
    try {
      window.localStorage.setItem(chave, "1")
    } catch {
      setDispensado(true)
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
            {etapasConcluidas} de {totalEtapas} concluídos
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div
            aria-label={`Progresso inicial: ${percentual}%`}
            className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-elevated sm:block"
          >
            <div
              className="h-full rounded-full bg-gold transition-all duration-300"
              style={{ width: `${percentual}%` }}
            />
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

      <div
        className={cn(
          "grid divide-y divide-border-subtle md:divide-x md:divide-y-0",
          passos.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"
        )}
      >
        {passos.map((passo) => {
          const Icone = passo.icone
          return (
            <Link
              key={passo.href}
              href={passo.href}
              className="group flex flex-col justify-between gap-2.5 px-5 py-4 transition-colors duration-fast hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-start sm:gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  {passo.concluido ? (
                    <CheckCircle size={17} weight="fill" className="shrink-0 text-inflow" aria-hidden="true" />
                  ) : (
                    <Icone size={17} weight="duotone" className="shrink-0 text-gold-line" aria-hidden="true" />
                  )}
                  <p className={cn("text-sm font-semibold", passo.concluido ? "text-fg-secondary line-through" : "text-foreground")}>
                    {passo.titulo}
                  </p>
                </div>
                <p className="text-xs leading-relaxed text-fg-secondary">{passo.descricao}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-xs font-medium text-gold-line group-hover:underline">
                {passo.concluido ? "Revisar" : passo.acao}
                <ArrowRight size={13} aria-hidden="true" />
              </span>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
