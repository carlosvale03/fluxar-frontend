"use client"

import { AlertTriangle, CheckCircle2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { AplicarNasRotas } from "@/components/salario/AplicacaoDoMes"
import { ID_DE_A_DISTRIBUIR, irParaEtapa, textoDeDistribuir, type ProximaAcao } from "@/components/salario/IndicadorDeEtapas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { cn } from "@/lib/utils"
import type { MesDoPlano, PlanoDoMes } from "@/types/salario"

interface BarraDeAcaoDoMesProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  // A próxima ação pendente do mês, na ordem das etapas; null quando nada falta
  proxima: ProximaAcao | null
  // Enquanto o plano de divisão está em edição, a próxima ação é salvá-lo
  editandoPlano?: boolean
  onPlano: (plano: PlanoDoMes) => void
  onAplicado: () => void
  onDividir: (entradaId: string) => void
  // Abre a escolha das entradas do mês
  onConfirmarEntradas: () => void
}

const potesQuePassam = (n: number) => (n === 1 ? "1 pote passa do valor" : `${n} potes passam do valor`)

// PMES-61 e o fluxo da Partilha (a "Barra de ação fixa" do DESIGN.md): fixa
// no rodapé da página, com o previsto, o livre, os potes que passam do valor
// e a próxima ação do mês como o único botão dourado da página, na ordem das
// etapas: "Confirmar entradas", "Distribuir N categorias", "Aplicar nas
// Rotas" e "Dividir <entrada>"; com tudo feito, o selo "Mês aplicado"
export function BarraDeAcaoDoMes({
  plano,
  mes,
  proxima,
  editandoPlano = false,
  onPlano,
  onAplicado,
  onDividir,
  onConfirmarEntradas,
}: BarraDeAcaoDoMesProps) {
  const partes = plano.parts ?? []
  const previsto = partes.reduce((soma, p) => soma + paraCentavos(p.forecast_total), 0)
  const total = plano.total ? paraCentavos(plano.total) : null
  const livre = total === null ? null : total - previsto
  const passam = partes.filter((p) => p.excess !== null && paraCentavos(p.excess) > 0).length

  const acao = editandoPlano ? (
    <p className="text-[14px] text-fg-secondary">Salve o plano para seguir</p>
  ) : proxima?.tipo === "confirmar" ? (
    <Button className="h-10 px-5" onClick={onConfirmarEntradas}>
      Confirmar entradas
    </Button>
  ) : proxima?.tipo === "distribuir" ? (
    <Button className="h-10 px-5" onClick={() => irParaEtapa(ID_DE_A_DISTRIBUIR)}>
      {textoDeDistribuir(proxima.quantas)}
    </Button>
  ) : proxima?.tipo === "aplicar" ? (
    <AplicarNasRotas plano={plano} mes={mes} onPlano={onPlano} onAplicado={onAplicado} destaque />
  ) : proxima?.tipo === "dividir" ? (
    <Button className="h-10 max-w-full px-5" onClick={() => onDividir(proxima.entrada.id)}>
      <span className="truncate">Dividir {proxima.entrada.description}</span>
    </Button>
  ) : (
    <p role="status" className="inline-flex min-h-10 items-center gap-2 text-[14px] font-semibold text-inflow">
      <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
      Mês aplicado
    </p>
  )

  return (
    <div
      role="region"
      aria-label="Resumo do mês"
      className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-sticky -mx-4 border-t border-border-subtle bg-surface/95 px-4 py-3 backdrop-blur-sm sm:mx-0 sm:rounded-lg sm:border sm:px-6 md:bottom-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-[14px] text-fg-secondary">
          <span>
            Previsto{" "}
            <span className="font-mono text-[16px] font-medium text-fg tabular-nums">{formatarMoeda(deCentavos(previsto))}</span>
            {plano.total && <span className="tabular-nums"> de {formatarMoeda(plano.total)}</span>}
          </span>
          {livre !== null && (
            <span>
              Livre{" "}
              <span className={cn("font-mono text-[16px] font-medium tabular-nums", livre < 0 ? "text-outflow" : "text-inflow")}>
                {formatarMoeda(deCentavos(livre))}
              </span>
            </span>
          )}
          {passam > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-warn">
              <AlertTriangle aria-hidden className="h-4 w-4" />
              {potesQuePassam(passam)}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-inflow">
              <CheckCircle2 aria-hidden className="h-4 w-4" />
              Todos os potes cabem
            </span>
          )}
        </div>
        <div className="flex min-w-0 max-w-full items-center">{acao}</div>
      </div>
    </div>
  )
}
