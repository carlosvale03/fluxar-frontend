"use client"

import { useId, useState } from "react"
import Link from "next/link"
import { ChevronDown, Lock } from "lucide-react"

import { BarraDaDivisao, PontoDaCor, corDaParte } from "@/components/salario/BarraDaDivisao"
import { ComoFunciona } from "@/components/salario/SobreOModelo"
import { Badge } from "@/components/ui/badge"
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
  // Quando o Plano Sob Medida está visível acima, os modelos clássicos ficam recolhidos
  colapsavel?: boolean
  // Quando false (ex.: plano inicial pago), apenas o modelo 50/30/20 fica liberado
  partilhaCompleta?: boolean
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
  colapsavel = false,
  partilhaCompleta = true,
}: EscolhaDoModeloProps) {
  const [aberto, setAberto] = useState(false)
  const idConteudo = useId()
  const prontos = modelos?.filter((m) => m.parts.length > 0) ?? []
  const personalizado = modelos?.find((m) => m.parts.length === 0) ?? null
  const base = salarioBaseCentavos && salarioBaseCentavos > 0 ? salarioBaseCentavos : null

  const conteudo = (
    <div className="space-y-4">
      {!colapsavel && (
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
      )}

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
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card" aria-label="Modelos">
            {prontos.map((modelo) => {
              const bloqueado = !partilhaCompleta && modelo.code !== "50_30_20"
              return (
                <li
                  key={modelo.code}
                  aria-label={modelo.name}
                  className="relative flex flex-col gap-3 p-4 transition-colors duration-fast hover:bg-elevated focus-within:bg-elevated sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-semibold">{modelo.name}</p>
                        {bloqueado && (
                          <Badge variant="outline" className="gap-1 text-[11px]">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Plano superior
                          </Badge>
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

                  {bloqueado ? (
                    <Button
                      variant="outline"
                      asChild
                      className="relative z-10 h-10 shrink-0 self-start rounded-md px-4 sm:self-auto"
                    >
                      <Link href="/planos">Ver planos</Link>
                    </Button>
                  ) : (
                    /* O ::after cobre a linha toda, para a linha inteira escolher o modelo */
                    <Button
                      variant="outline"
                      className="h-10 shrink-0 self-start rounded-md px-4 after:absolute after:inset-0 after:content-[''] sm:self-auto"
                      onClick={() => onEscolher(modelo)}
                      aria-label={`Usar o modelo ${modelo.name}`}
                    >
                      Usar este modelo
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>

          {personalizado && (
            <div aria-label={personalizado.name} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface px-4 py-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[14px] font-medium">{personalizado.name}</p>
                  {!partilhaCompleta && (
                    <Badge variant="outline" className="gap-1 text-[11px]">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Plano superior
                    </Badge>
                  )}
                </div>
                <p className="text-[13px] text-fg-secondary">Comece do zero e monte seus próprios potes e regras.</p>
                <ComoFunciona codigo={personalizado.code} />
              </div>
              {!partilhaCompleta ? (
                <Button variant="outline" asChild className="h-10 px-3">
                  <Link href="/planos">Ver planos</Link>
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  className="h-10 px-3"
                  aria-label={`Usar o modelo ${personalizado.name}`}
                  onClick={() => onEscolher(personalizado)}
                >
                  Montar do meu jeito
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )

  if (colapsavel) {
    return (
      <div role="region" aria-label="Escolha do modelo" className="rounded-xl border border-border-subtle bg-surface">
        <button
          type="button"
          aria-expanded={aberto}
          aria-controls={idConteudo}
          onClick={() => setAberto((atual) => !atual)}
          className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-fast hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 space-y-0.5">
            <span className="block text-[14px] font-semibold text-fg">
              Prefere um modelo clássico ou montar do zero?
            </span>
            <span className="block text-[13px] text-fg-secondary">
              Pague-se primeiro, 50/30/20, Seis potes ou Personalizado
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn("h-5 w-5 shrink-0 text-fg-secondary transition-transform duration-base", aberto && "rotate-180")}
          />
        </button>
        {aberto && (
          <div id={idConteudo} className="border-t border-border-subtle p-4">
            {conteudo}
          </div>
        )}
      </div>
    )
  }

  return (
    <div role="region" aria-label="Escolha do modelo">
      {conteudo}
    </div>
  )
}
