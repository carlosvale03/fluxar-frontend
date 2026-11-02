"use client"

import { useState } from "react"
import { format } from "date-fns"
import { AlertTriangle, Check, CheckCircle2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { estadosDasEtapas } from "@/components/salario/EtapasDoMes"
import { useMovimentoReduzido } from "@/hooks/use-midia"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { MesDoPlano, PlanoDoMes } from "@/types/salario"

interface BarraDeAcaoDoMesProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  // O plano do mês que a API devolveu depois de aplicar
  onPlano: (plano: PlanoDoMes) => void
}

const potesQuePassam = (n: number) => (n === 1 ? "1 pote passa do valor" : `${n} potes passam do valor`)

// PMES-48: "Vai criar 2 Rotas e atualizar 1"
function textoDaPrevia({ create, update }: { create: number; update: number }): string {
  return `Vai criar ${create} ${create === 1 ? "Rota" : "Rotas"} e atualizar ${update}`
}

// PMES-47 a PMES-49 e PMES-61 (a "Barra de ação fixa" do DESIGN.md): fixa
// no rodapé da seção, com o previsto e o livre totais, os potes que passam
// do valor e "Aplicar nas Rotas", com a prévia antes de confirmar. Aplicado,
// o botão vira o selo (motion-done).
export function BarraDeAcaoDoMes({ plano, mes, onPlano }: BarraDeAcaoDoMesProps) {
  const reduzido = useMovimentoReduzido()
  const [previaAberta, setPreviaAberta] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  // O pulso só acompanha a aplicação feita agora, não o plano já aplicado
  const [acabouDeAplicar, setAcabouDeAplicar] = useState(false)

  const partes = plano.parts ?? []
  const previsto = partes.reduce((soma, p) => soma + paraCentavos(p.forecast_total), 0)
  const total = plano.total ? paraCentavos(plano.total) : null
  const livre = total === null ? null : total - previsto
  const passam = partes.filter((p) => p.excess !== null && paraCentavos(p.excess) > 0).length
  const [entradas, potes] = estadosDasEtapas(plano)
  // PMES-47: nada falta nas etapas
  const pronto = !plano.applied && entradas === "concluida" && potes === "concluida"
  const previa = plano.apply_preview ?? { create: 0, update: 0 }

  const aplicar = async () => {
    setAplicando(true)
    try {
      const novo = await salarioService.aplicar(mes)
      setPreviaAberta(false)
      setAcabouDeAplicar(true)
      onPlano(novo)
      toast.success("Plano aplicado nas Rotas.")
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível aplicar o plano nas Rotas. Tente de novo.", tentarDeNovo: aplicar })
    } finally {
      setAplicando(false)
    }
  }

  return (
    <div
      role="region"
      aria-label="Resumo do mês"
      className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-sticky -mx-5 -mb-5 rounded-b-lg border-t border-border-subtle bg-surface/95 px-5 py-3.5 backdrop-blur-sm sm:-mx-6 sm:-mb-6 sm:px-6 md:bottom-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm text-fg-secondary">
          <span>
            Previsto{" "}
            <span className="font-mono text-base font-medium text-fg tabular-nums">{formatarMoeda(deCentavos(previsto))}</span>
            {plano.total && <> de {formatarMoeda(plano.total)}</>}
          </span>
          {livre !== null && (
            <span>
              Livre{" "}
              <span className={cn("font-mono text-base font-medium tabular-nums", livre < 0 ? "text-outflow" : "text-inflow")}>
                {formatarMoeda(deCentavos(livre))}
              </span>
            </span>
          )}
          {passam > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-warn">
              <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
              {potesQuePassam(passam)}
            </span>
          ) : (
            <span className="text-[13px] text-inflow">Todos os potes cabem</span>
          )}
        </div>

        {plano.applied ? (
          // PMES-49
          <p
            role="status"
            className={cn(
              "inline-flex min-h-10 items-center gap-2 rounded-md border border-inflow/60 px-4 py-2 text-sm font-semibold text-inflow",
              acabouDeAplicar && !reduzido && "animate-az-done",
            )}
          >
            <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
            {plano.applied_at
              ? `Aplicado nas Rotas em ${format(new Date(plano.applied_at), "dd/MM/yyyy")}. As mudanças vão direto para as Rotas.`
              : "Aplicado nas Rotas. As mudanças vão direto para as Rotas."}
          </p>
        ) : (
          plano.editable && (
            <div className="flex flex-wrap items-center gap-3">
              {pronto && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-fg">
                  <Check aria-hidden className="h-4 w-4 text-inflow" />
                  Pronto para aplicar
                </span>
              )}
              <Popover open={previaAberta} onOpenChange={setPreviaAberta}>
                <PopoverTrigger asChild>
                  <Button size="lg">Aplicar nas Rotas</Button>
                </PopoverTrigger>
                {/* PMES-48: a prévia antes de gravar */}
                <PopoverContent align="end" side="top" className="w-72 space-y-3">
                  <p className="text-sm font-semibold">{textoDaPrevia(previa)}</p>
                  <p className="text-xs text-fg-secondary">O previsto de cada categoria vira a Rota dela no mês.</p>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setPreviaAberta(false)}>
                      Cancelar
                    </Button>
                    <Button variant="outline" size="sm" loading={aplicando} onClick={aplicar}>
                      Confirmar
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          )
        )}
      </div>
    </div>
  )
}
