"use client"

import { useId, useState } from "react"
import { format } from "date-fns"
import { ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import { BarraDeRota } from "@/components/ui/medicao"
import { MoneyInput } from "@/components/ui/money-input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { lerData } from "@/lib/datas"
import { deCentavos, formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { CategoriaDoPlanoDoMes, GastoPlanejado, MesDoPlano, OrigemDoCerto, PlanoDoMes } from "@/types/salario"

// O valor do Select para "Sem parte" (o Radix não aceita valor vazio)
const SEM_PARTE = "sem-parte"

// PLANO-21: os certos do mês por origem, nesta ordem
const ORIGENS: { origem: OrigemDoCerto; rotulo: string }[] = [
  { origem: "recurring", rotulo: "Recorrente" },
  { origem: "card_or_installment", rotulo: "Cartão ou parcela" },
  { origem: "pending", rotulo: "Pendente" },
]

interface CategoriaDoPlanoProps {
  categoria: CategoriaDoPlanoDoMes
  // As partes do plano, na ordem, para mover a categoria
  partes: { id: string; name: string }[]
  mes: MesDoPlano
  // PLANO-25: falso nos meses passados, que ficam só para leitura
  editavel: boolean
  // O plano do mês que a API devolveu depois do ajuste
  onPlano: (plano: PlanoDoMes) => void
  // A categoria mudou de parte: o plano do mês é relido
  onMovida: () => void
  // Abre um gasto planejado da categoria, para excluir
  onAbrirGasto?: (gasto: GastoPlanejado) => void
}

// O erro de valor do backend, ou null quando o erro é outro
function erroDoValor(erro: unknown): string | null {
  const resposta = (erro as { response?: { status?: number; data?: Record<string, unknown> } } | null)?.response
  const valor = resposta?.status === 400 ? resposta.data?.value : undefined
  if (Array.isArray(valor) && valor.length) return String(valor[0])
  return typeof valor === "string" ? valor : null
}

const desvioEmTexto = (desvio: number) => `Desvio de ${desvio < 0 ? "−" : ""}${formatarPercentual(desvio)}`

// PLANO-04, PLANO-21, PLANO-24 e PLANO-32: uma categoria do plano do mês,
// com o previsto editável, a parte, os certos por origem ao abrir e, no mês
// atual, o realizado e o desvio
export function CategoriaDoPlano({ categoria, partes, mes, editavel, onPlano, onMovida, onAbrirGasto }: CategoriaDoPlanoProps) {
  const nome = categoria.category_name
  const [aberta, setAberta] = useState(false)
  const [previsto, setPrevisto] = useState(categoria.forecast)
  const [previstoRecebido, setPrevistoRecebido] = useState(categoria.forecast)
  const [erro, setErro] = useState<string | null>(null)
  const [movendo, setMovendo] = useState(false)
  const idDoErro = useId()
  const idDosDetalhes = useId()

  // O previsto que vem da API depois de um ajuste ou de uma releitura
  if (categoria.forecast !== previstoRecebido) {
    setPrevistoRecebido(categoria.forecast)
    setPrevisto(categoria.forecast)
  }

  const ajustar = async () => {
    if (!previsto || previsto === categoria.forecast) return
    try {
      const plano = await salarioService.ajustarPrevisto(mes, categoria.category, previsto)
      setErro(null)
      onPlano(plano)
    } catch (e) {
      const doValor = erroDoValor(e)
      setErro(doValor)
      if (!doValor) tratarErro(e, { mensagemPadrao: "Não foi possível ajustar o previsto. Tente de novo." })
    }
  }

  const mover = async (valor: string) => {
    setMovendo(true)
    try {
      await salarioService.moverCategoria(categoria.category, valor === SEM_PARTE ? null : valor)
      onMovida()
    } catch (e) {
      tratarErro(e, { mensagemPadrao: "Não foi possível mudar a parte da categoria. Tente de novo." })
    } finally {
      setMovendo(false)
    }
  }

  const noMesAtual = categoria.spent !== null
  // AD-058: os certos passam do previsto (a Rota aplicada ou o ajuste ficou abaixo)
  const certosAcima = paraCentavos(categoria.certain_total) - paraCentavos(categoria.forecast)

  return (
    <li aria-label={nome} className="py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 h-8 gap-1 px-2 font-medium"
          aria-label={`Detalhes de ${nome}`}
          aria-expanded={aberta}
          aria-controls={idDosDetalhes}
          onClick={() => setAberta((a) => !a)}
        >
          <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform duration-fast", aberta && "rotate-180")} />
          {nome}
        </Button>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {editavel ? (
            <>
              <Select value={categoria.part ?? SEM_PARTE} onValueChange={mover} disabled={movendo}>
                <SelectTrigger aria-label={`Parte de ${nome}`} className="h-9 w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {partes.map((parte) => (
                    <SelectItem key={parte.id} value={parte.id}>
                      {parte.name}
                    </SelectItem>
                  ))}
                  <SelectItem value={SEM_PARTE}>Sem parte</SelectItem>
                </SelectContent>
              </Select>
              <MoneyInput
                aria-label={`Previsto de ${nome}`}
                aria-invalid={erro ? true : undefined}
                aria-describedby={erro ? idDoErro : undefined}
                value={previsto}
                onValueChange={(valor) => setPrevisto(valor ?? "")}
                onBlur={ajustar}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                className="h-9 w-32 rounded-md tabular-nums"
              />
            </>
          ) : (
            <span className="value-m">{formatarMoeda(categoria.forecast)}</span>
          )}
        </div>
      </div>

      {erro && (
        <p id={idDoErro} className="mt-1 text-right text-xs text-outflow">
          {erro}
        </p>
      )}

      {certosAcima > 0 && (
        <p className="mt-1 text-right text-xs text-warn">
          Os gastos certos passam do previsto em {formatarMoeda(deCentavos(certosAcima))}.
        </p>
      )}

      {noMesAtual && (
        <div className="mt-2 space-y-1">
          <BarraDeRota nome="Previsto × realizado" gasto={categoria.spent ?? "0"} limite={categoria.forecast} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <p>
              <span>Realizado</span>: <span className="value-m">{formatarMoeda(categoria.spent)}</span>
            </p>
            {categoria.deviation !== null && (
              <p className={cn(categoria.deviation > 0 && "text-warn")}>{desvioEmTexto(categoria.deviation)}</p>
            )}
          </div>
        </div>
      )}

      {aberta && (
        <div id={idDosDetalhes} className="mt-2 space-y-3 rounded-md bg-elevated p-3 text-sm">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              Padrão: <span className="value-m">{categoria.pattern ? formatarMoeda(categoria.pattern) : "sem padrão"}</span>
            </span>
            <span>
              Certos no mês: <span className="value-m">{formatarMoeda(categoria.certain_total)}</span>
            </span>
          </div>

          {!categoria.certain.length && <p className="text-xs text-muted-foreground">Nenhum gasto certo neste mês.</p>}

          {ORIGENS.map(({ origem, rotulo }) => {
            const certos = categoria.certain.filter((c) => c.origin === origem)
            if (!certos.length) return null
            return (
              <div key={origem} className="space-y-1">
                <p className="text-xs font-semibold">{rotulo}</p>
                <ul aria-label={rotulo} className="divide-y divide-border">
                  {certos.map((certo) => (
                    <li key={certo.id} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="min-w-0 truncate">{certo.description}</span>
                      <span className="flex shrink-0 items-baseline gap-3">
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          {format(lerData(certo.date), "dd/MM/yyyy")}
                        </span>
                        <span className="value-m">{formatarMoeda(certo.amount)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}

          {categoria.planned.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-semibold">Gastos planejados</p>
              <ul aria-label="Gastos planejados" className="divide-y divide-border">
                {categoria.planned.map((gasto) => (
                  <li key={gasto.id} className="flex items-baseline justify-between gap-3 py-1.5">
                    {editavel && onAbrirGasto ? (
                      <button
                        type="button"
                        className="min-w-0 truncate text-left underline-offset-2 hover:underline"
                        onClick={() => onAbrirGasto(gasto)}
                      >
                        {gasto.description}
                      </button>
                    ) : (
                      <span className="min-w-0 truncate">{gasto.description}</span>
                    )}
                    <span className="value-m">{formatarMoeda(gasto.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </li>
  )
}
