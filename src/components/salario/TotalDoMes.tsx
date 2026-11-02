"use client"

import { useId, useState, type ReactNode } from "react"
import { format } from "date-fns"
import { CheckCircle2, Clock, Info } from "lucide-react"

import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { lerData, nomeDoMes } from "@/lib/datas"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { salarioService } from "@/services/salario"
import type { EntradaDoMes, MesDoPlano, PlanoDoMes } from "@/types/salario"

interface TotalDoMesProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  // PMES-14: falso nos meses passados, que só mostram as entradas
  editavel: boolean
  // O plano do mês que a API devolveu depois de salvar o valor esperado
  onPlano: (plano: PlanoDoMes) => void
  // O fluxo do salário, abaixo das entradas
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

// Se o dinheiro da entrada já foi dividido entre as contas dos potes, com
// ícone e texto além da cor
export function EstadoDaDivisao({ entrada }: { entrada: EntradaDoMes }) {
  if (entrada.division) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-inflow">
        <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
        Dividida em {format(lerData(entrada.division.date), "dd/MM")}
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
// valor e se já foi dividida, a dica da média e o valor esperado
export function TotalDoMes({ plano, mes, editavel, onPlano, children }: TotalDoMesProps) {
  const [informando, setInformando] = useState(false)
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

      {/* PMES-07: a sugestão ainda não foi conferida */}
      {origem === "sugestao" && (
        <p role="note" className="flex items-center gap-2 rounded-md bg-info/10 px-4 py-3 text-[14px] text-fg">
          <Info aria-hidden className="h-4 w-4 shrink-0 text-info" />
          Sugestão: confirme as entradas
        </p>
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
                {entrada.account_name && <span className="text-[14px] text-fg-secondary">{entrada.account_name}</span>}
              </span>
              <span className="order-3 justify-self-end text-right font-mono text-[15px] font-medium text-inflow tabular-nums sm:order-none">
                {formatarMoeda(entrada.amount)}
              </span>
              <span className="order-4 col-span-2 sm:order-none sm:col-span-1 sm:justify-self-end">
                <EstadoDaDivisao entrada={entrada} />
              </span>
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

      {total !== null && children && <div className="border-t border-border-subtle pt-6">{children}</div>}
    </div>
  )
}
