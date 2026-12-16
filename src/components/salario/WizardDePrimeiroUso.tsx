"use client"

import { useState } from "react"
import { ArrowLeft, Check } from "lucide-react"

import { Zimi } from "@/components/brand/zimi"
import { EditorDoPlano, type ParteInicial } from "@/components/salario/EditorDoPlano"
import { EscolhaDoModelo } from "@/components/salario/EscolhaDoModelo"
import { type EstadoSobMedida, PlanoSobMedida } from "@/components/salario/PlanoSobMedida"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { Skeleton } from "@/components/ui/skeleton"
import { paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { Account } from "@/types/accounts"
import type { Goal } from "@/types/goals"
import type {
  ModeloDeDivisao,
  PlanoDoMes,
  PlanoDoSalario,
  ReferenciasDoSalario,
} from "@/types/salario"

interface WizardDePrimeiroUsoProps {
  modelos: ModeloDeDivisao[] | null
  referencias: ReferenciasDoSalario | null
  contas: Account[]
  metas: Goal[]
  dividirDepois: string | null
  onSalvo: (plano: PlanoDoSalario, planoDoMes?: PlanoDoMes) => void
  onContaCriada: () => Promise<void> | void
  onAbrirCategorias?: () => void
  partilhaCompleta?: boolean
}

const PASSOS = [
  { numero: 1, titulo: "Salário e modelo" },
  { numero: 2, titulo: "Contas de cada pote" },
] as const

// Fluxo guiado de 1º uso (!temPlano): 2 passos focados.
// Passo 1 mostra o salário mensal (opcional) simulando em tempo real os
// valores em reais de cada modelo pronto; Passo 2 escolhe as contas e salva.
export function WizardDePrimeiroUso({
  modelos,
  referencias,
  contas,
  metas,
  dividirDepois,
  onSalvo,
  onContaCriada,
  onAbrirCategorias,
  partilhaCompleta = true,
}: WizardDePrimeiroUsoProps) {
  const sugestaoInicial =
    referencias?.month_salary?.amount ??
    (referencias?.history.salary_average && paraCentavos(referencias.history.salary_average) > 0
      ? referencias.history.salary_average
      : "")

  const [passo, setPasso] = useState<1 | 2>(1)
  const [salarioDigitado, setSalarioDigitado] = useState<string>(sugestaoInicial)
  const [salarioTocado, setSalarioTocado] = useState(false)
  const [modeloSelecionado, setModeloSelecionado] = useState<ModeloDeDivisao | null>(null)
  const [partes, setPartes] = useState<ParteInicial[]>([])
  const [versaoEditor, setVersaoEditor] = useState(0)
  // Inicia recolhido enquanto o PlanoSobMedida carrega para evitar salto visual
  const [estadoSobMedida, setEstadoSobMedida] = useState<"carregando" | EstadoSobMedida>(
    partilhaCompleta ? "carregando" : "indisponivel",
  )
  const sobMedidaVisivel = partilhaCompleta && estadoSobMedida !== "indisponivel"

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
    setPasso(2)
  }

  const ajustarSobMedida = (partesSugeridas: ParteInicial[]) => {
    setModeloSelecionado(null)
    setPartes(partesSugeridas)
    setVersaoEditor((v) => v + 1)
    setPasso(2)
  }

  return (
    <section aria-label="Configuração inicial da partilha" className="space-y-6">
      {dividirDepois && (
        <Alert variant="info" role="status">
          <AlertDescription>
            Escolha um modelo e salve o seu plano. Em seguida, a revisão da divisão abre.
          </AlertDescription>
        </Alert>
      )}

      {passo === 2 && (
        <ol aria-label="Passos da configuração inicial" className="grid grid-cols-2 gap-2">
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
      )}

      {passo === 1 && (
        <div className="space-y-5">
          {/* Salário base opcional que alimenta tanto o Plano Sob Medida quanto os modelos clássicos */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-card p-4 sm:flex-row sm:items-center sm:px-6 sm:py-4">
            <div className="flex items-start gap-3">
              {!sobMedidaVisivel && (
                <div className="shrink-0">
                  <Zimi estado="boas-vindas" tamanho={48} interativo ignorarPreferencia />
                </div>
              )}
              <div className="space-y-0.5">
                <h2 className="text-[16px] font-semibold">Vamos dividir seu salário em potes</h2>
                <p className="text-[13px] leading-relaxed text-fg-secondary">
                  Informe quanto você ganha por mês (opcional) para calcular os valores em reais em cada pote.
                </p>
                {onAbrirCategorias && (
                  <button
                    type="button"
                    onClick={onAbrirCategorias}
                    className="text-[13px] font-medium text-fg-secondary underline-offset-4 hover:text-fg hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Categorias de salário
                  </button>
                )}
              </div>
            </div>
            <div className="w-full shrink-0 space-y-1 sm:w-52">
              <label htmlFor="salario-inicial-wizard" className="text-[12px] font-medium text-fg-secondary">
                Quanto você ganha (opcional)
              </label>
              <MoneyInput
                id="salario-inicial-wizard"
                variante="compacto"
                value={salarioEfetivo}
                onValueChange={(valor) => {
                  setSalarioTocado(true)
                  setSalarioDigitado(valor ?? "")
                }}
                className="h-10 tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col gap-5">
            {partilhaCompleta && (
              <div className={estadoSobMedida === "aguardando_historico" ? "order-2" : "order-1"}>
                <PlanoSobMedida
                  contas={contas}
                  salarioExterno={salarioEfetivo}
                  onAplicado={(resposta) => onSalvo(resposta.plan, resposta.month_plan)}
                  onAjustarNoEditor={ajustarSobMedida}
                  onEstadoChange={setEstadoSobMedida}
                />
              </div>
            )}

            {(!partilhaCompleta || estadoSobMedida !== "carregando") && (
              <div className={partilhaCompleta && estadoSobMedida === "aguardando_historico" ? "order-1" : "order-2"}>
                {modelos === null ? (
                  <Skeleton className="h-44 w-full rounded-xl" />
                ) : (
                  <EscolhaDoModelo
                    modelos={modelos}
                    referencias={referencias}
                    onEscolher={escolherModelo}
                    salarioBaseCentavos={salarioCentavos}
                    colapsavel={partilhaCompleta && estadoSobMedida === "elegivel"}
                    partilhaCompleta={partilhaCompleta}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {passo === 2 && (
        <div className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="ghost" className="h-9 px-2.5" onClick={() => setPasso(1)}>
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
            onSalvo={(salvo) => onSalvo(salvo)}
            onTrocarModelo={() => setPasso(1)}
            onContaCriada={onContaCriada}
            somenteDestinos={!partilhaCompleta}
          />
        </div>
      )}
    </section>
  )
}
