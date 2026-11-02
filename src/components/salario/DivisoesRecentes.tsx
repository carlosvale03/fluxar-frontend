"use client"

import { format } from "date-fns"
import { AlertTriangle, Undo2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { lerData } from "@/lib/datas"
import { formatarMoeda } from "@/lib/dinheiro"
import { avisoDasSaidasMudadas, resumoDoDesconto } from "@/lib/salario"
import type { DivisaoDoSalario } from "@/types/salario"

interface DivisoesRecentesProps {
  divisoes: DivisaoDoSalario[] | null
  onDesfazer: (divisao: DivisaoDoSalario) => void
}

const dataCurta = (data: string) => format(lerData(data), "dd/MM/yyyy")

// SALARIO-45 e SALARIO-49, no fluxo da Partilha, etapa 4: as divisões que
// ainda podem ser desfeitas, numa lista com divisórias, sem cartão. Sem
// nenhuma, a lista não aparece.
export function DivisoesRecentes({ divisoes, onDesfazer }: DivisoesRecentesProps) {
  if (!divisoes || divisoes.length === 0) return null

  return (
    <div role="region" aria-labelledby="divisoes-recentes-titulo" className="space-y-2 pt-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 id="divisoes-recentes-titulo" className="text-[15px] font-semibold">
          Divisões recentes
        </h4>
        <p className="text-[13px] text-fg-secondary">Você tem 7 dias para desfazer uma divisão</p>
      </div>

      <ul className="divide-y divide-border-subtle" aria-label="Divisões recentes">
        {divisoes.map((divisao) => {
          // Qualquer entrada do mês pode ser dividida (AD-064): o nome é o dela
          const nome = divisao.receipt.description || "Entrada"
          const recebido = divisao.receipt.date
            ? `${nome}: ${formatarMoeda(divisao.receipt.amount)}, recebida em ${dataCurta(divisao.receipt.date)}`
            : `${nome}: ${formatarMoeda(divisao.receipt.amount)}`
          // SALARIO-68: o que a divisão descontou das saídas da conta
          const desconto = resumoDoDesconto(divisao.outflows)
          const mudaram = avisoDasSaidasMudadas(divisao.outflows_changed)
          return (
            <li key={divisao.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-60 space-y-0.5">
                <p className="text-[14px] font-medium tabular-nums">{recebido}</p>
                <p className="text-[13px] text-fg-secondary tabular-nums">
                  Dividido em {dataCurta(divisao.date)} · Total dividido: {formatarMoeda(divisao.total)}
                </p>
                {desconto && <p className="text-[13px] text-fg-secondary tabular-nums">{desconto}</p>}
                {mudaram && (
                  <p role="status" className="flex items-start gap-1.5 text-[13px] font-medium text-warn">
                    <AlertTriangle aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" />
                    {mudaram}
                  </p>
                )}
                <p className="text-[13px] text-fg-secondary tabular-nums">
                  Você pode desfazer até {dataCurta(divisao.can_undo_until)}
                </p>
              </div>
              <Button
                variant="ghost"
                className="h-10 shrink-0 px-3"
                onClick={() => onDesfazer(divisao)}
                aria-label={`Desfazer divisão: ${recebido}`}
              >
                <Undo2 aria-hidden /> Desfazer
              </Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
