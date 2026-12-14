"use client"

import { useId, useState } from "react"
import { format } from "date-fns"
import { motion } from "framer-motion"
import { ArrowRightLeft, History } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EscolhaDoPote } from "@/components/salario/EscolhaDoPote"
import { QuadradoDaCategoria } from "@/components/salario/QuadradoDaCategoria"
import { lerData, nomeDoMes } from "@/lib/datas"
import { deCentavos, formatarMoeda, formatarPercentual, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type {
  CategoriaDoPlanoDoMes,
  ContaDoPote,
  GastoPlanejado,
  MesDoPlano,
  OrigemDoCerto,
  PlanoDoMes,
} from "@/types/salario"

// PLANO-21: os certos do mês por origem, nesta ordem
const ORIGENS: { origem: OrigemDoCerto; rotulo: string }[] = [
  { origem: "recurring", rotulo: "Recorrente" },
  { origem: "card_or_installment", rotulo: "Cartão ou parcela" },
  { origem: "pending", rotulo: "Pendente" },
  // AD-069: ainda não lançado; a data é a esperada
  { origem: "repeat", rotulo: "Repete todo mês" },
]

interface CategoriaDoPlanoProps {
  categoria: CategoriaDoPlanoDoMes
  // Os potes do plano, na ordem, para "Mudar de pote"
  potes: { id: string; name: string }[]
  mes: MesDoPlano
  // PLANO-25: falso nos meses passados, que ficam só para leitura
  editavel: boolean
  // O plano do mês que a API devolveu depois do ajuste
  onPlano: (plano: PlanoDoMes) => void
  // A categoria mudou de pote: o plano do mês é relido
  onMovida: () => void
  // Abre um gasto planejado da categoria, para excluir
  onAbrirGasto?: (gasto: GastoPlanejado) => void
  // AD-068: as contas do pote da categoria; com mais de uma, a linha escolhe
  // a conta de onde a categoria é paga
  contas?: ContaDoPote[]
}

// AD-068: a conta da categoria no pote, para todos os meses; trocar grava e
// relê o plano. A primeira conta vai como null
function ContaDaCategoria({
  categoria,
  contas,
  editavel,
  onMovida,
}: {
  categoria: CategoriaDoPlanoDoMes
  contas: ContaDoPote[]
  editavel: boolean
  onMovida: () => void
}) {
  const [gravando, setGravando] = useState(false)
  const primeira = contas.find((c) => c.primary) ?? contas[0]
  const atual = categoria.account?.id ?? primeira.id
  const nome = categoria.category_name

  if (!editavel) {
    const conta = contas.find((c) => c.id === atual) ?? primeira
    return <span className="truncate text-[13px] text-fg-secondary">Conta {conta.name}</span>
  }

  const trocar = async (conta: string) => {
    if (conta === atual || !categoria.part) return
    setGravando(true)
    try {
      await salarioService.trocarContaDaCategoria(categoria.category, categoria.part, conta === primeira.id ? null : conta)
      toast.success("Salvo para os próximos meses.")
      onMovida()
    } catch (erro) {
      tratarErro(erro, { mensagemPadrao: "Não foi possível trocar a conta da categoria. Tente de novo." })
    } finally {
      setGravando(false)
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span aria-hidden className="text-[13px] text-fg-secondary">
        Conta
      </span>
      <Select value={atual} onValueChange={(conta) => void trocar(conta)} disabled={gravando}>
        <SelectTrigger aria-label={`Conta de ${nome}`} className="h-10 w-48 min-w-0 rounded-md text-[13px] sm:w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {contas.map((conta) => (
            <SelectItem key={conta.id} value={conta.id}>
              {conta.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

// O erro de valor do backend, ou null quando o erro é outro
function erroDoValor(erro: unknown): string | null {
  const resposta = (erro as { response?: { status?: number; data?: Record<string, unknown> } } | null)?.response
  const valor = resposta?.status === 400 ? resposta.data?.value : undefined
  if (Array.isArray(valor) && valor.length) return String(valor[0])
  return typeof valor === "string" ? valor : null
}

const desvioEmTexto = (desvio: number) => `Desvio de ${desvio < 0 ? "−" : ""}${formatarPercentual(desvio)}`

// "ago", "set", "out": as três primeiras letras do mês
const mesCurto = (mes: number) => nomeDoMes(mes).slice(0, 3)

// PMES-53: de onde vem o previsto, abaixo do nome
export function origemDoPrevisto(categoria: CategoriaDoPlanoDoMes): string {
  switch (categoria.forecast_origin) {
    case "certos":
      return "Certos do mês"
    case "ajuste":
      return "Ajustado neste mês"
    case "sem_media":
      return "Sem média: gasto em menos de 2 dos 3 meses"
    case "media": {
      // AD-066: o mês atípico ficou fora da média
      const atipico = categoria.atypical
      if (atipico) {
        return `Média sem ${nomeDoMes(atipico.month)}: gasto atípico (${atipico.description} ${formatarMoeda(atipico.amount)})`
      }
      const meses = categoria.average_months
      if (!meses.length) return "Média do mês"
      const primeiro = mesCurto(meses[0].month)
      const ultimo = mesCurto(meses[meses.length - 1].month)
      return meses.length === 1 ? `Média de ${primeiro}` : `Média de ${primeiro} a ${ultimo}`
    }
  }
}

// PMES-28, PMES-29, PMES-33, PMES-38, PMES-39, PMES-53 e PMES-59 (com
// PLANO-21, PLANO-24 e PLANO-32): uma categoria no pote, com o quadrado,
// o nome, a origem do previsto, o valor do mês passado, o previsto editável
// e "Mudar de pote". O nome abre os certos e os gastos planejados.
export function CategoriaDoPlano({
  categoria,
  potes,
  mes,
  editavel,
  onPlano,
  onMovida,
  onAbrirGasto,
  contas = [],
}: CategoriaDoPlanoProps) {
  const nome = categoria.category_name
  const [aberta, setAberta] = useState(false)
  const [previsto, setPrevisto] = useState(categoria.forecast)
  const [previstoRecebido, setPrevistoRecebido] = useState(categoria.forecast)
  const [erro, setErro] = useState<string | null>(null)
  const [usandoMesPassado, setUsandoMesPassado] = useState(false)
  const idDoErro = useId()
  const idDosDetalhes = useId()

  // O previsto que vem da API depois de um ajuste ou de uma releitura
  if (categoria.forecast !== previstoRecebido) {
    setPrevistoRecebido(categoria.forecast)
    setPrevisto(categoria.forecast)
  }

  const ajustar = async (valor: string) => {
    try {
      const plano = await salarioService.ajustarPrevisto(mes, categoria.category, valor)
      setErro(null)
      onPlano(plano)
    } catch (e) {
      const doValor = erroDoValor(e)
      setErro(doValor)
      if (!doValor) tratarErro(e, { mensagemPadrao: "Não foi possível ajustar o previsto. Tente de novo." })
    }
  }

  const ajustarDigitado = () => {
    if (!previsto || previsto === categoria.forecast) return
    void ajustar(previsto)
  }

  // PMES-39: o limite da Rota do mês anterior vira o ajuste só deste mês
  const usarMesPassado = async () => {
    if (!categoria.last_month) return
    setUsandoMesPassado(true)
    await ajustar(categoria.last_month.amount)
    setUsandoMesPassado(false)
  }

  // PMES-28 e PMES-29: realizado e desvio só quando há gasto no mês
  const comGasto = categoria.spent !== null && paraCentavos(categoria.spent) > 0
  // AD-058: os certos passam do previsto (a Rota aplicada ou o ajuste ficou abaixo)
  const certosAcima = paraCentavos(categoria.certain_total) - paraCentavos(categoria.forecast)
  const mesPassado = categoria.last_month

  return (
    // PMES-62: a mesma chave de layout da pílula em "A distribuir"; com
    // movimento reduzido, o MotionConfig do app desliga a transição
    <motion.li
      layout="position"
      layoutId={`categoria-${categoria.category}`}
      aria-label={nome}
      className="min-h-14 py-2"
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <QuadradoDaCategoria nome={nome} icone={categoria.category_icon} cor={categoria.category_color} />

        <div className="flex min-w-0 flex-1 basis-40 flex-col">
          <button
            type="button"
            aria-label={`Detalhes de ${nome}`}
            aria-expanded={aberta}
            aria-controls={idDosDetalhes}
            onClick={() => setAberta((a) => !a)}
            className="w-fit max-w-full truncate rounded-sm text-left text-[15px] font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {nome}
          </button>
          <span className="text-[13px] text-fg-secondary">{origemDoPrevisto(categoria)}</span>
        </div>

        {/* AD-068: entre o nome e o previsto, só num pote com mais de uma conta */}
        {contas.length > 1 && (
          <ContaDaCategoria categoria={categoria} contas={contas} editavel={editavel} onMovida={onMovida} />
        )}

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {/* PMES-38 */}
          {editavel && mesPassado && (
            <Button
              variant="outline"
              className="h-10 rounded-full px-3 text-[13px] text-fg-secondary"
              disabled={usandoMesPassado}
              onClick={usarMesPassado}
            >
              <History aria-hidden />
              Usar {formatarMoeda(mesPassado.amount)} de {nomeDoMes(mesPassado.month)}
            </Button>
          )}
          {editavel ? (
            <>
              <MoneyInput
                variante="compacto"
                aria-label={`Previsto de ${nome}`}
                aria-invalid={erro ? true : undefined}
                aria-describedby={erro ? idDoErro : undefined}
                value={previsto}
                onValueChange={(valor) => setPrevisto(valor ?? "")}
                onBlur={ajustarDigitado}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                className="h-10 w-32 rounded-md tabular-nums"
              />
              <EscolhaDoPote
                categoria={{ id: categoria.category, name: nome }}
                potes={potes}
                atual={categoria.part}
                onMovida={onMovida}
              >
                <Button variant="ghost" className="h-10 px-3 text-[13px]" aria-haspopup="listbox">
                  <ArrowRightLeft aria-hidden />
                  Mudar de pote
                </Button>
              </EscolhaDoPote>
            </>
          ) : (
            <span className="value-m">{formatarMoeda(categoria.forecast)}</span>
          )}
        </div>
      </div>

      {erro && (
        <p id={idDoErro} className="mt-1 text-right text-[13px] text-outflow">
          {erro}
        </p>
      )}

      {certosAcima > 0 && (
        <p className="mt-1 text-right text-[13px] text-warn">
          Os gastos certos passam do previsto em {formatarMoeda(deCentavos(certosAcima))}.
        </p>
      )}

      {comGasto && (
        <div className="mt-1 flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-[13px] text-fg-secondary">
          <p>
            <span>Já saiu</span> <span className="value-m">{formatarMoeda(categoria.spent)}</span>
          </p>
          {categoria.deviation !== null && (
            <p className={cn(categoria.deviation > 0 && "text-warn")}>{desvioEmTexto(categoria.deviation)}</p>
          )}
        </div>
      )}

      {aberta && (
        <div id={idDosDetalhes} className="ml-[54px] mt-2 space-y-3 rounded-md bg-elevated p-3 text-sm">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-fg-secondary">
            <span>
              Média do mês: <span className="value-m">{formatarMoeda(categoria.average)}</span>
            </span>
            <span>
              Certos no mês: <span className="value-m">{formatarMoeda(categoria.certain_total)}</span>
            </span>
          </div>

          {!categoria.certain.length && <p className="text-[13px] text-fg-secondary">Nenhum gasto certo neste mês.</p>}

          {ORIGENS.map(({ origem, rotulo }) => {
            const certos = categoria.certain.filter((c) => c.origin === origem)
            if (!certos.length) return null
            return (
              <div key={origem} className="space-y-1">
                <p className="text-[13px] font-semibold">{rotulo}</p>
                <ul aria-label={rotulo} className="divide-y divide-border">
                  {certos.map((certo) => (
                    <li key={certo.id ?? certo.key} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="min-w-0 truncate">{certo.description}</span>
                      <span className="flex shrink-0 items-baseline gap-3">
                        <span className="font-mono text-[13px] tabular-nums text-fg-muted">
                          {certo.origin === "repeat" ? "por volta de " : ""}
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
              <p className="text-[13px] font-semibold">Gastos planejados</p>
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
    </motion.li>
  )
}
