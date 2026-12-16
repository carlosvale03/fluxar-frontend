"use client"

import { useEffect, useState } from "react"
import { LayoutGroup } from "framer-motion"

import { ADistribuir } from "@/components/salario/ADistribuir"
import { ForaDosPotes } from "@/components/salario/ForaDosPotes"
import { GuiaDoZimiNosPotes } from "@/components/salario/GuiaDoZimiNosPotes"
import { ID_DE_A_DISTRIBUIR } from "@/components/salario/IndicadorDeEtapas"
import { PoteDoMes, type CategoriaParaOPote } from "@/components/salario/PoteDoMes"
import { regraDaParte } from "@/components/salario/ResumoDoPlano"
import { VigiaDeClasses } from "@/components/salario/VigiaDeClasses"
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
  onAjustarRegra?: (poteId: string) => void
  onEditarDestino?: (poteId: string) => void
  onAvancarParaAplicacao?: () => void
}

const CHAVE_VIGIA_CLASSES = "azimute:partilha:vigia-classes"

function salvarClassesVigiadas(classes: string[]): boolean {
  try {
    window.localStorage.setItem(CHAVE_VIGIA_CLASSES, JSON.stringify(classes))
    return true
  } catch {
    return false
  }
}

// Fluxo da Partilha, etapa 3: guia do Zimi no topo, "A distribuir" quando
// houver pendências, os potes em cards escaneáveis e "Fora dos potes" por último.
export function PotesDoMes({
  plano,
  mes,
  partesDoPlano,
  codigoDoModelo,
  contasBancarias,
  onPlano,
  onMudou,
  onAbrirGasto,
  onAjustarRegra,
  onEditarDestino,
  onAvancarParaAplicacao,
}: PotesDoMesProps) {
  const [classesVigiadas, setClassesVigiadas] = useState<string[]>(() => {
    try {
      const salvo = typeof window !== "undefined" ? window.localStorage.getItem(CHAVE_VIGIA_CLASSES) : null
      if (!salvo) return []
      const lido = JSON.parse(salvo)
      return Array.isArray(lido) ? lido.filter((item): item is string => typeof item === "string") : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    salvarClassesVigiadas(classesVigiadas)
  }, [classesVigiadas])

  const alternarClasseVigiada = (classeId: string) => {
    setClassesVigiadas((atual) =>
      atual.includes(classeId) ? atual.filter((id) => id !== classeId) : [...atual, classeId],
    )
  }

  const limparClassesVigiadas = () => setClassesVigiadas([])

  const editavel = plano.editable
  const partes = plano.parts ?? []
  const potes = partes.map((p, indice) => {
    const posicao = partesDoPlano.findIndex((planoItem) => planoItem.id === p.id)
    return {
      id: p.id,
      name: p.name,
      indice: posicao >= 0 ? posicao : indice,
      free: p.free,
      excess: p.excess,
    }
  })
  const categorias = categoriasDoMes(plano)
  const aDistribuir = plano.to_distribute ?? []
  const fora = plano.unassigned
  const comDivisao = (plano.incomes ?? []).some((e) => e.division)
  const totalDoMesCentavos = plano.total ? paraCentavos(plano.total) : null

  const poteComMaiorFolga = (() => {
    let melhor: { id: string; name: string; free: string; freeCentavos: number } | null = null
    for (const p of partes) {
      if (p.free === null) continue
      const folga = paraCentavos(p.free)
      if (folga > 0 && (!melhor || folga > melhor.freeCentavos)) {
        melhor = { id: p.id, name: p.name, free: p.free, freeCentavos: folga }
      }
    }
    return melhor ? { id: melhor.id, name: melhor.name, free: melhor.free } : null
  })()

  const rolarPara = (alvo: HTMLElement | null) => {
    if (!alvo) return
    if (typeof alvo.scrollIntoView === "function") {
      alvo.scrollIntoView({ behavior: "smooth", block: "start" })
    }
    const botao = alvo.querySelector<HTMLButtonElement>("button[aria-expanded='false']")
    if (botao) {
      botao.click()
      botao.focus({ preventScroll: true })
    }
  }

  const irParaPote = (poteId: string) => {
    rolarPara(document.querySelector<HTMLElement>(`[data-pote-id="${poteId}"]`))
  }

  const irParaADistribuir = () => {
    const alvo = document.getElementById(ID_DE_A_DISTRIBUIR)
    if (!alvo) return
    if (typeof alvo.scrollIntoView === "function") {
      alvo.scrollIntoView({ behavior: "smooth", block: "start" })
    }
    alvo.focus({ preventScroll: true })
  }

  return (
    <LayoutGroup>
      <div className="space-y-5">
        <GuiaDoZimiNosPotes
          plano={plano}
          mes={mes}
          editavel={editavel}
          onIrParaPote={irParaPote}
          onIrParaADistribuir={irParaADistribuir}
          onAvancarParaAplicacao={onAvancarParaAplicacao}
        />

        <VigiaDeClasses
          plano={plano}
          classesVigiadas={classesVigiadas}
          onAlternarClasse={alternarClasseVigiada}
          onLimpar={limparClassesVigiadas}
          onIrParaPote={irParaPote}
        />

        {aDistribuir.length > 0 && (
          // A próxima ação "Distribuir N categorias" rola até aqui e põe o foco na faixa
          <div id={ID_DE_A_DISTRIBUIR} tabIndex={-1} className="scroll-mt-24 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ADistribuir categorias={aDistribuir} potes={potes} editavel={editavel} mes={mes} onPlano={onPlano} onMudou={onMudou} />
          </div>
        )}

        {(() => {
          const potesDeGastos = partes.filter((p) => p.categories.length > 0)
          const potesDeGuardar = partes.filter((p) => p.categories.length === 0)

          const renderPote = (parte: (typeof partes)[number], indice: number, emGrade = false) => {
            const doPlano = partesDoPlano.find((p) => p.id === parte.id)
            // A cor segue a posição no plano de divisão, a mesma da etapa 1
            const posicao = partesDoPlano.findIndex((p) => p.id === parte.id)
            return (
              <div key={parte.id} data-pote-id={parte.id} className={emGrade ? "flex scroll-mt-24" : "scroll-mt-24"}>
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
                  abertoDeInicio={false}
                  destino={doPlano}
                  comDivisao={comDivisao}
                  contasBancarias={contasBancarias}
                  totalDoMesCentavos={totalDoMesCentavos}
                  poteComMaiorFolga={poteComMaiorFolga}
                  classesVigiadas={classesVigiadas}
                  onAjustarRegra={onAjustarRegra}
                  onEditarDestino={onEditarDestino}
                />
              </div>
            )
          }

          return (
            <div aria-label="Potes do mês" role="group" className="space-y-6">
              {potesDeGastos.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-fg-muted">
                    Potes de gastos do mês
                  </p>
                  <div className="space-y-3">
                    {potesDeGastos.map((parte, indice) => renderPote(parte, indice))}
                  </div>
                </div>
              )}

              {potesDeGuardar.length > 0 && (
                <div className="space-y-2.5">
                  <div className="space-y-0.5">
                    <p className="text-[12px] font-semibold uppercase tracking-wider text-fg-muted">
                      Potes de guardar e investir
                    </p>
                    <p className="text-[13px] text-fg-secondary">
                      Dinheiro separado do salário para transferir ou aportar, sem categorias de gasto.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {potesDeGuardar.map((parte, indice) => renderPote(parte, indice, true))}
                  </div>
                </div>
              )}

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
                    contasBancarias={contasBancarias}
                    classesVigiadas={classesVigiadas}
                  />
                </div>
              )}
            </div>
          )
        })()}
      </div>
    </LayoutGroup>
  )
}
