"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import { format } from "date-fns"
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Filter,
  Goal,
  Landmark,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react"
import { toast } from "sonner"

import { Zimi } from "@/components/brand/zimi"
import { BarraDaDivisao, PontoDaCor, corDaParte } from "@/components/salario/BarraDaDivisao"
import type { ParteInicial } from "@/components/salario/EditorDoPlano"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { Skeleton } from "@/components/ui/skeleton"
import { lerData } from "@/lib/datas"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { montarBarra, percentualParaCampo } from "@/lib/salario"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { Account } from "@/types/accounts"
import type {
  MesDoPlano,
  PoteSobMedida,
  PreviaSobMedida,
  RespostaAplicarSobMedida,
  ResumoOutliers,
  RitmoDoPlano,
} from "@/types/salario"

export type EstadoSobMedida = "elegivel" | "aguardando_historico" | "indisponivel"

const RITMOS: { valor: RitmoDoPlano; rotulo: string }[] = [
  { valor: "confortavel", rotulo: "Confortável" },
  { valor: "equilibrado", rotulo: "Equilibrado" },
  { valor: "acelerado", rotulo: "Acelerado" },
]

function previaValida(valor: unknown): valor is PreviaSobMedida {
  if (!valor || typeof valor !== "object") return false
  const candidata = valor as Partial<PreviaSobMedida>
  return (
    typeof candidata.source === "string" &&
    Array.isArray(candidata.parts) &&
    Boolean(candidata.diagnosis)
  )
}

function paraParteInicial(pote: PoteSobMedida): ParteInicial {
  return {
    name: pote.name,
    rule_type: pote.rule_type,
    value: pote.value,
    destination_type: pote.destination_type,
    account: pote.account,
    goal: pote.goal,
    destination_name: pote.destination_name,
    extra_accounts: pote.extra_accounts,
    reference: pote.reference,
  }
}

function formatarDelta(delta: number | null): string | null {
  if (delta === null || Math.abs(delta) < 0.5) return null
  const arredondado = Math.round(delta)
  if (arredondado === 0) return null
  return arredondado > 0 ? `+${arredondado}% vs. média` : `${arredondado}% vs. média`
}

function formatarPercentualResumo(valor?: number): string | null {
  if (typeof valor !== "number" || Number.isNaN(valor)) return null
  return `Guarda ${Math.round(valor)}%`
}

function rotuloPrecisao(confidence: PreviaSobMedida["confidence"], meses: number): string {
  if (confidence === "very_high" || meses >= 5) {
    return `Alta precisão · ${meses} meses analisados`
  }
  if (confidence === "high" || meses >= 3) {
    return `Boa precisão · ${meses} meses analisados`
  }
  return `Precisão inicial · ${meses} meses (melhora a cada mês)`
}

function resumoOutliersTexto(outliers?: ResumoOutliers): string | null {
  if (!outliers) return null
  const nDesp = outliers.excluded_expenses_count ?? 0
  const nRec = outliers.excluded_incomes_count ?? 0
  if (nDesp === 0 && nRec === 0) return null

  const trechos: string[] = []
  if (nDesp > 0) {
    const label = nDesp === 1 ? "1 gasto fora da curva" : `${nDesp} gastos fora da curva`
    trechos.push(`${label} (${formatarMoeda(outliers.excluded_expenses_total)})`)
  }
  if (nRec > 0) {
    const label = nRec === 1 ? "1 ganho extra" : `${nRec} ganhos extras`
    trechos.push(`${label} (${formatarMoeda(outliers.excluded_incomes_total)})`)
  }
  return `Desconsideramos ${trechos.join(" e ")} para não distorcer o plano`
}

function formatarDataCurta(data: string): string {
  try {
    return format(lerData(data), "dd/MM/yyyy")
  } catch {
    return data
  }
}

