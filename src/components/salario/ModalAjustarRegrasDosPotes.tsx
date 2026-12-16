"use client"

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import { Info, Percent, Save } from "lucide-react"
import { toast } from "sonner"

import { BarraDaDivisao, PontoDaCor, corDaParte } from "@/components/salario/BarraDaDivisao"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ModalDeFormulario } from "@/components/ui/modal-de-formulario"
import { MoneyInput } from "@/components/ui/money-input"
import { deCentavos, formatarMoeda, lerValorDigitado, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { montarBarra, percentualParaCampo, textoDoPercentual } from "@/lib/salario"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { ParteDoPlano, ParteEnviada, PlanoDoSalario, RegraDaParte } from "@/types/salario"

interface LinhaEditada {
  id: string
  name: string
  rule_type: RegraDaParte
  valor: string
}

interface ModalAjustarRegrasDosPotesProps {
  aberto: boolean
  onFechar: () => void
  partesDoPlano: ParteDoPlano[]
  salarioDoMes: string | null
  temDivisoesAtivas?: boolean
  focoPoteId?: string | null
  onSalvo: (planoSalvo: PlanoDoSalario) => void
}

function inicializarLinhas(partes: ParteDoPlano[]): LinhaEditada[] {
  return partes.map((p) => ({
    id: p.id,
    name: p.name,
    rule_type: p.rule_type,
    valor: p.rule_type === "PERCENT" ? percentualParaCampo(p.value) : p.value,
  }))
}

function valorParaApi(linha: LinhaEditada): string | null {
  if (linha.rule_type === "PERCENT") return lerValorDigitado(linha.valor)
  return linha.valor ? linha.valor : null
}

function erroDaLinha(linha: LinhaEditada): string | null {
  const valor = valorParaApi(linha)
  if (valor === null) return "Informe um valor."
  const centavos = paraCentavos(valor)
  if (Number.isNaN(centavos)) return "Valor inválido."
  if (linha.rule_type === "PERCENT" && !(centavos > 0)) return "O percentual precisa ser maior que zero."
  if (linha.rule_type === "PERCENT" && centavos > 10000) return "O percentual não pode passar de 100%."
  if (linha.rule_type === "FIXED" && !(centavos >= 1)) return "O valor precisa ser de pelo menos R$ 0,01."
  return null
}

export function ModalAjustarRegrasDosPotes({
  aberto,
  onFechar,
  partesDoPlano,
  salarioDoMes,
  temDivisoesAtivas = false,
  focoPoteId = null,
  onSalvo,
}: ModalAjustarRegrasDosPotesProps) {
  const [linhas, setLinhas] = useState<LinhaEditada[]>(() => inicializarLinhas(partesDoPlano))
  const [salvando, setSalvando] = useState(false)
  const [mostrarErros, setMostrarErros] = useState(false)
  const refsPorPote = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    if (!aberto) return
    setLinhas(inicializarLinhas(partesDoPlano))
    setMostrarErros(false)
    if (!focoPoteId) return
    const timer = setTimeout(() => {
      const input = refsPorPote.current[focoPoteId]
      if (input) {
        input.focus()
        input.select?.()
      }
    }, 60)
    return () => clearTimeout(timer)
  }, [aberto, partesDoPlano, focoPoteId])

  const baseEmCentavos = useMemo(() => {
    const c = paraCentavos(salarioDoMes ?? "")
    return c > 0 ? c : null
  }, [salarioDoMes])

  const barra = useMemo(
    () =>
      montarBarra(
        linhas.map((l) => ({
          nome: l.name,
          regra: l.rule_type,
          valor: valorParaApi(l),
        })),
        baseEmCentavos,
      ),
    [linhas, baseEmCentavos],
  )

  const somaExcedida = barra.somaDosPercentuais > 10000
  const percentualRestante = Math.max(0, 10000 - barra.somaDosPercentuais)

  const atualizarLinha = (id: string, mudanca: Partial<LinhaEditada>) => {
    setLinhas((atual) => atual.map((item) => (item.id === id ? { ...item, ...mudanca } : item)))
  }

  const trocarTipo = (linha: LinhaEditada, novoTipo: RegraDaParte) => {
    if (linha.rule_type === novoTipo) return
    let novoValor = ""
    if (novoTipo === "FIXED" && baseEmCentavos && baseEmCentavos > 0) {
      const dec = valorParaApi(linha)
      const pct = dec ? paraCentavos(dec) : 0
      if (pct > 0) {
        novoValor = deCentavos(Math.round((baseEmCentavos * pct) / 10000))
      }
    } else if (novoTipo === "PERCENT" && baseEmCentavos && baseEmCentavos > 0) {
      const val = paraCentavos(linha.valor)
      if (val > 0) {
        novoValor = percentualParaCampo(deCentavos(Math.round((val * 10000) / baseEmCentavos)))
      }
    }
    atualizarLinha(linha.id, { rule_type: novoTipo, valor: novoValor })
  }

  const completarPercentual = (linha: LinhaEditada) => {
    if (linha.rule_type !== "PERCENT" || percentualRestante <= 0) return
    const atualDec = valorParaApi(linha)
    const atualCentesimos = atualDec && !Number.isNaN(paraCentavos(atualDec)) ? Math.max(0, paraCentavos(atualDec)) : 0
    const novoCentesimos = atualCentesimos + percentualRestante
    atualizarLinha(linha.id, { valor: percentualParaCampo(deCentavos(novoCentesimos)) })
  }

  const salvar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    setMostrarErros(true)

    const temErroLinha = linhas.some((l) => erroDaLinha(l) !== null)
    if (temErroLinha || somaExcedida) return

    const partesEnviadas: ParteEnviada[] = partesDoPlano.map((original, idx) => {
      const ed = linhas[idx]
      const valorDec = ed ? valorParaApi(ed) : null
      const extras =
        original.destination_type === "ACCOUNT"
          ? original.extra_accounts ?? (original.accounts ?? []).filter((c) => !c.primary).map((c) => c.id)
          : []
      return {
        id: original.id,
        name: original.name,
        rule_type: ed?.rule_type ?? original.rule_type,
        value: valorDec ?? original.value,
        destination_type: original.destination_type,
        account: original.account ?? null,
        goal: original.goal ?? null,
        extra_accounts: extras,
        reference: original.reference || "",
      }
    })

    setSalvando(true)
    try {
      const salvo = await salarioService.salvarPlano({ parts: partesEnviadas })
      toast.success("Divisão dos potes atualizada.")
      onSalvo(salvo)
      onFechar()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível atualizar a divisão dos potes." })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <ModalDeFormulario
      aberto={aberto}
      onFechar={onFechar}
      titulo="Ajustar divisão dos potes"
      descricao="Edite quanto (% ou R$) vai para cada pote sem sair desta etapa."
      icone={Percent}
      tamanho="lg"
      onSubmit={salvar}
      semValidacaoNativa
      acoes={
        <>
          <Button type="button" variant="ghost" onClick={onFechar} disabled={salvando}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando || somaExcedida}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {salvando ? "Salvando..." : "Salvar divisão"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2 rounded-xl border border-border-subtle bg-surface/60 p-3.5">
          <BarraDaDivisao barra={barra} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <span className="text-fg-secondary">
              Soma das porcentagens:{" "}
              <span className={cn("font-mono font-semibold tabular-nums", somaExcedida ? "text-outflow" : "text-foreground")}>
                {textoDoPercentual(barra.somaDosPercentuais)}
              </span>
            </span>
            {somaExcedida ? (
              <span className="font-medium text-outflow">
                Passou de 100% em {textoDoPercentual(barra.somaDosPercentuais - 10000)}. Reduza algum pote.
              </span>
            ) : percentualRestante > 0 ? (
              <span className="text-fg-secondary tabular-nums">
                Sobra sem regra:{" "}
                <span className="font-mono font-medium text-foreground">{textoDoPercentual(percentualRestante)}</span>
              </span>
            ) : (
              <span className="font-medium text-inflow">100% distribuído</span>
            )}
          </div>
        </div>

        {temDivisoesAtivas && (
          <Alert>
            <Info className="h-4 w-4" aria-hidden="true" />
            <AlertDescription className="text-[13px]">
              Entradas já divididas neste mês continuam como foram gravadas. O novo valor vale para o planejamento do mês e próximas divisões.
            </AlertDescription>
          </Alert>
        )}

        <ul aria-label="Regras dos potes" className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-card">
          {linhas.map((linha, idx) => {
            const fatia = barra.fatias[idx]
            const erro = mostrarErros ? erroDaLinha(linha) : null
            const emFoco = focoPoteId === linha.id
            const valorEstimado =
              fatia?.centavos !== null && fatia?.centavos !== undefined ? formatarMoeda(deCentavos(fatia.centavos)) : null

            return (
              <li
                key={linha.id}
                className={cn(
                  "flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
                  emFoco && "bg-gold/8",
                )}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <PontoDaCor className={corDaParte(idx)} />
                    <span className="truncate text-[14.5px] font-semibold text-foreground">{linha.name}</span>
                  </div>
                  {valorEstimado && (
                    <p className="pl-[18px] text-[12.5px] text-fg-secondary tabular-nums">
                      Cabe no mês: <span className="font-mono font-medium text-foreground">{valorEstimado}</span>
                    </p>
                  )}
                  {erro && <p className="pl-[18px] text-[12px] font-medium text-outflow">{erro}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <div
                    role="group"
                    aria-label={`Tipo de regra de ${linha.name}`}
                    className="inline-flex rounded-lg border border-border bg-surface p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={linha.rule_type === "PERCENT"}
                      onClick={() => trocarTipo(linha, "PERCENT")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        linha.rule_type === "PERCENT"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-fg-secondary hover:text-foreground",
                      )}
                    >
                      %
                    </button>
                    <button
                      type="button"
                      aria-pressed={linha.rule_type === "FIXED"}
                      onClick={() => trocarTipo(linha, "FIXED")}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        linha.rule_type === "FIXED"
                          ? "bg-card text-foreground shadow-xs"
                          : "text-fg-secondary hover:text-foreground",
                      )}
                    >
                      R$
                    </button>
                  </div>

                  {linha.rule_type === "PERCENT" ? (
                    <div className="flex items-center gap-1.5">
                      <div className="relative w-28">
                        <Input
                          ref={(el) => {
                            refsPorPote.current[linha.id] = el
                          }}
                          inputMode="decimal"
                          aria-label={`Percentual de ${linha.name}`}
                          aria-invalid={erro ? true : undefined}
                          value={linha.valor}
                          onChange={(e) => atualizarLinha(linha.id, { valor: e.target.value })}
                          className="h-9 pr-7 text-right font-mono tabular-nums"
                          placeholder="0"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-fg-muted"
                        >
                          %
                        </span>
                      </div>
                      {percentualRestante > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => completarPercentual(linha)}
                          className="h-9 px-2 text-[12px] text-fg-secondary hover:text-foreground"
                        >
                          Completar
                        </Button>
                      )}
                    </div>
                  ) : (
                    <MoneyInput
                      ref={(el) => {
                        refsPorPote.current[linha.id] = el
                      }}
                      variante="compacto"
                      aria-label={`Valor fixo de ${linha.name}`}
                      aria-invalid={erro ? true : undefined}
                      value={linha.valor}
                      onValueChange={(valor) => atualizarLinha(linha.id, { valor: valor ?? "" })}
                      className="h-9 w-36 tabular-nums"
                    />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </ModalDeFormulario>
  )
}
