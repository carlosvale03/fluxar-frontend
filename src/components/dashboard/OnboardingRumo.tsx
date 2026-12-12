"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, FileArrowUp, Path, Scales, X } from "@phosphor-icons/react"

import { Zimi } from "@/components/brand/zimi"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useAuth } from "@/hooks/use-auth"

interface OnboardingRumoProps {
  /** Se o usuário já tem movimentações ou rotas configuradas no mês */
  temDadosNoMes: boolean
}

const PASSOS = [
  {
    numero: "01",
    titulo: "Subir 1 extrato ou fatura",
    descricao: "Importe OFX, CSV ou XLSX em menos de 1 minuto para enxergar parcelas futuras.",
    acao: "Importar agora",
    href: "/importar",
    icone: FileArrowUp,
  },
  {
    numero: "02",
    titulo: "Escolher modelo de Partilha",
    descricao: "Divida seu salário ou pró-labore em potes antes de virar fatura.",
    acao: "Abrir Partilha",
    href: "/salario",
    icone: Scales,
  },
  {
    numero: "03",
    titulo: "Traçar suas Rotas",
    descricao: "Defina limites com margem de tolerância e acompanhe o Desvio em %.",
    acao: "Configurar Rotas",
    href: "/orcamentos",
    icone: Path,
  },
] as const

/**
 * Guia inicial "Rumo em 10 Minutos" na Ponte de Comando: ajuda quem acabou
 * de entrar a ver valor antes de abandonar por atrito de cadastro manual.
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
      // Ignora indisponibilidade de storage em modo privado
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
    <Card className="border-gold/30 bg-surface">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Zimi estado="boas-vindas" tamanho={48} interativo />
            <div className="space-y-0.5">
              <p className="label text-gold-line">Rumo em 10 minutos</p>
              <h2 className="display-s text-foreground">Três passos para sair da planilha hoje</h2>
              <p className="text-xs text-fg-secondary">
                Comece subindo um extrato real — você não precisa digitar gasto por gasto.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={dispensar}
            aria-label="Dispensar guia inicial"
            className="h-8 w-8 shrink-0 p-0 text-fg-muted hover:text-foreground"
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {PASSOS.map((passo) => {
            const Icone = passo.icone
            return (
              <Link
                key={passo.href}
                href={passo.href}
                className="group flex flex-col justify-between gap-3 rounded-lg border border-border-subtle bg-canvas p-4 transition-colors duration-fast hover:border-gold/40 hover:bg-elevated"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-gold-line">{passo.numero}</span>
                    <Icone size={18} weight="duotone" className="text-gold-line" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">{passo.titulo}</p>
                  <p className="text-xs leading-relaxed text-fg-secondary">{passo.descricao}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-gold-line group-hover:underline">
                  {passo.acao}
                  <ArrowRight size={13} aria-hidden="true" />
                </span>
              </Link>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
