"use client"

import { format } from "date-fns"
import { AlertTriangle } from "lucide-react"

import { BarraDaDivisao, PontoDaCor, corDaParte, varDaParte } from "@/components/salario/BarraDaDivisao"
import { ContasDoPote } from "@/components/salario/ContasDoPote"
import { ExplicacaoDoPote } from "@/components/salario/SobreOModelo"
import { Button } from "@/components/ui/button"
import { lerData } from "@/lib/datas"
import { EXPLICACOES_DOS_MODELOS, textoDaFonte } from "@/lib/explicacoes-dos-modelos"
import { formatarMoeda } from "@/lib/dinheiro"
import { baseDaPrevia, montarBarra, percentualParaCampo, textoDaBase } from "@/lib/salario"
import type { OrigemDoPlano, ParteDoPlano, RitmoDoPlano } from "@/types/salario"

interface ResumoDoPlanoProps {
  partes: ParteDoPlano[]
  // O modelo que o plano segue, para o nome e para explicar os potes
  codigoDoModelo?: string | null
  // Partilha Inteligente: origem do plano salvo e ritmo escolhido
  origemDoPlano?: OrigemDoPlano
  ritmoDoPlano?: RitmoDoPlano | ""
  // O salário do mês na tela, base da barra quando há potes em R$
  salarioDoMes?: { month: number; amount: string } | null
  // A média do salário, base da barra sem o salário do mês
  mediaDoSalario?: string
  // Abre o editor com o foco no destino do pote nessa posição
  onEscolherDestino: (indice: number) => void
}

const ROTULO_DO_RITMO: Record<RitmoDoPlano, string> = {
  confortavel: "Confortável",
  equilibrado: "Equilibrado",
  acelerado: "Acelerado",
}

export const regraDaParte = (parte: ParteDoPlano) =>
  parte.rule_type === "PERCENT" ? `${percentualParaCampo(parte.value)}%` : formatarMoeda(parte.value)

// O nome do plano: o modelo que ele segue, ou quantos potes tem
export function nomeDoPlano(
  partes: ParteDoPlano[],
  codigoDoModelo?: string | null,
  origemDoPlano?: OrigemDoPlano,
  ritmoDoPlano?: RitmoDoPlano | "",
): string {
  if (origemDoPlano === "SMART") {
    const ritmo = ritmoDoPlano ? ROTULO_DO_RITMO[ritmoDoPlano] : null
    return ritmo ? `Sob medida · Ritmo ${ritmo}` : "Sob medida"
  }
  const modelo = codigoDoModelo ? EXPLICACOES_DOS_MODELOS[codigoDoModelo] : null
  if (modelo && modelo.codigo !== "personalizado") return modelo.nome
  return `Personalizado, com ${partes.length} ${partes.length === 1 ? "pote" : "potes"}`
}

// Fluxo da Partilha, etapa 1: o modelo, a barra de 100% da divisão e os potes
// numa grade de blocos da mesma altura, cada um com a cor, o nome, a regra,
// as contas (AD-066) e a explicação. O valor de cada pote no mês fica na etapa 3.
export function ResumoDoPlano({
  partes,
  codigoDoModelo,
  origemDoPlano,
  ritmoDoPlano,
  salarioDoMes,
  mediaDoSalario,
  onEscolherDestino,
}: ResumoDoPlanoProps) {
  const codigoEfetivo = origemDoPlano === "SMART" ? "sob_medida" : codigoDoModelo
  const modelo = codigoEfetivo ? EXPLICACOES_DOS_MODELOS[codigoEfetivo] : null
  const base = baseDaPrevia(null, salarioDoMes?.amount, mediaDoSalario)
  const barra = montarBarra(
    partes.map((p) => ({ nome: p.name, regra: p.rule_type, valor: p.value })),
    base?.centavos ?? null,
  )
  const temFixas = partes.some((p) => p.rule_type === "FIXED")

  return (
    <div role="region" aria-label="Plano de divisão" className="space-y-6">
      <div className="space-y-1">
        <p className="text-[15px]">
          <span className="text-fg-secondary">Modelo </span>
          <span className="font-semibold">{nomeDoPlano(partes, codigoDoModelo, origemDoPlano, ritmoDoPlano)}</span>
        </p>
        {modelo?.fonte && <p className="text-[13px] text-fg-secondary">{textoDaFonte(modelo.fonte)}</p>}
      </div>

      <div className="space-y-2">
        <BarraDaDivisao barra={barra} />
        <p className="text-[14px] text-fg-secondary tabular-nums">
          Os potes são atendidos na ordem; o que sobra fica livre na conta onde a entrada caiu.
          {base && ` ${textoDaBase(base, salarioDoMes)}.`}
          {temFixas && " Os percentuais valem sobre o que sobra depois dos potes em R$."}
        </p>
      </div>

      <ul aria-label="Potes do plano" className="grid grid-cols-1 gap-4 sm:auto-rows-fr sm:grid-cols-2 lg:grid-cols-3">
        {partes.map((parte, indice) => {
          const temDestino = parte.destination_type !== null
          return (
            <li
              key={parte.id}
              aria-label={parte.name}
              data-pote-do-plano={indice}
              className="flex min-w-0 flex-col gap-3 rounded-lg p-4"
              style={{ backgroundColor: `color-mix(in oklab, ${varDaParte(indice)} 9%, transparent)` }}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <PontoDaCor className={`self-center ${corDaParte(indice)}`} />
                  <span className="text-[15px] font-semibold leading-[22px]">{parte.name}</span>
                </span>
                <span className="shrink-0 font-mono text-[15px] font-medium tabular-nums">{regraDaParte(parte)}</span>
              </div>

              <ExplicacaoDoPote nome={parte.name} codigoDoModelo={codigoEfetivo} />

              <div className="mt-auto space-y-1 border-t border-border-subtle pt-3">
                {temDestino ? (
                  <ContasDoPote nome={parte.name} destino={parte} />
                ) : (
                  <Button
                    variant="ghost"
                    className="-ml-2 h-10 gap-1.5 px-2 text-[14px] font-medium text-warn hover:bg-elevated hover:text-warn"
                    aria-label={`Escolher para onde vai ${parte.name}`}
                    onClick={() => onEscolherDestino(indice)}
                  >
                    <AlertTriangle aria-hidden className="h-3.5 w-3.5" /> Escolher para onde vai
                  </Button>
                )}
                {parte.goal_monthly_needed && parte.goal_target_date && (
                  <p className="text-[13px] text-fg-secondary tabular-nums">
                    A meta pede {formatarMoeda(parte.goal_monthly_needed)} por mês até{" "}
                    {format(lerData(parte.goal_target_date), "dd/MM/yyyy")}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
