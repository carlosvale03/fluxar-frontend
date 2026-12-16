"use client"

import { useId, useState, type ReactNode } from "react"
import { format } from "date-fns"
import { CheckCircle2, ChevronDown, Clock, GitBranch, Info, PiggyBank } from "lucide-react"
import { toast } from "sonner"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Button } from "@/components/ui/button"
import { DestinoDaEntrada, SeloSugerido, destinoDe, textoDoDestino } from "@/components/salario/DestinoDaEntrada"
import { MoneyInput } from "@/components/ui/money-input"
import { lerData, nomeDoMes } from "@/lib/datas"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { Account } from "@/types/accounts"
import type { EntradaDoMes, MesDoPlano, PlanoDoMes } from "@/types/salario"

interface TotalDoMesProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  // PMES-14: falso nos meses passados, que só mostram as entradas
  editavel: boolean
  // O plano do mês que a API devolveu depois de salvar o valor esperado ou
  // de trocar o destino de uma entrada
  onPlano: (plano: PlanoDoMes) => void
  // AD-066: os potes do plano, na ordem, para o destino de cada entrada
  potes?: { id: string; name: string }[]
  contasBancarias?: Account[]
  onAbrirEntradas?: () => void
  // O fluxo do salário, exibido sob demanda abaixo das entradas
  children?: ReactNode
}

// Os centavos em `text-muted`, como no valor de destaque do DESIGN.md
function ValorDeDestaque({ valor }: { valor: string }) {
  const texto = formatarMoeda(valor)
  const virgula = texto.lastIndexOf(",")
  return (
    <span className="display-xl tabular-nums">
      {texto.slice(0, virgula)}
      <span className="text-fg-muted">{texto.slice(virgula)}</span>
    </span>
  )
}

const quantidadeDeEntradas = (n: number) => `${n} ${n === 1 ? "entrada" : "entradas"}`

// AD-066: o estado do dinheiro da entrada, com ícone e texto além da cor:
// "Dividida em dd/mm", "A dividir" ou "Já está em {pote}"
export function EstadoDaDivisao({ entrada }: { entrada: EntradaDoMes }) {
  if (entrada.division) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-inflow">
        <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
        Dividida em {format(lerData(entrada.division.date), "dd/MM")}
      </span>
    )
  }
  const pote = destinoDe(entrada)
  if (entrada.state === "ja_no_pote" && pote) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-inflow">
        <PiggyBank aria-hidden className="h-4 w-4 shrink-0" />
        Já está em {pote.name}
      </span>
    )
  }
  if (!entrada.can_divide) return null
  return (
    <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-warn">
      <Clock aria-hidden className="h-4 w-4 shrink-0" />A dividir
    </span>
  )
}

