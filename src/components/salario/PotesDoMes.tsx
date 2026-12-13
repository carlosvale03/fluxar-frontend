"use client"

import { LayoutGroup } from "framer-motion"

import { ADistribuir } from "@/components/salario/ADistribuir"
import { ForaDosPotes } from "@/components/salario/ForaDosPotes"
import { ID_DE_A_DISTRIBUIR } from "@/components/salario/IndicadorDeEtapas"
import { PoteDoMes, type CategoriaParaOPote } from "@/components/salario/PoteDoMes"
import { regraDaParte } from "@/components/salario/ResumoDoPlano"
import { useTelaEstreita } from "@/hooks/use-midia"
import { paraCentavos } from "@/lib/dinheiro"
import type { Account } from "@/types/accounts"
import type { GastoPlanejado, MesDoPlano, ParteDoPlano, PlanoDoMes } from "@/types/salario"

// Todas as categorias do mês, com o pote atual de cada uma, por nome
export function categoriasDoMes(plano: PlanoDoMes): CategoriaParaOPote[] {
  const fora = plano.unassigned
  return [
    ...(plano.parts ?? []).flatMap((p) => p.categories.map((c) => ({ id: c.category, name: c.category_name, part: p.id }))),
    ...[...(fora?.categories ?? []), ...(fora?.without_forecast ?? [])].map((c) => ({
      id: c.category,
      name: c.category_name,
      part: null,
    })),
    ...(plano.to_distribute ?? []).map((c) => ({ id: c.category, name: c.category_name, part: undefined })),
  ].sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }))
}

interface PotesDoMesProps {
  plano: PlanoDoMes
  mes: MesDoPlano
  // As partes do plano de divisão salvo, para a regra de cada pote
  partesDoPlano: ParteDoPlano[]
  codigoDoModelo?: string | null
  contasBancarias?: Account[]
  onPlano: (plano: PlanoDoMes) => void
  // Uma categoria mudou de pote: o plano do mês é relido
  onMudou: () => void
  onAbrirGasto: (gasto: GastoPlanejado) => void
}

// Fluxo da Partilha, etapa 3: "A distribuir" no topo, num bloco tingido, os
// potes numa lista em cards e "Fora dos potes" por último. A
// transição de layout leva a categoria de "A distribuir" até o pote.
export function PotesDoMes({
  plano,
  mes,
  partesDoPlano,
  codigoDoModelo,
  contasBancarias,
  onPlano,
  onMudou,
  onAbrirGasto,
}: PotesDoMesProps) {
  const estreita = useTelaEstreita()
  const editavel = plano.editable
  const partes = plano.parts ?? []
  const potes = partes.map((p) => ({ id: p.id, name: p.name }))
  const categorias = categoriasDoMes(plano)
  const aDistribuir = plano.to_distribute ?? []
  const fora = plano.unassigned
  const comDivisao = (plano.incomes ?? []).some((e) => e.division)
  const totalDoMesCentavos = plano.total ? paraCentavos(plano.total) : null

  return (
    <LayoutGroup>
      <div className="space-y-6">
        {aDistribuir.length > 0 && (
          // A próxima ação "Distribuir N categorias" rola até aqui e põe o foco na faixa
          <div id={ID_DE_A_DISTRIBUIR} tabIndex={-1} className="scroll-mt-24 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ADistribuir categorias={aDistribuir} potes={potes} editavel={editavel} onMudou={onMudou} />
          </div>
        )}

        <div className="space-y-3">
          <p className="text-[14px] text-fg-secondary">
            O valor de cada pote sai das regras do plano sobre o salário do mês. O previsto de cada categoria vem dos
            últimos meses e vale só para este mês.
          </p>
          <div aria-label="Potes do mês" role="group" className="space-y-3">
            {partes.map((parte, indice) => {
              const doPlano = partesDoPlano.find((p) => p.id === parte.id)
              // A cor segue a posição no plano de divisão, a mesma da etapa 1
              const posicao = partesDoPlano.findIndex((p) => p.id === parte.id)
              return (
                <div key={parte.id} data-pote-id={parte.id} className="scroll-mt-24">
                  <PoteDoMes
                    parte={parte}
                    indice={posicao >= 0 ? posicao : indice}
                    regra={doPlano ? regraDaParte(doPlano) : null}
                    codigoDoModelo={codigoDoModelo}
                    potes={potes}
                    categorias={categorias}
                    mes={mes}
                    editavel={editavel}
                    onPlano={onPlano}
                    onMovida={onMudou}
                    onAbrirGasto={onAbrirGasto}
                    abertoDeInicio={!estreita && parte.categories.length > 0}
                    destino={doPlano}
                    comDivisao={comDivisao}
                    contasBancarias={contasBancarias}
                    totalDoMesCentavos={totalDoMesCentavos}
                  />
                </div>
              )
            })}
            {fora && fora.categories.some((c) => paraCentavos(c.forecast) > 0) && (
              <div>
                <ForaDosPotes
                  grupo={fora}
                  potes={potes}
                  mes={mes}
                  editavel={editavel}
                  onPlano={onPlano}
                  onMovida={onMudou}
                  onAbrirGasto={onAbrirGasto}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </LayoutGroup>
  )
}
