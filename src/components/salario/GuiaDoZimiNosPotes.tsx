"use client"

import { useState } from "react"
import { ArrowRight, ChevronDown, HelpCircle } from "lucide-react"

import { Zimi, type ZimiEstado } from "@/components/brand/zimi"
import { Button } from "@/components/ui/button"
import { nomeDoMes } from "@/lib/datas"
import { paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { MesDoPlano, PlanoDoMes } from "@/types/salario"

interface GuiaDoZimiNosPotesProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  editavel: boolean
  onIrParaPote: (poteId: string) => void
  onIrParaADistribuir: () => void
  onAvancarParaAplicacao?: () => void
}

interface OrientacaoZimi {
  estado: ZimiEstado
  titulo: string
  fala: string
  acao?: {
    rotulo: string
    variante: "default" | "outline"
    comSeta?: boolean
    onClick: () => void
  }
}

export function GuiaDoZimiNosPotes({
  plano,
  mes,
  editavel,
  onIrParaPote,
  onIrParaADistribuir,
  onAvancarParaAplicacao,
}: GuiaDoZimiNosPotesProps) {
  const [ajudaAberta, setAjudaAberta] = useState(false)

  const aDistribuirQtd = plano.to_distribute?.length ?? 0
  const potesEstourados = (plano.parts ?? []).filter((p) => p.excess !== null && paraCentavos(p.excess) > 0)

  const orientacao: OrientacaoZimi = (() => {
    if (aDistribuirQtd > 0) {
      return {
        estado: "analisando",
        titulo: "Comece encaixando o que falta",
        fala: `${aDistribuirQtd} ${aDistribuirQtd === 1 ? "categoria ainda está sem pote" : "categorias ainda estão sem pote"}. Escolha um pote para cada uma abaixo.`,
        acao: {
          rotulo: "Ver categorias sem pote",
          variante: "outline",
          onClick: onIrParaADistribuir,
        },
      }
    }

    if (potesEstourados.length > 0) {
      const primeiro = potesEstourados[0]
      return {
        estado: "desvio",
        titulo:
          potesEstourados.length === 1
            ? `${primeiro.name} passou do teto`
            : `${potesEstourados.length} potes passaram do teto`,
        fala: "Reduza o limite de alguma categoria dentro dele ou mova para outro pote com folga.",
        acao: {
          rotulo: `Abrir ${primeiro.name}`,
          variante: "outline",
          onClick: () => onIrParaPote(primeiro.id),
        },
      }
    }

    if (editavel && !plano.applied) {
      return {
        estado: "no-rumo",
        titulo: "Tudo encaixado nos potes",
        fala: "Os valores já vêm preenchidos pela sua média. Toque em um pote só se quiser ajustar algo, ou siga para aplicar.",
        acao: onAvancarParaAplicacao
          ? {
              rotulo: "Avançar para Aplicação",
              variante: "default",
              comSeta: true,
              onClick: onAvancarParaAplicacao,
            }
          : undefined,
      }
    }

    const mesTexto = nomeDoMes(mes.month)
    return {
      estado: "no-rumo",
      titulo: editavel ? `Potes de ${mesTexto} em dia` : `Resumo de ${mesTexto}`,
      fala: editavel
        ? "Toque em qualquer pote abaixo se quiser revisar ou ajustar algum limite."
        : "Mês encerrado: valores mantidos apenas para consulta.",
    }
  })()

  return (
    <section
      aria-label="Orientação do Zimi nos potes"
      className="rounded-2xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
          <div className="shrink-0">
            <Zimi estado={orientacao.estado} tamanho={48} ignorarPreferencia />
          </div>
          <div className="min-w-0 space-y-1">
            <p className="text-[15px] font-semibold text-foreground">{orientacao.titulo}</p>
            <p className="text-[13px] leading-relaxed text-fg-secondary">{orientacao.fala}</p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={ajudaAberta}
            onClick={() => setAjudaAberta((a) => !a)}
            className="h-9 gap-1.5 px-2.5 text-xs text-fg-secondary hover:text-foreground"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Como funciona?</span>
            <ChevronDown
              className={cn("h-3.5 w-3.5 transition-transform duration-fast", ajudaAberta && "rotate-180")}
              aria-hidden="true"
            />
          </Button>

          {orientacao.acao && (
            <Button
              type="button"
              variant={orientacao.acao.variante}
              size="sm"
              onClick={orientacao.acao.onClick}
              className="h-9 gap-1.5 px-3.5 text-xs"
            >
              <span>{orientacao.acao.rotulo}</span>
              {orientacao.acao.comSeta && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
            </Button>
          )}
        </div>
      </div>

      {ajudaAberta && (
        <div className="mt-3.5 grid grid-cols-1 gap-2.5 rounded-xl bg-surface/80 p-3.5 text-[13px] sm:grid-cols-3">
          <div className="space-y-0.5">
            <p className="font-semibold text-foreground">1. Teto do pote</p>
            <p className="text-fg-secondary">É quanto do seu salário vai para este pote.</p>
          </div>
          <div className="space-y-0.5">
            <p className="font-semibold text-foreground">2. Limite por categoria</p>
            <p className="text-fg-secondary">Começa na sua média. Só mude o valor se quiser gastar diferente neste mês.</p>
          </div>
          <div className="space-y-0.5">
            <p className="font-semibold text-foreground">3. Sobrou ou passou</p>
            <p className="text-fg-secondary">Verde indica folga no pote; laranja avisa que as categorias passaram do teto.</p>
          </div>
        </div>
      )}
    </section>
  )
}
