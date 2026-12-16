"use client"

import { useEffect, useState } from "react"
import { CircleSlash, SlidersHorizontal } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ModalDeDetalhes } from "@/components/ui/modal-de-detalhes"
import { Skeleton } from "@/components/ui/skeleton"
import { nomeDoMes } from "@/lib/datas"
import { formatarMoeda } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { salarioService } from "@/services/salario"
import type { MesDoPlano, PadraoDaCategoria, PadroesDeGasto as Padroes } from "@/types/salario"

export const SEM_PADROES = "Nenhuma categoria de despesa com histórico ainda."

// O pote da categoria, ou onde ela está sem pote
const poteDe = (c: PadraoDaCategoria) => (c.part ? c.part.name : c.outside ? "Fora dos potes" : "A distribuir")

interface PadroesDeGastoProps {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  // O mês planejado: a média vem dos 3 meses completos antes dele
  mes: MesDoPlano
}

// PMES-54 e PMES-55: o painel "Médias de gasto" (antes "Padrões de gasto")
// só consulta. Cada categoria com a média do mês, o gasto de cada mês que a
// forma e o pote dela, sem nada para gravar; o mês atípico vem marcado como
// fora da média (AD-066)
export function PadroesDeGasto({ aberto, onOpenChange, mes }: PadroesDeGastoProps) {
  const [dados, setDados] = useState<Padroes | null>(null)

  async function carregar() {
    try {
      setDados(await salarioService.getPadroes(mes))
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível carregar as médias de gasto. Tente de novo.", tentarDeNovo: carregar })
    }
  }

  useEffect(() => {
    if (aberto) void carregar()
    // Relê a cada abertura do painel e a cada mês
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, mes.year, mes.month])

  return (
    <ModalDeDetalhes
      aberto={aberto}
      onFechar={() => onOpenChange(false)}
      titulo="Médias de gasto"
      descricao="A média dos 3 últimos meses de cada categoria. Um mês com gasto acima de 3 vezes a mediana fica fora da média. O previsto do mês começa por estes valores."
      icone={SlidersHorizontal}
      tamanho="md"
      acoes={
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Fechar
        </Button>
      }
    >
      {!dados ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full rounded-md" />
          <Skeleton className="h-14 w-full rounded-md" />
        </div>
      ) : !dados.categories.length ? (
        <p className="text-sm text-muted-foreground">{SEM_PADROES}</p>
      ) : (
        <ul aria-label="Médias por categoria" className="divide-y divide-border rounded-xl border border-border bg-surface">
          {dados.categories.map((c) => (
            <li key={c.category} aria-label={c.category_name} className="space-y-1.5 p-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 break-words text-[15px] font-semibold">{c.category_name}</span>
                <span className="shrink-0 text-[13px] text-muted-foreground">
                  Média do mês <span className="value-m text-foreground">{formatarMoeda(c.average)}</span>
                </span>
              </div>
              <p className="text-[13px] text-muted-foreground">{poteDe(c)}</p>
              <ul aria-label={`Meses de ${c.category_name}`} className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                {c.months.map((m) =>
                  m.excluded ? (
                    <li key={`${m.year}-${m.month}`} data-fora-da-media="" className="inline-flex items-center gap-1 text-warn">
                      <CircleSlash aria-hidden className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {nomeDoMes(m.month)}: <span className="value-m line-through">{formatarMoeda(m.spent)}</span> fora da média
                      </span>
                    </li>
                  ) : (
                    <li key={`${m.year}-${m.month}`}>
                      {nomeDoMes(m.month)}: <span className="value-m">{formatarMoeda(m.spent)}</span>
                    </li>
                  ),
                )}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </ModalDeDetalhes>
  )
}
