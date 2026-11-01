"use client"

import { useId, useState, type ReactNode } from "react"
import { format } from "date-fns"
import { Info, PencilLine } from "lucide-react"

import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { lerData, nomeDoMes } from "@/lib/datas"
import { formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { salarioService } from "@/services/salario"
import type { MesDoPlano, PlanoDoMes } from "@/types/salario"

interface TotalDoMesProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  // PMES-14: falso nos meses passados, que só mostram as entradas
  editavel: boolean
  // Abre a lista de entradas (EntradasDoMes)
  onEscolherEntradas: () => void
  // O plano do mês que a API devolveu depois de salvar o valor esperado
  onPlano: (plano: PlanoDoMes) => void
  // O fluxo do salário, abaixo do total (PMES-57)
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

// PMES-07, PMES-08 e PMES-11 a PMES-13: o salário do mês com a origem, as
// entradas que o formam, a dica da média e o valor esperado
export function TotalDoMes({ plano, mes, editavel, onEscolherEntradas, onPlano, children }: TotalDoMesProps) {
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
    <section aria-label={`Salário de ${nomeDoMesPlanejado}`} className="space-y-4 rounded-xl border border-border-subtle bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="label text-fg-muted">Salário de {nomeDoMesPlanejado}</p>
          {total !== null ? (
            <ValorDeDestaque valor={total} />
          ) : (
            // PMES-11: sem entrada escolhida nem sugerida
            <p className="text-[15px] font-semibold">Escolha as entradas que pagam {nomeDoMesPlanejado}.</p>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-fg-secondary">
            {origem === "entradas" && <span>{quantidadeDeEntradas(entradas.length)} confirmadas</span>}
            {origem === "informado" && <span>Valor esperado que você informou</span>}
            {/* PMES-13: a média é só dica, nunca o total */}
            {media && <span>Média dos últimos meses: {formatarMoeda(media)}</span>}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onEscolherEntradas}>
          <PencilLine aria-hidden /> {editavel ? "Escolher entradas" : "Ver entradas"}
        </Button>
      </div>

      {/* PMES-07: a sugestão ainda não foi conferida */}
      {origem === "sugestao" && (
        <p role="note" className="flex items-center gap-2 rounded-md bg-info/10 px-3 py-2 text-sm text-fg">
          <Info aria-hidden className="h-4 w-4 shrink-0 text-info" />
          Sugestão: confirme as entradas
        </p>
      )}

      {/* PMES-12 */}
      {plano.expected_ignored && (
        <p role="note" className="flex items-center gap-2 text-sm text-fg-secondary">
          <Info aria-hidden className="h-4 w-4 shrink-0 text-info" />O valor esperado deixou de contar porque o mês já tem
          entradas.
        </p>
      )}

      {/* PMES-08: cada entrada que forma o total */}
      {entradas.length > 0 && (
        <ul aria-label="Entradas do total" className="flex flex-wrap gap-2">
          {entradas.map((entrada) => (
            <li
              key={entrada.id}
              aria-label={entrada.description}
              className="flex items-baseline gap-2 rounded-md bg-elevated px-3 py-1.5 text-sm"
            >
              <span className="font-semibold">{entrada.description}</span>
              <span className="font-mono text-xs tabular-nums text-fg-muted">{format(lerData(entrada.date), "dd/MM")}</span>
              <span className="value-m">{formatarMoeda(entrada.amount)}</span>
            </li>
          ))}
        </ul>
      )}

      {editavel && (total === null || origem === "informado") && !informando && (
        <Button variant="ghost" size="sm" className="-ml-2" onClick={abrirValorEsperado}>
          {origem === "informado" ? "Mudar o valor esperado" : "Ainda não recebi: informar valor esperado"}
        </Button>
      )}

      {editavel && informando && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={idDoCampo} className="text-sm font-medium">
            Quanto você espera receber em {nomeDoMesPlanejado}
          </label>
          <MoneyInput
            id={idDoCampo}
            value={valorEsperado}
            onValueChange={(valor) => setValorEsperado(valor ?? "")}
            className="h-9 w-36 rounded-md tabular-nums"
          />
          <Button size="sm" disabled={salvando} onClick={salvarValorEsperado}>
            Salvar valor esperado
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setInformando(false)}>
            Cancelar
          </Button>
        </div>
      )}

      {total !== null && children}
    </section>
  )
}
