"use client"

import { useId, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { AlertTriangle, ArrowRight, Check, ChevronDown, Sparkles, Target } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { useMovimentoReduzido } from "@/hooks/use-midia"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { percentualParaCampo } from "@/lib/salario"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type {
  EscopoDoInsight,
  InsightDaPartilha,
  ItemPreviewInsight,
  MesDoPlano,
  RespostaAplicarInsight,
  RespostaDispensarInsight,
  TipoDeInsight,
} from "@/types/salario"

interface SugestaoDoZimiProps {
  insight: InsightDaPartilha
  mes: MesDoPlano
  editavel: boolean
  onAplicado: (resposta: RespostaAplicarInsight) => void
  onDispensado: (resposta: RespostaDispensarInsight) => void
}

function estiloPorTipo(tipo: TipoDeInsight) {
  if (tipo === "income_drop" || tipo === "persistent_overshoot") {
    return {
      container: "border-warn/35 bg-warn/8",
      iconeWrap: "bg-warn/15 text-warn",
      Icone: AlertTriangle,
    }
  }
  if (tipo === "goal_milestone") {
    return {
      container: "border-inflow/30 bg-inflow/6",
      iconeWrap: "bg-inflow/15 text-inflow",
      Icone: Target,
    }
  }
  return {
    container: "border-gold-line/35 bg-gold/6",
    iconeWrap: "bg-gold/15 text-gold-line",
    Icone: Sparkles,
  }
}

function formatarPercentualEValor(pct?: string | null, valor?: string | null): string {
  const partes: string[] = []
  if (pct !== null && pct !== undefined && pct !== "") {
    partes.push(`${percentualParaCampo(pct)}%`)
  }
  if (valor !== null && valor !== undefined && valor !== "") {
    partes.push(`(${formatarMoeda(valor)})`)
  }
  return partes.join(" ")
}

function LinhaDePreview({ item }: { item: ItemPreviewInsight }) {
  const mudouPercentual =
    item.before_pct !== undefined ||
    item.after_pct !== undefined ||
    item.before_amount !== undefined ||
    item.after_amount !== undefined
  const mudouDestino = Boolean(item.before_destination || item.after_destination)

  const antes = formatarPercentualEValor(item.before_pct, item.before_amount)
  const depois = formatarPercentualEValor(item.after_pct, item.after_amount)

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-[14px]">
      <span className="flex items-center gap-2 font-medium text-fg">
        <span>{item.name}</span>
        {item.part_id === null && (
          <span className="text-[12px] font-medium text-inflow">Novo pote</span>
        )}
      </span>

      <span className="flex flex-col items-end gap-0.5 text-right">
        {mudouPercentual && (
          <span className="inline-flex items-center gap-1.5 font-mono text-[13px] tabular-nums">
            <span className="text-fg-secondary">{antes || "0%"}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
            <span className="font-semibold text-fg">{depois || "0%"}</span>
          </span>
        )}
        {mudouDestino && (
          <span className="inline-flex items-center gap-1.5 text-[13px]">
            <span className="text-fg-secondary">{item.before_destination ?? "Sem destino"}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
            <span className="font-medium text-fg">{item.after_destination ?? "Sem destino"}</span>
          </span>
        )}
      </span>
    </li>
  )
}

