"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { AlertTriangle, ArrowRight, Compass, PiggyBank, ShieldCheck, Wallet } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatarPercentual } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"

interface RumoScoreCardProps {
  score: number
  taxaEconomia: number | null
  liquidez: number
  rotasOk: number
  rotasPerto: number
  rotasAcima: number
  temDadosNoMes: boolean
  /** Botão discreto para chamar o Zimi até este card */
  acaoCabecalho?: ReactNode
  /** Slot acima da borda superior direita quando o Zimi pousa neste card */
  zimiSlot?: ReactNode
  className?: string
}

function classificarScore(score: number, temDados: boolean) {
  if (!temDados) {
    return {
      rotulo: "Aguardando dados",
      corTexto: "text-fg-muted",
      corArco: "var(--az-border-strong)",
    }
  }
  if (score >= 75) {
    return {
      rotulo: "No rumo",
      corTexto: "text-inflow",
      corArco: "var(--az-inflow)",
    }
  }
  if (score >= 45) {
    return {
      rotulo: "Em atenção",
      corTexto: "text-gold-line",
      corArco: "var(--az-gold-line)",
    }
  }
  return {
    rotulo: "Fora do rumo",
    corTexto: "text-warn",
    corArco: "var(--az-warn)",
  }
}

interface LinhaDiagnosticoProps {
  icone: ReactNode
  rotulo: string
  valorTexto: string
  percentual: number
  corBarra: string
}

function LinhaDiagnostico({ icone, rotulo, valorTexto, percentual, corBarra }: LinhaDiagnosticoProps) {
  const clamped = Math.max(0, Math.min(100, percentual))
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-2 text-fg-secondary">
          <span aria-hidden="true" className="text-fg-muted">
            {icone}
          </span>
          {rotulo}
        </span>
        <span className="font-mono font-medium text-foreground">{valorTexto}</span>
      </div>
      <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
        <div
          className="h-full origin-left rounded-full transition-transform duration-base ease-az-out"
          style={{
            transform: `scaleX(${clamped / 100})`,
            backgroundColor: corBarra,
          }}
        />
      </div>
    </div>
  )
}

/**
 * Card de Saúde do Rumo (Bússola semicircular inspirada no Print 1,
 * 100% adaptada aos tokens do Azimute). Aproveita financial_score,
 * savings_rate, liquidity_ratio e status de rotas já retornados pela API.
 */
