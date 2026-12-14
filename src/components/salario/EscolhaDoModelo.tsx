"use client"

import { Sparkles } from "lucide-react"

import { BarraDaDivisao, PontoDaCor, corDaParte } from "@/components/salario/BarraDaDivisao"
import { ComoFunciona } from "@/components/salario/SobreOModelo"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { montarBarra, percentualParaCampo, porcentagemNoHistorico } from "@/lib/salario"
import { cn } from "@/lib/utils"
import type { ModeloDeDivisao, ReferenciasDoSalario } from "@/types/salario"

interface EscolhaDoModeloProps {
  modelos: ModeloDeDivisao[] | null
  referencias: ReferenciasDoSalario | null
  onEscolher: (modelo: ModeloDeDivisao) => void
  onCancelar?: () => void
  // Já existe um plano salvo: trocar de modelo zera o mapa de categorias (AD-059, AD-061)
  temPlanoSalvo?: boolean
  // P0 #2: mês atual já tem divisão ativa
  temDivisoesAtivas?: boolean
  // Salário base em centavos para simular os potes em reais
  salarioBaseCentavos?: number | null
}

// SALARIO-01 e SALARIO-57: os modelos prontos com o valor em R$ calculado na
// hora quando há salário base, mais a opção discreta de montar do zero.
export function EscolhaDoModelo({
  modelos,
  referencias,
  onEscolher,
  onCancelar,
  temPlanoSalvo,
  temDivisoesAtivas,
  salarioBaseCentavos,
}: EscolhaDoModeloProps) {
  const prontos = modelos?.filter((m) => m.parts.length > 0) ?? []
  const personalizado = modelos?.find((m) => m.parts.length === 0) ?? null
  const base = salarioBaseCentavos && salarioBaseCentavos > 0 ? salarioBaseCentavos : null

  return (
    <div role="region" aria-label="Escolha do modelo" className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-0.5">
          <h3 className="text-[16px] font-semibold">Escolha um modelo para seus potes</h3>
          <p className="text-[14px] text-fg-secondary">
            {base
              ? `Simulação com base em ${formatarMoeda(deCentavos(base))}. Você pode ajustar qualquer pote depois.`
              : "Comece por um modelo pronto e ajuste os potes depois."}
          </p>
        </div>
        {onCancelar && (
          <Button variant="ghost" className="h-10 shrink-0 self-start rounded-md px-3" onClick={onCancelar}>
            Voltar ao meu plano
          </Button>
        )}
      </div>

      {temPlanoSalvo && (
        <p role="note" className="rounded-lg bg-warn/10 px-3.5 py-2.5 text-[14px] text-warn">
          {temDivisoesAtivas
            ? "Este mês já tem divisões ativas: trocar de modelo desvincula o progresso já transferido neste mês e volta as categorias para A distribuir."
            : "As categorias voltam para A distribuir com as sugestões do novo modelo."}
        </p>
      )}

      {modelos === null ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border" aria-label="Modelos">
            {prontos.map((modelo) => {
              const recomendado = !temPlanoSalvo && modelo.code === "50_30_20"
              return (
                <li
                  key={modelo.code}
                  aria-label={modelo.name}
                  className={cn(
                    "relative flex flex-col gap-3 p-4 transition-colors duration-fast hover:bg-elevated focus-within:bg-elevated sm:flex-row sm:items-center",
                    recomendado && "bg-gold/5",
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-semibold">{modelo.name}</p>
                        {recomendado && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-gold/15 px-2 py-0.5 text-[12px] font-medium text-gold-line">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            Recomendado para começar
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-fg-secondary">
                        {modelo.book ? (
                          <>
                            {modelo.author}, <em>{modelo.book}</em>
                          </>
                        ) : (
                          "Comece do zero."
                        )}
                      </p>
                    </div>

                    <BarraDaDivisao
                      className="h-2"
                      barra={montarBarra(
                        modelo.parts.map((p) => ({ nome: p.name, regra: p.rule_type, valor: p.value })),
                        null,
                      )}
                    />
                    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
                      {modelo.parts.map((parte, indice) => {
                        const historico = porcentagemNoHistorico(parte.reference, referencias)
                        const valorSimulado =
                          base && parte.rule_type === "PERCENT"
                            ? deCentavos(Math.round((base * paraCentavos(parte.value)) / 10000))
                            : null
                        return (
                          <li key={parte.name} className="flex items-center gap-1.5">
                            <PontoDaCor className={corDaParte(indice)} />
                            <span className="text-fg-secondary">{parte.name}</span>
                            <span className="font-medium tabular-nums">{percentualParaCampo(parte.value)}%</span>
                            {valorSimulado && (
                              <span className="font-mono text-fg tabular-nums">({formatarMoeda(valorSimulado)})</span>
                            )}
                            {historico && <span className="text-fg-secondary">({historico} no seu histórico)</span>}
                          </li>
                        )
                      })}
                    </ul>

                    {/* Acima da camada do botão, para abrir sem escolher o modelo */}
                    <ComoFunciona codigo={modelo.code} className="relative z-10" />
                  </div>

                  {/* O ::after cobre a linha toda, para a linha inteira escolher o modelo */}
                  <Button
                    variant={recomendado ? "default" : "outline"}
                    className="h-10 shrink-0 self-start rounded-md px-4 after:absolute after:inset-0 after:content-[''] sm:self-auto"
                    onClick={() => onEscolher(modelo)}
                    aria-label={`Usar o modelo ${modelo.name}`}
                  >
                    Usar este modelo
                  </Button>
                </li>
              )
            })}
          </ul>

          {personalizado && (
            <div aria-label={personalizado.name} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3">
              <div className="space-y-1">
                <p className="text-[14px] font-medium">{personalizado.name}</p>
                <p className="text-[13px] text-fg-secondary">Comece do zero e monte seus próprios potes e regras.</p>
                <ComoFunciona codigo={personalizado.code} />
              </div>
              <Button
                variant="ghost"
                className="h-10 px-3"
                aria-label={`Usar o modelo ${personalizado.name}`}
                onClick={() => onEscolher(personalizado)}
              >
                Montar do meu jeito
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