// Fluxo da Partilha, etapa 2 (PMES-07, PMES-08, PMES-11 a PMES-13): o
// salário do mês em destaque, cada entrada numa linha com a data, a conta, o
// valor, o estado do dinheiro e o destino (AD-066), a dica da média e o
// valor esperado
export function TotalDoMes({
  plano,
  mes,
  editavel,
  onPlano,
  potes = [],
  contasBancarias,
  onAbrirEntradas,
  children,
}: TotalDoMesProps) {
  const [informando, setInformando] = useState(false)
  const [trocando, setTrocando] = useState<string | null>(null)
  const [confirmandoSugeridas, setConfirmandoSugeridas] = useState(false)
  const [mapaAberto, setMapaAberto] = useState(false)
  const [valorEsperado, setValorEsperado] = useState(plano.expected_amount ?? "")
  const [salvando, setSalvando] = useState(false)
  const idDoCampo = useId()

  const nomeDoMesPlanejado = nomeDoMes(mes.month)
  const total = plano.total ?? null
  const origem = plano.total_origin ?? null
  const entradas = plano.incomes ?? []
  const media = plano.salary_average && paraCentavos(plano.salary_average) > 0 ? plano.salary_average : null

  const salvarValorEsperado = async () => {
    setSalvando(true)
    try {
      onPlano(await salarioService.salvarValorEsperado(mes, valorEsperado || null))
      setInformando(false)
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível salvar o valor esperado. Tente de novo." })
    } finally {
      setSalvando(false)
    }
  }

  // AD-066: o destino da entrada confirmada muda pela rota dela, e o plano do
  // mês volta relido
  const trocarDestino = async (entrada: EntradaDoMes, pote: string | null) => {
    setTrocando(entrada.id)
    try {
      onPlano(await salarioService.trocarDestino(mes, entrada.id, pote))
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível mudar o destino da entrada. Tente de novo." })
    } finally {
      setTrocando(null)
    }
  }

  const confirmadas = plano.incomes_confirmed ?? origem === "entradas"

  const confirmarSugestaoRapida = async () => {
    setConfirmandoSugeridas(true)
    try {
      const novo = await salarioService.confirmarEntradasSugeridas(mes)
      onPlano(novo)
      toast.success("Entradas confirmadas.")
    } catch (erro) {
      tratarErro(erro, {
        mensagemPadrao: "Não foi possível confirmar as entradas sugeridas. Tente de novo.",
        tentarDeNovo: confirmarSugestaoRapida,
      })
    } finally {
      setConfirmandoSugeridas(false)
    }
  }

  const abrirValorEsperado = () => {
    setValorEsperado(plano.expected_amount ?? "")
    setInformando(true)
  }

  return (
    <div role="region" aria-label={`Salário de ${nomeDoMesPlanejado}`} className="space-y-6">
      <div className="space-y-2">
        <p className="text-[14px] font-medium text-fg-secondary">Salário de {nomeDoMesPlanejado}</p>
        {total !== null ? (
          <ValorDeDestaque valor={total} />
        ) : (
          // PMES-11: sem entrada escolhida nem sugerida
          <p className="text-[16px] font-semibold">Escolha as entradas que pagam {nomeDoMesPlanejado}.</p>
        )}
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-fg-secondary">
          {origem === "entradas" && <span>{quantidadeDeEntradas(entradas.length)} confirmadas</span>}
          {origem === "informado" && <span>Valor esperado que você informou</span>}
          {/* PMES-13: a média é só dica, nunca o total */}
          {media && <span className="tabular-nums">Média dos últimos meses: {formatarMoeda(media)}</span>}
        </p>
      </div>

      {/* PMES-07: confirmação inline em 1 clique quando há sugestão */}
      {origem === "sugestao" && !confirmadas && (
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-info/10 px-4 py-3 text-[14px] text-fg"
        >
          <p className="flex items-center gap-2">
            <Info aria-hidden className="h-4 w-4 shrink-0 text-info" />
            <span>Sugestão: confira as receitas abaixo e confirme para calcular seus potes.</span>
          </p>
          {editavel && (
            <div className="flex flex-wrap items-center gap-2">
              {onAbrirEntradas && (
                <Button type="button" variant="ghost" className="h-9 px-3 text-[13px]" onClick={onAbrirEntradas}>
                  Escolher outras
                </Button>
              )}
              <Button
                type="button"
                className="h-9 px-4 text-[13px]"
                loading={confirmandoSugeridas}
                onClick={confirmarSugestaoRapida}
              >
                Confirmar estas entradas
              </Button>
            </div>
          )}
        </div>
      )}

      {/* PMES-12 */}
      {plano.expected_ignored && (
        <p role="note" className="flex items-center gap-2 text-[14px] text-fg-secondary">
          <Info aria-hidden className="h-4 w-4 shrink-0 text-info" />O valor esperado deixou de contar porque o mês já tem
          entradas.
        </p>
      )}

      {/* PMES-08: cada entrada que forma o total, numa linha */}
      {entradas.length > 0 && (
        <ul aria-label="Entradas do total" className="divide-y divide-border-subtle border-y border-border-subtle">
          {entradas.map((entrada) => (
            <li
              key={entrada.id}
              aria-label={entrada.description}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 py-3 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto_9.5rem]"
            >
              <span className="order-2 font-mono text-[14px] text-fg-muted tabular-nums sm:order-none">
                {format(lerData(entrada.date), "dd/MM")}
              </span>
              <span className="order-1 col-span-2 flex min-w-0 flex-col sm:order-none sm:col-span-1">
                <span className="text-[15px] font-semibold leading-[22px] [overflow-wrap:anywhere]">{entrada.description}</span>
                {entrada.account_name && (() => {
                  const contaCompleta = contasBancarias?.find((c) => c.id === entrada.account || c.name === entrada.account_name)
                  const inst = resolverInstituicao(contaCompleta?.institution, entrada.account_name)
                  return (
                    <span className="mt-0.5 inline-flex items-center gap-1.5 text-[14px] text-fg-secondary">
                      <LogoInstituicao
                        instituicao={inst}
                        corFallback={contaCompleta?.color ?? undefined}
                        tipoConta={contaCompleta?.type}
                        tamanho="xs"
                      />
                      {entrada.account_name}
                    </span>
                  )
                })()}
              </span>
              <span className="order-3 justify-self-end text-right font-mono text-[15px] font-medium text-inflow tabular-nums sm:order-none">
                {formatarMoeda(entrada.amount)}
              </span>
              <span className="order-4 col-span-2 sm:order-none sm:col-span-1 sm:justify-self-end">
                <EstadoDaDivisao entrada={entrada} />
              </span>
              {potes.length > 0 && (
                <span className="order-5 col-span-2 pt-1 sm:order-none sm:col-span-3 sm:col-start-2">
                  {confirmadas && editavel ? (
                    <DestinoDaEntrada
                      descricao={entrada.description}
                      potes={potes}
                      valor={entrada.destination?.id ?? null}
                      disabled={trocando !== null}
                      onTrocar={(pote) => void trocarDestino(entrada, pote)}
                    />
                  ) : (
                    // PMES-07 e AD-066: antes de confirmar, o destino é só a sugestão
                    <span className="flex flex-wrap items-center gap-2 text-[14px] text-fg-secondary">
                      <span>
                        <span className="sr-only">Destino: </span>
                        {textoDoDestino(destinoDe(entrada))}
                      </span>
                      {!confirmadas && <SeloSugerido />}
                    </span>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {editavel && (total === null || origem === "informado") && !informando && (
        <Button variant="ghost" className="-ml-3 h-10 px-3 text-[14px]" onClick={abrirValorEsperado}>
          {origem === "informado" ? "Mudar o valor esperado" : "Ainda não recebi: informar valor esperado"}
        </Button>
      )}

      {editavel && informando && (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={idDoCampo} className="text-[14px] font-medium">
            Quanto você espera receber em {nomeDoMesPlanejado}
          </label>
          <MoneyInput
            id={idDoCampo}
            variante="compacto"
            value={valorEsperado}
            onValueChange={(valor) => setValorEsperado(valor ?? "")}
            className="h-10 w-40 rounded-md tabular-nums"
          />
          <Button variant="outline" className="h-10" disabled={salvando} onClick={salvarValorEsperado}>
            Salvar valor esperado
          </Button>
          <Button variant="ghost" className="h-10" onClick={() => setInformando(false)}>
            Cancelar
          </Button>
        </div>
      )}

      {total !== null && children && (
        <div className="border-t border-border-subtle pt-4">
          <button
            type="button"
            aria-expanded={mapaAberto}
            onClick={() => setMapaAberto((a) => !a)}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-[14px] font-medium text-fg-secondary transition-colors hover:bg-elevated hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            <span>{mapaAberto ? "Ocultar mapa visual do salário" : "Ver mapa visual do salário"}</span>
            <ChevronDown className={cn("h-4 w-4 transition-transform", mapaAberto && "rotate-180")} aria-hidden="true" />
          </button>
          {mapaAberto && <div className="pt-4">{children}</div>}
        </div>
      )}
    </div>
  )
}