interface PlanoSobMedidaProps {
  contas: Account[]
  salarioExterno?: string
  mes?: MesDoPlano | null
  temPlanoSalvo?: boolean
  temDivisoesAtivas?: boolean
  onAplicado: (resposta: RespostaAplicarSobMedida) => void
  onAjustarNoEditor: (partes: ParteInicial[]) => void
  onEstadoChange?: (estado: EstadoSobMedida) => void
  onCancelar?: () => void
  onAbrirCategorias?: () => void
}

export function PlanoSobMedida({
  contas,
  salarioExterno,
  mes = null,
  temPlanoSalvo = false,
  temDivisoesAtivas = false,
  onAplicado,
  onAjustarNoEditor,
  onEstadoChange,
  onCancelar,
  onAbrirCategorias,
}: PlanoSobMedidaProps) {
  const usaSalarioExterno = salarioExterno !== undefined
  const [salarioInterno, setSalarioInterno] = useState("")
  const [salarioInternoTocado, setSalarioInternoTocado] = useState(false)
  const [ritmo, setRitmo] = useState<RitmoDoPlano>("equilibrado")
  const [previa, setPrevia] = useState<PreviaSobMedida | null>(null)
  const [carregandoInicial, setCarregandoInicial] = useState(true)
  const [atualizando, setAtualizando] = useState(false)
  const [indisponivel, setIndisponivel] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [confirmarTroca, setConfirmarTroca] = useState(false)
  const [outliersAbertos, setOutliersAbertos] = useState(false)
  const [categoriasAbertas, setCategoriasAbertas] = useState<Record<string, boolean>>({})

  const idSalario = useId()
  const idRitmo = useId()
  const idOutliers = useId()
  const pedidoRef = useRef(0)
  const montadoRef = useRef(false)
  const ultimoSalarioEnviadoRef = useRef<string | undefined>(undefined)
  const callbackEstadoRef = useRef(onEstadoChange)
  callbackEstadoRef.current = onEstadoChange

  const salarioAtivo = usaSalarioExterno ? salarioExterno : salarioInterno
  const salarioValido = salarioAtivo && paraCentavos(salarioAtivo) > 0 ? salarioAtivo : undefined

  const buscarPrevia = async (
    parametros: {
      pace: RitmoDoPlano
      monthly_income?: string
    },
    inicial = false,
  ) => {
    const seq = ++pedidoRef.current
    ultimoSalarioEnviadoRef.current = parametros.monthly_income
    if (inicial) setCarregandoInicial(true)
    else setAtualizando(true)

    try {
      const resposta = await salarioService.preverPlanoSobMedida({
        pace: parametros.pace,
        ...(parametros.monthly_income ? { monthly_income: parametros.monthly_income } : {}),
      })
      if (seq !== pedidoRef.current) return

      if (!previaValida(resposta)) {
        setIndisponivel(true)
        setPrevia(null)
        callbackEstadoRef.current?.("indisponivel")
        return
      }

      const elegivel = resposta.eligible ?? (resposta.source === "history" && resposta.parts.length > 0)
      setIndisponivel(false)
      setPrevia(resposta)
      callbackEstadoRef.current?.(elegivel ? "elegivel" : "aguardando_historico")

      if (elegivel && !usaSalarioExterno && !salarioInternoTocado && resposta.diagnosis.monthly_income) {
        ultimoSalarioEnviadoRef.current = resposta.diagnosis.monthly_income
        setSalarioInterno(resposta.diagnosis.monthly_income)
      }
    } catch {
      if (seq !== pedidoRef.current) return
      if (inicial) {
        setIndisponivel(true)
        setPrevia(null)
        callbackEstadoRef.current?.("indisponivel")
      } else {
        toast.error("Não foi possível atualizar a simulação agora. Tente de novo.")
      }
    } finally {
      if (seq === pedidoRef.current) {
        setCarregandoInicial(false)
        setAtualizando(false)
      }
    }
  }

  // Carga inicial
  useEffect(() => {
    montadoRef.current = true
    void buscarPrevia({ pace: "equilibrado", monthly_income: salarioValido }, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Recalcula ao alterar salário (debounce 350ms), apenas quando já elegível
  useEffect(() => {
    if (!montadoRef.current || carregandoInicial || indisponivel || !previa) return
    const elegivel = previa.eligible ?? (previa.source === "history" && previa.parts.length > 0)
    if (!elegivel) return
    if (salarioValido === ultimoSalarioEnviadoRef.current) return
    if (!usaSalarioExterno && !salarioInternoTocado) return

    const timer = setTimeout(() => {
      void buscarPrevia({
        pace: ritmo,
        monthly_income: salarioValido,
      })
    }, 350)

    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salarioValido])

  const mapaDeContas = useMemo(() => new Map(contas.map((c) => [c.id, c.name])), [contas])

  const trocarRitmo = (novoRitmo: RitmoDoPlano) => {
    if (novoRitmo === ritmo) return
    setRitmo(novoRitmo)
    void buscarPrevia({
      pace: novoRitmo,
      monthly_income: salarioValido,
    })
  }

  const executarAplicacao = async () => {
    if (!previa || previa.parts.length === 0) return
    setAplicando(true)
    try {
      const resposta = await salarioService.aplicarPlanoSobMedida({
        pace: ritmo,
        ...(salarioValido ? { monthly_income: salarioValido } : {}),
        ...(mes ? { year: mes.year, month: mes.month } : {}),
      })
      const temPoteSemDestino = resposta.plan.parts.some((p) => p.destination_type === null)
      toast.success(
        temPoteSemDestino
          ? "Plano sob medida salvo. Vincule as contas que faltam quando quiser."
          : "Plano sob medida aplicado com sucesso.",
      )
      onAplicado(resposta)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível salvar o plano sob medida. Tente de novo." })
    } finally {
      setAplicando(false)
      setConfirmarTroca(false)
    }
  }

  const pedirAplicacao = () => {
    if (temDivisoesAtivas) {
      setConfirmarTroca(true)
      return
    }
    void executarAplicacao()
  }

  if (indisponivel) return null

  if (carregandoInicial) {
    return (
      <section
        aria-label="Plano sob medida para você"
        aria-busy="true"
        className="space-y-4 rounded-2xl border border-border-subtle bg-card p-5 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="h-12 w-12 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-52" />
            <Skeleton className="h-4 w-72" />
          </div>
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
      </section>
    )
  }

  if (!previa) return null

  const elegivel = previa.eligible ?? (previa.source === "history" && previa.parts.length > 0)

  // Estado A (< 2 meses): card compacto de progresso sem inventar potes
  if (!elegivel) {
    const meses = previa.diagnosis.months_analyzed ?? 0
    const minMeses = previa.min_months_required ?? 2
    const pct = Math.min(100, Math.round((meses / minMeses) * 100))

    return (
      <section
        aria-label="Plano sob medida · Aprendendo sua rotina"
        className="space-y-3.5 rounded-2xl border border-border-subtle bg-card p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="shrink-0">
              <Zimi estado="analisando" tamanho={44} />
            </div>
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold leading-snug text-fg">
                Plano sob medida · Aprendendo sua rotina
              </h2>
              <p className="text-[13px] leading-relaxed text-fg-secondary">
                {previa.diagnosis.bullets[0] ??
                  "O plano sob medida precisa de pelo menos 2 meses reais de histórico para conhecer seus padrões."}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center rounded-full border border-border-subtle bg-surface px-3 py-1 font-mono text-[12px] font-medium text-fg-secondary tabular-nums">
            {meses} de {minMeses} meses
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Progresso de histórico para liberar o plano sob medida"
          aria-valuenow={meses}
          aria-valuemin={0}
          aria-valuemax={minMeses}
          className="h-1.5 overflow-hidden rounded-full bg-surface"
        >
          <div className="h-full rounded-full bg-gold transition-all duration-base" style={{ width: `${pct}%` }} />
        </div>

        <p className="text-[13px] leading-relaxed text-fg-secondary">
          Não inventamos números quando você ainda está começando. Escolha um modelo clássico ou monte o seu acima; assim que completar 2 meses de movimentações (e com ainda mais precisão até 6 meses), o plano sob medida é liberado aqui.
        </p>
      </section>
    )
  }

  // Estado B (>= 2 meses): plano real + transparência de pontos fora da curva
  const barra = montarBarra(
    previa.parts.map((p) => ({ nome: p.name, regra: p.rule_type, valor: p.value })),
    null,
  )
  const outliers = previa.diagnosis.outliers
  const textoOutliers = resumoOutliersTexto(outliers)

  return (
    <section
      aria-label="Plano sob medida para você"
      className="space-y-5 rounded-2xl border border-gold-line/40 bg-card p-5 sm:p-6"
    >
      {/* Cabeçalho com Zimi, precisão crescente e campo opcional de salário */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3.5">
          <div className="shrink-0">
            <Zimi
              estado={atualizando ? "analisando" : "no-rumo"}
              tamanho={48}
              interativo
              ignorarPreferencia
            />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[17px] font-semibold leading-snug text-fg">
                Plano sob medida para você
              </h2>
              <span className="inline-flex items-center gap-1 text-[12px] font-medium text-gold-line">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {rotuloPrecisao(previa.confidence, previa.diagnosis.months_analyzed)}
              </span>
            </div>
            <p className="text-[14px] leading-relaxed text-fg-secondary">
              {previa.profile_label}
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

        <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
          {!usaSalarioExterno && (
            <div className="w-full space-y-1 sm:w-48">
              <label htmlFor={idSalario} className="text-[12px] font-medium text-fg-secondary">
                Quanto você ganha (opcional)
              </label>
              <MoneyInput
                id={idSalario}
                variante="compacto"
                value={salarioInterno}
                onValueChange={(valor) => {
                  setSalarioInternoTocado(true)
                  setSalarioInterno(valor ?? "")
                }}
                className="h-10 tabular-nums"
              />
            </div>
          )}
          {onCancelar && (
            <Button variant="ghost" className="h-10 shrink-0 px-3" onClick={onCancelar}>
              Voltar ao meu plano
            </Button>
          )}
        </div>
      </div>

      {/* Diagnóstico real em 3 bullets */}
      {previa.diagnosis.bullets.length > 0 && (
        <ul
          aria-label="Diagnóstico do seu histórico"
          className="space-y-2 border-t border-border-subtle pt-4"
        >
          {previa.diagnosis.bullets.slice(0, 3).map((bullet, i) => (
            <li key={i} className="flex items-start gap-2.5 text-[14px] leading-relaxed text-fg-secondary">
              <span
                aria-hidden="true"
                className="mt-1.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-gold/15 text-gold-line"
              >
                <Check className="h-2.5 w-2.5 stroke-[2.5]" />
              </span>
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Transparência dos pontos fora da curva ignorados */}
      {textoOutliers && outliers && (
        <div className="border-t border-border-subtle pt-3.5">
          <button
            type="button"
            aria-expanded={outliersAbertos}
            aria-controls={idOutliers}
            onClick={() => setOutliersAbertos((atual) => !atual)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[13px] text-fg-secondary transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="inline-flex items-center gap-2">
              <Filter className="h-3.5 w-3.5 shrink-0 text-info" aria-hidden="true" />
              <span>{textoOutliers}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 font-medium text-fg">
              <span>{outliersAbertos ? "Ocultar detalhes" : "Ver detalhes"}</span>
              <ChevronDown
                aria-hidden="true"
                className={cn("h-3.5 w-3.5 transition-transform duration-fast", outliersAbertos && "rotate-180")}
              />
            </span>
          </button>

          {outliersAbertos && (
            <div
              id={idOutliers}
              className="mt-3 space-y-3 rounded-xl border border-border-subtle bg-surface p-3.5 text-[13px]"
            >
              {outliers.excluded_expenses_count > 0 && (
                <div className="space-y-1.5">
                  <p className="font-semibold text-fg">Gastos fora da curva desconsiderados</p>
                  <ul aria-label="Gastos fora da curva desconsiderados" className="divide-y divide-border-subtle">
                    {outliers.excluded_expenses_sample.map((item, idx) => (
                      <li key={`${item.date}-${idx}`} className="flex items-center justify-between gap-3 py-1.5">
                        <span className="min-w-0 truncate text-fg-secondary">
                          <span className="font-medium text-fg">{item.description}</span>
                          <span> · {item.category} · {formatarDataCurta(item.date)}</span>
                        </span>
                        <span className="shrink-0 font-mono text-fg tabular-nums">
                          {formatarMoeda(item.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {outliers.expense_cutoff && (
                    <p className="text-[12px] text-fg-muted">
                      Linha de corte: compras isoladas a partir de {formatarMoeda(outliers.expense_cutoff)} sem recorrência ou parcelamento ficam de fora.
                    </p>
                  )}
                </div>
              )}

              {outliers.excluded_incomes_count > 0 && (
                <div className="space-y-1.5">
                  <p className="font-semibold text-fg">Ganhos extras separados da base mensal</p>
                  <ul aria-label="Ganhos extras separados" className="divide-y divide-border-subtle">
                    {outliers.excluded_incomes_sample.map((item, idx) => (
                      <li key={`${item.date}-${idx}`} className="flex items-center justify-between gap-3 py-1.5">
                        <span className="min-w-0 truncate text-fg-secondary">
                          <span className="font-medium text-fg">{item.description}</span>
                          <span> · {item.category} · {formatarDataCurta(item.date)}</span>
                        </span>
                        <span className="shrink-0 font-mono text-inflow tabular-nums">
                          +{formatarMoeda(item.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {outliers.income_cutoff && (
                    <p className="text-[12px] text-fg-muted">
                      Linha de corte de ganhos: entradas pontuais acima de {formatarMoeda(outliers.income_cutoff)}/mês têm o excedente separado da sua renda recorrente.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Prévia do plano gerado */}
      {previa.parts.length > 0 && (
        <div
          aria-busy={atualizando || undefined}
          aria-live="polite"
          className={cn(
            "space-y-5 border-t border-border-subtle pt-4 transition-opacity duration-fast",
            atualizando && "opacity-70",
          )}
        >
          {/* Seletor de ritmo em 1 clique */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p id={idRitmo} className="text-[14px] font-semibold text-fg">
                Ritmo do plano
              </p>
              <span className="text-[13px] text-fg-secondary">
                Altere o ritmo para recalcular os potes na hora
              </span>
            </div>

            <div
              role="radiogroup"
              aria-labelledby={idRitmo}
              className="grid grid-cols-3 gap-1 rounded-xl border border-border-subtle bg-surface p-1"
            >
              {RITMOS.map((item) => {
                const ativo = ritmo === item.valor
                const resumo = formatarPercentualResumo(previa.paces_summary?.[item.valor]?.savings_pct)
                return (
                  <button
                    key={item.valor}
                    type="button"
                    role="radio"
                    aria-checked={ativo}
                    disabled={aplicando}
                    onClick={() => trocarRitmo(item.valor)}
                    className={cn(
                      "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg px-2 py-1.5 text-center transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      ativo
                        ? "bg-card text-fg shadow-xs ring-1 ring-gold-line/45"
                        : "text-fg-secondary hover:bg-elevated hover:text-fg",
                    )}
                  >
                    <span className="text-[13px] font-semibold sm:text-[14px]">{item.rotulo}</span>
                    {resumo && (
                      <span className="text-[12px] text-fg-secondary tabular-nums">{resumo}</span>
                    )}
                  </button>
                )
              })}
            </div>

            {previa.pace_warning && (
              <p
                role="note"
                className="flex items-start gap-2 rounded-lg bg-warn/10 px-3.5 py-2.5 text-[13px] text-warn"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{previa.pace_warning}</span>
              </p>
            )}
          </div>

          {/* Barra proporcional e lista limpa dos potes */}
          <div className="space-y-3">
            <BarraDaDivisao barra={barra} className="h-2.5" />

            <ol
              aria-label="Potes sugeridos no plano sob medida"
              className="divide-y divide-border-subtle border-y border-border-subtle"
            >
              {previa.parts.map((pote, indice) => {
                const delta = formatarDelta(pote.delta_pct)
                const nomesExtras = (pote.extra_accounts ?? [])
                  .map((id) => mapaDeContas.get(id))
                  .filter((nome): nome is string => Boolean(nome))
                const chave = `${pote.role}-${pote.name}`
                const aberta = Boolean(categoriasAbertas[chave])
                const categorias = pote.categories ?? []

                return (
                  <li key={chave} className="space-y-1.5 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <PontoDaCor className={corDaParte(indice)} />
                          <span className="text-[15px] font-semibold text-fg">{pote.name}</span>
                          {pote.destination_name && (
                            <span className="inline-flex items-center gap-1 text-[13px] text-fg-secondary">
                              {pote.destination_type === "GOAL" ? (
                                <Goal className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                              ) : (
                                <Landmark className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                              )}
                              <span>
                                {pote.destination_name}
                                {nomesExtras.length > 0 && ` + ${nomesExtras.join(", ")}`}
                              </span>
                            </span>
                          )}
                        </div>
                        <p className="pl-[18px] text-[13px] leading-relaxed text-fg-secondary">
                          {pote.reason}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="font-mono text-[15px] font-semibold text-fg tabular-nums">
                          {percentualParaCampo(pote.value)}%
                          {pote.estimated_amount && (
                            <span className="ml-2 font-normal text-fg-secondary">
                              {formatarMoeda(pote.estimated_amount)}
                            </span>
                          )}
                        </p>
                        {delta && (
                          <p className="text-[12px] text-fg-muted tabular-nums">{delta}</p>
                        )}
                      </div>
                    </div>

                    {categorias.length > 0 && (
                      <div className="pl-[18px]">
                        <button
                          type="button"
                          aria-expanded={aberta}
                          onClick={() =>
                            setCategoriasAbertas((atuais) => ({ ...atuais, [chave]: !atuais[chave] }))
                          }
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-md text-[13px] text-fg-secondary transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span>
                            {categorias.length} {categorias.length === 1 ? "categoria" : "categorias"}:{" "}
                            {categorias
                              .slice(0, 3)
                              .map((c) => c.name)
                              .join(", ")}
                            {categorias.length > 3 && ` +${categorias.length - 3}`}
                          </span>
                          <ChevronDown
                            aria-hidden="true"
                            className={cn(
                              "h-3.5 w-3.5 transition-transform duration-fast",
                              aberta && "rotate-180",
                            )}
                          />
                        </button>

                        {aberta && (
                          <ul
                            aria-label={`Categorias sugeridas em ${pote.name}`}
                            className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-fg-secondary"
                          >
                            {categorias.map((categoria) => (
                              <li key={categoria.id}>{categoria.name}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          </div>

          {temPlanoSalvo && (
            <p role="note" className="rounded-lg bg-warn/10 px-3.5 py-2.5 text-[13px] text-warn">
              {temDivisoesAtivas
                ? "Este mês já tem divisões ativas: aplicar o plano sob medida substitui os potes atuais e reorganiza as categorias."
                : "Aplicar o plano sob medida substitui os potes atuais e já organiza suas categorias automaticamente."}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="button"
              className="h-10 gap-2 px-5"
              disabled={aplicando || atualizando}
              onClick={pedirAplicacao}
            >
              <span>{aplicando ? "Salvando plano..." : "Usar este plano sob medida"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              className="h-10 gap-1.5 px-3 text-fg-secondary"
              disabled={aplicando}
              onClick={() => onAjustarNoEditor(previa.parts.map(paraParteInicial))}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Ajustar potes antes de salvar
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={confirmarTroca} onOpenChange={setConfirmarTroca}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Substituir o plano atual?</AlertDialogTitle>
            <AlertDialogDescription>
              Este mês já tem divisões ativas. Ao aplicar o plano sob medida, o progresso já transferido fica desvinculado dos novos potes e suas categorias são reorganizadas automaticamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={aplicando}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={aplicando} onClick={() => void executarAplicacao()}>
              {aplicando ? "Aplicando..." : "Aplicar plano sob medida"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