export function SugestaoDoZimi({
  insight,
  mes,
  editavel,
  onAplicado,
  onDispensado,
}: SugestaoDoZimiProps) {
  const reduzido = useMovimentoReduzido()
  const idPrevia = useId()
  const idEscopo = useId()
  const [aberta, setAberta] = useState(false)
  const [escopo, setEscopo] = useState<EscopoDoInsight>(
    editavel ? "plan_and_current_month" : "plan_only",
  )
  const [ocupado, setOcupado] = useState<"aplicar" | "dispensar" | null>(null)

  const { container, iconeWrap, Icone } = estiloPorTipo(insight.type)
  const temPrevia = insight.preview.length > 0

  const aplicar = async () => {
    setOcupado("aplicar")
    try {
      const resposta = await salarioService.aplicarInsight({
        insight_id: insight.id,
        ...(insight.supports_scope ? { scope: editavel ? escopo : "plan_only" } : {}),
        year: mes.year,
        month: mes.month,
      })
      toast.success("Ajuste aplicado ao seu plano.")
      setAberta(false)
      onAplicado(resposta)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível aplicar o ajuste agora. Tente de novo." })
    } finally {
      setOcupado(null)
    }
  }

  const dispensar = async () => {
    setOcupado("dispensar")
    try {
      const resposta = await salarioService.dispensarInsight(insight.id)
      toast.success("Certo, não vou sugerir isso por um tempo.")
      onDispensado(resposta)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível dispensar a sugestão agora." })
    } finally {
      setOcupado(null)
    }
  }

  return (
    <section
      aria-label={`Sugestão do Zimi: ${insight.title}`}
      className={cn("rounded-2xl border p-4 sm:px-5 sm:py-4", container)}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className={cn("mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl", iconeWrap)}
          >
            <Icone className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="text-[15px] font-semibold leading-snug text-fg">{insight.title}</p>
            <p className="text-[13px] leading-relaxed text-fg-secondary">{insight.description}</p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pl-3">
          {temPrevia ? (
            <Button
              type="button"
              variant={aberta ? "outline" : "default"}
              className="h-10 gap-1.5 px-4"
              aria-expanded={aberta}
              aria-controls={idPrevia}
              disabled={ocupado !== null}
              onClick={() => setAberta((v) => !v)}
            >
              <span>{aberta ? "Ocultar prévia" : insight.cta_label || "Ver ajuste"}</span>
              <ChevronDown
                aria-hidden="true"
                className={cn("h-4 w-4 transition-transform duration-fast", aberta && "rotate-180")}
              />
            </Button>
          ) : (
            <Button
              type="button"
              className="h-10 px-4"
              disabled={ocupado !== null}
              onClick={() => void aplicar()}
            >
              {ocupado === "aplicar" ? "Aplicando..." : insight.cta_label || "Aplicar ajuste"}
            </Button>
          )}

          <Button
            type="button"
            variant="ghost"
            className="h-10 px-3 text-fg-secondary"
            disabled={ocupado !== null}
            onClick={() => void dispensar()}
          >
            {ocupado === "dispensar" ? "Aguarde..." : "Agora não"}
          </Button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {aberta && temPrevia && (
          <motion.div
            id={idPrevia}
            key="preview"
            initial={reduzido ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduzido ? undefined : { opacity: 0, y: -6, transition: { duration: 0.12 } }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="mt-4 space-y-4 border-t border-border-subtle pt-3.5"
          >
            <ul
              aria-label="Prévia do ajuste nos potes"
              className="divide-y divide-border-subtle"
            >
              {insight.preview.map((item, idx) => (
                <LinhaDePreview key={item.part_id ?? `${item.name}-${idx}`} item={item} />
              ))}
            </ul>

            {insight.supports_scope && editavel ? (
              <div className="space-y-1.5">
                <p id={idEscopo} className="text-[13px] font-medium text-fg-secondary">
                  Onde aplicar este ajuste
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby={idEscopo}
                  className="flex flex-wrap gap-2"
                >
                  {(
                    [
                      { valor: "plan_and_current_month", rotulo: "Atualizar plano e este mês" },
                      { valor: "plan_only", rotulo: "Só a partir do próximo mês" },
                    ] as const
                  ).map((opcao) => {
                    const ativo = escopo === opcao.valor
                    return (
                      <button
                        key={opcao.valor}
                        type="button"
                        role="radio"
                        aria-checked={ativo}
                        disabled={ocupado !== null}
                        onClick={() => setEscopo(opcao.valor)}
                        className={cn(
                          "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          ativo
                            ? "border-gold-line/60 bg-card text-fg"
                            : "border-border-subtle bg-surface text-fg-secondary hover:bg-elevated hover:text-fg",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                            ativo
                              ? "border-gold-line bg-gold text-gold-ink"
                              : "border-border-strong bg-card",
                          )}
                        >
                          {ativo && <Check className="h-2.5 w-2.5 stroke-[2.5]" />}
                        </span>
                        <span>{opcao.rotulo}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-fg-secondary">
                Atualiza o seu plano de divisão a partir de agora, sem mexer em divisões já feitas nem em meses passados.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                className="h-10 px-3"
                disabled={ocupado !== null}
                onClick={() => setAberta(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="h-10 gap-1.5 px-4"
                disabled={ocupado !== null}
                onClick={() => void aplicar()}
              >
                {ocupado === "aplicar" ? "Aplicando..." : "Aplicar ajuste em 1 clique"}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
