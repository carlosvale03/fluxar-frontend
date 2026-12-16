"use client"

import Link from "next/link"
import { Lock } from "lucide-react"

import { BarraDaDivisao, PontoDaCor, corDaParte } from "@/components/salario/BarraDaDivisao"
import { ComoFunciona } from "@/components/salario/SobreOModelo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { montarBarra, percentualParaCampo, porcentagemNoHistorico } from "@/lib/salario"
import type { ModeloDeDivisao, ReferenciasDoSalario } from "@/types/salario"

interface EscolhaDoModeloProps {
  modelos: ModeloDeDivisao[] | null
  referencias: ReferenciasDoSalario | null
  onEscolher: (modelo: ModeloDeDivisao) => void
  onCancelar?: () => void
  // Já existe um plano salvo: trocar de modelo zera o mapa de categorias (AD-059, AD-061)
  temPlanoSalvo?: boolean
  // Quando false (ex.: plano Essencial), apenas o modelo 50/30/20 fica liberado
  partilhaCompleta?: boolean
}

export function EscolhaDoModelo({
  modelos,
  referencias,
  onEscolher,
  onCancelar,
  temPlanoSalvo,
  partilhaCompleta = true,
}: EscolhaDoModeloProps) {
  return (
    <div role="region" aria-label="Escolha do modelo" className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-0.5">
          <h3 className="text-sm font-medium">Escolha um modelo</h3>
          <p className="text-sm text-muted-foreground">Comece por um modelo conhecido e ajuste os potes depois.</p>
        </div>
        {onCancelar && (
          <Button variant="ghost" className="h-10 shrink-0 rounded-md px-3 self-start" onClick={onCancelar}>
            Voltar ao meu plano
          </Button>
        )}
      </div>

      {temPlanoSalvo && (
        <p role="note" className="rounded-md bg-warn/10 px-3 py-2 text-sm text-warn">
          As categorias voltam para A distribuir com as sugestões do novo modelo.
        </p>
      )}

      {modelos === null ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-md" />
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border" aria-label="Modelos">
          {modelos.map((modelo) => {
            const personalizado = modelo.parts.length === 0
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
                      <p className="text-sm font-medium">{modelo.name}</p>
                      {bloqueado && (
                        <Badge variant="outline" className="gap-1 text-[11px]">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Premium
                        </Badge>
                      )}
                    </div>
                    <p className="text-[13px] text-muted-foreground">
                      {modelo.book ? (
                        <>
                          {modelo.author}, <em>{modelo.book}</em>
                        </>
                      ) : (
                        "Comece do zero."
                      )}
                    </p>
                  </div>

                  {!personalizado && (
                    <>
                      <BarraDaDivisao
                        className="h-2"
                        barra={montarBarra(
                          modelo.parts.map((p) => ({ nome: p.name, regra: p.rule_type, valor: p.value })),
                          null,
                        )}
                      />
                      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                        {modelo.parts.map((parte, indice) => {
                          const historico = porcentagemNoHistorico(parte.reference, referencias)
                          return (
                            <li key={parte.name} className="flex items-center gap-1.5">
                              <PontoDaCor className={corDaParte(indice)} />
                              <span className="text-muted-foreground">{parte.name}</span>
                              <span className="font-medium tabular-nums">{percentualParaCampo(parte.value)}%</span>
                              {historico && <span className="text-muted-foreground">({historico} no seu histórico)</span>}
                            </li>
                          )
                        })}
                      </ul>
                    </>
                  )}

                  {/* Acima da camada do botão, para abrir sem escolher o modelo */}
                  <ComoFunciona codigo={modelo.code} className="relative z-10" />
                </div>

                {bloqueado ? (
                  <Button
                    variant="outline"
                    asChild
                    className="relative z-10 h-10 shrink-0 rounded-md px-4 self-start sm:self-auto"
                  >
                    <Link href="/planos">Liberar no Premium</Link>
                  </Button>
                ) : (
                  /* O ::after cobre a linha toda, para a linha inteira escolher o modelo */
                  <Button
                    variant="outline"
                    className="h-10 shrink-0 rounded-md px-4 self-start after:absolute after:inset-0 after:content-[''] sm:self-auto"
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
      )}
    </div>
  )
}