export function RumoScoreCard({
  score,
  taxaEconomia,
  liquidez,
  rotasOk,
  rotasPerto,
  rotasAcima,
  temDadosNoMes,
  acaoCabecalho,
  zimiSlot,
  className,
}: RumoScoreCardProps) {
  const nota = temDadosNoMes ? Math.max(0, Math.min(100, Math.round(score))) : 0
  const status = classificarScore(nota, temDadosNoMes)

  // Arco semicircular: raio 82, centro (110, 102), comprimento total = pi * 82 ≈ 257.6
  const raio = 82
  const comprimentoArco = Math.PI * raio
  const preenchido = (nota / 100) * comprimentoArco

  // Ângulo do ponteiro (de 180° na esquerda até 0° na direita)
  const anguloRad = Math.PI - (nota / 100) * Math.PI
  const pontaX = 110 + Math.cos(anguloRad) * (raio - 14)
  const pontaY = 102 - Math.sin(anguloRad) * (raio - 14)

  const totalRotas = rotasOk + rotasPerto + rotasAcima
  const pctRotasOk = totalRotas > 0 ? Math.round((rotasOk / totalRotas) * 100) : 0
  const mesesLiquidez = Number.isFinite(liquidez) ? Math.max(0, liquidez) : 0
  const pctLiquidez = Math.max(0, Math.min(100, Math.round((mesesLiquidez / 6) * 100)))
  const pctEconomia =
    typeof taxaEconomia === "number" && Number.isFinite(taxaEconomia)
      ? Math.max(0, Math.min(100, Math.round(taxaEconomia)))
      : 0

  return (
    <div className={cn("relative flex flex-col", className)}>
      {zimiSlot}

      <Card className="flex flex-1 flex-col">
        <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-gold-line" aria-hidden="true" />
              <h3>Saúde do rumo</h3>
            </CardTitle>
            <CardDescription>Índice geral do mês</CardDescription>
          </div>
          {acaoCabecalho}
        </CardHeader>

        <CardContent className="flex flex-1 flex-col justify-between gap-5 pt-2">
          {/* Bússola semicircular */}
          <div className="flex flex-col items-center">
            <svg
              viewBox="0 0 220 122"
              className="w-full max-w-[230px] overflow-visible"
              role="img"
              aria-label={
                temDadosNoMes
                  ? `Índice de saúde do rumo: ${nota} de 100. Situação: ${status.rotulo}.`
                  : "Índice de saúde do rumo aguardando dados do mês."
              }
            >
              {/* Trilha de fundo */}
              <path
                d="M 28 102 A 82 82 0 0 1 192 102"
                fill="none"
                stroke="var(--az-border-subtle)"
                strokeWidth="12"
                strokeLinecap="round"
              />

              {/* Arco de progresso */}
              {nota > 0 && (
                <path
                  d="M 28 102 A 82 82 0 0 1 192 102"
                  fill="none"
                  stroke={status.corArco}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={`${preenchido} ${comprimentoArco}`}
                />
              )}

              {/* Ponteiro discreto */}
              {temDadosNoMes && (
                <g>
                  <line
                    x1="110"
                    y1="102"
                    x2={pontaX}
                    y2={pontaY}
                    stroke="var(--az-text-primary)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity="0.7"
                  />
                  <circle
                    cx={pontaX}
                    cy={pontaY}
                    r="4"
                    fill={status.corArco}
                    stroke="var(--az-surface)"
                    strokeWidth="2"
                  />
                </g>
              )}

              {/* Rótulos das extremidades */}
              <text
                x="24"
                y="119"
                textAnchor="middle"
                fill="var(--az-text-muted)"
                fontSize="12"
                fontFamily="var(--font-mono)"
              >
                0
              </text>
              <text
                x="196"
                y="119"
                textAnchor="middle"
                fill="var(--az-text-muted)"
                fontSize="12"
                fontFamily="var(--font-mono)"
              >
                100
              </text>
            </svg>

            <div className="-mt-7 text-center">
              <p className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-foreground">
                {temDadosNoMes ? nota : "—"}
                <span className="text-sm font-normal text-fg-muted">/100</span>
              </p>
              <p className={cn("mt-0.5 text-xs font-medium", status.corTexto)}>{status.rotulo}</p>
            </div>
          </div>

          {/* 3 barras de diagnóstico */}
          <div className="space-y-3 border-t border-border-subtle pt-4">
            <LinhaDiagnostico
              icone={<PiggyBank className="h-3.5 w-3.5" />}
              rotulo="Taxa de economia"
              valorTexto={
                typeof taxaEconomia === "number" && Number.isFinite(taxaEconomia)
                  ? formatarPercentual(taxaEconomia)
                  : "Sem entradas"
              }
              percentual={pctEconomia}
              corBarra="var(--az-inflow)"
            />

            <LinhaDiagnostico
              icone={<Wallet className="h-3.5 w-3.5" />}
              rotulo="Liquidez"
              valorTexto={
                temDadosNoMes
                  ? `${mesesLiquidez.toFixed(1).replace(".", ",")} ${mesesLiquidez === 1 ? "mês" : "meses"}`
                  : "Sem dados"
              }
              percentual={temDadosNoMes ? pctLiquidez : 0}
              corBarra="var(--az-info)"
            />

            <LinhaDiagnostico
              icone={<ShieldCheck className="h-3.5 w-3.5" />}
              rotulo="Rotas no limite"
              valorTexto={totalRotas > 0 ? `${rotasOk} de ${totalRotas}` : "Nenhuma rota"}
              percentual={pctRotasOk}
              corBarra={rotasAcima > 0 ? "var(--az-warn)" : "var(--az-gold-line)"}
            />
          </div>

          {/* Alerta integrado quando há rotas em desvio ou perto do limite */}
          {(rotasAcima > 0 || rotasPerto > 0) && (
            <div className="flex items-center justify-between gap-3 rounded-r-md border border-l-[3px] border-border-subtle border-l-warn bg-canvas/60 px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-warn" aria-hidden="true" />
                <p className="truncate text-xs text-foreground">
                  {rotasAcima > 0
                    ? `${rotasAcima} ${rotasAcima === 1 ? "rota acima" : "rotas acima"} do limite`
                    : `${rotasPerto} ${rotasPerto === 1 ? "rota perto" : "rotas perto"} do limite`}
                </p>
              </div>
              <Link
                href="/orcamentos"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-gold-line hover:underline"
              >
                Ver <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
