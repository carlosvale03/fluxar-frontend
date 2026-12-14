"use client"

import { useState } from "react"
import { ArrowLeft, ArrowRight, Check } from "lucide-react"

import { Zimi } from "@/components/brand/zimi"
import { EditorDoPlano, type ParteInicial } from "@/components/salario/EditorDoPlano"
import { EscolhaDoModelo } from "@/components/salario/EscolhaDoModelo"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { Skeleton } from "@/components/ui/skeleton"
import { paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { Account } from "@/types/accounts"
import type { Goal } from "@/types/goals"
import type { ModeloDeDivisao, PlanoDoSalario, ReferenciasDoSalario } from "@/types/salario"

interface WizardDePrimeiroUsoProps {
  modelos: ModeloDeDivisao[] | null
  referencias: ReferenciasDoSalario | null
  contas: Account[]
  metas: Goal[]
  dividirDepois: string | null
  onSalvo: (plano: PlanoDoSalario) => void
  onContaCriada: () => Promise<void> | void
}

const PASSOS = [
  { numero: 1, titulo: "Quanto você ganha" },
  { numero: 2, titulo: "Modelo de divisão" },
  { numero: 3, titulo: "Onde guardar cada pote" },
] as const

// Fluxo guiado de 1º uso (!temPlano): 1 decisão clara por vez, sem exibir
// etapas vazias abaixo.
export function WizardDePrimeiroUso({
  modelos,
  referencias,
  contas,
  metas,
  dividirDepois,
  onSalvo,
  onContaCriada,
}: WizardDePrimeiroUsoProps) {
  const sugestaoInicial =
    referencias?.month_salary?.amount ??
    (referencias?.history.salary_average && paraCentavos(referencias.history.salary_average) > 0
      ? referencias.history.salary_average
      : "")

  const [passo, setPasso] = useState<1 | 2 | 3>(1)
  const [salarioDigitado, setSalarioDigitado] = useState<string>(sugestaoInicial)
  const [salarioTocado, setSalarioTocado] = useState(false)
  const [modeloSelecionado, setModeloSelecionado] = useState<ModeloDeDivisao | null>(null)
  const [partes, setPartes] = useState<ParteInicial[]>([])
  const [versaoEditor, setVersaoEditor] = useState(0)

  const salarioEfetivo = salarioTocado ? salarioDigitado : salarioDigitado || sugestaoInicial
  const salarioCentavos = salarioEfetivo ? paraCentavos(salarioEfetivo) : null
  const salarioSimulado =
    salarioEfetivo && salarioCentavos && salarioCentavos > 0
      ? { month: new Date().getMonth() + 1, amount: salarioEfetivo }
      : referencias?.month_salary

  const escolherModelo = (modelo: ModeloDeDivisao) => {
    setModeloSelecionado(modelo)
    setPartes(modelo.parts)
    setVersaoEditor((v) => v + 1)
    setPasso(3)
  }

  return (
    <section aria-label="Configuração inicial da partilha" className="space-y-6">
      {dividirDepois && (
        <Alert variant="info" role="status">
          <AlertDescription>
            Monte seu plano rápido abaixo. Assim que salvar, abrimos a revisão da divisão da sua entrada.
          </AlertDescription>
        </Alert>
      )}

      {/* Barra de progresso do wizard */}
      <ol aria-label="Passos da configuração inicial" className="grid grid-cols-3 gap-2">
        {PASSOS.map((item) => {
          const concluido = passo > item.numero
          const atual = passo === item.numero
          return (
            <li
              key={item.numero}
              aria-current={atual ? "step" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-[13px]",
                atual
                  ? "border-gold-line/60 bg-gold/8 font-semibold text-foreground"
                  : concluido
                    ? "border-inflow/40 bg-inflow/8 text-inflow"
                    : "border-border-subtle bg-card text-fg-secondary",
              )}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-current font-mono text-[12px]">
                {concluido ? <Check className="h-3.5 w-3.5" /> : item.numero}
              </span>
              <span className="truncate">{item.titulo}</span>
            </li>
          )
        })}
      </ol>

      <div className="rounded-2xl border border-border/80 bg-card p-5 sm:p-6">
        {passo === 1 && (
          <div className="mx-auto max-w-lg space-y-6 py-2">
            <div className="flex items-start gap-3.5">
              <div className="shrink-0">
                <Zimi estado="boas-vindas" tamanho={56} interativo ignorarPreferencia />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-[20px] font-semibold leading-tight">
                  Quanto você recebe por mês, em média?
                </h2>
                <p className="text-[14px] leading-relaxed text-fg-secondary">
                  Pode ser um valor aproximado. Uso isso apenas para mostrar quanto vai para cada pote em reais.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="salario-inicial-wizard" className="text-[14px] font-medium">
                Salário mensal aproximado
              </label>
              <MoneyInput
                id="salario-inicial-wizard"
                value={salarioEfetivo}
                onValueChange={(valor) => {
                  setSalarioTocado(true)
                  setSalarioDigitado(valor ?? "")
                }}
                className="h-12 text-lg tabular-nums"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSalarioTocado(true)
                  setSalarioDigitado("")
                  setPasso(2)
                }}
              >
                Pular esta etapa
              </Button>
              <Button type="button" className="h-10 px-5" onClick={() => setPasso(2)}>
                Ver modelos recomendados
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {passo === 2 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="ghost" className="h-9 px-2.5" onClick={() => setPasso(1)}>
                <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Ajustar salário
              </Button>
            </div>

            {modelos === null ? (
              <Skeleton className="h-52 w-full rounded-xl" />
            ) : (
              <EscolhaDoModelo
                modelos={modelos}
                referencias={referencias}
                onEscolher={escolherModelo}
                salarioBaseCentavos={salarioCentavos}
              />
            )}
          </div>
        )}

        {passo === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="ghost" className="h-9 px-2.5" onClick={() => setPasso(2)}>
                <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Trocar modelo
              </Button>
              <p className="text-[13px] text-fg-secondary">
                Escolha a conta onde cada pote fica guardado e salve o plano.
              </p>
            </div>

            <EditorDoPlano
              key={versaoEditor}
              partesIniciais={partes}
              codigoDoModelo={modeloSelecionado?.code}
              contas={contas}
              metas={metas}
              referencias={referencias}
              salarioDoMes={salarioSimulado}
              onSalvo={onSalvo}
              onTrocarModelo={() => setPasso(2)}
              onContaCriada={onContaCriada}
            />
          </div>
        )}
      </div>
    </section>
  )
}
