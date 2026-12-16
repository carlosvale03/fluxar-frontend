"use client"

import { useEffect, useId, useRef, useState } from "react"
import { format } from "date-fns"
import { motion } from "framer-motion"
import { ArrowRightLeft, Check, ChevronLeft, ChevronRight, CircleOff, HelpCircle, History, Info, Landmark, MoreHorizontal } from "lucide-react"
import { toast } from "sonner"

import { LogoInstituicao } from "@/components/accounts/logo-instituicao"
import { Zimi } from "@/components/brand/zimi"
import { Button } from "@/components/ui/button"
import { MoneyInput } from "@/components/ui/money-input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { corDaParte } from "@/components/salario/BarraDaDivisao"
import { FORA_DOS_POTES } from "@/components/salario/EscolhaDoPote"
import { QuadradoDaCategoria } from "@/components/salario/QuadradoDaCategoria"
import { infoDaClasseDaCategoria } from "@/components/salario/VigiaDeClasses"
import { lerData, nomeDoMes } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { resolverInstituicao } from "@/lib/instituicoes"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type { Account } from "@/types/accounts"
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

export interface OpcaoDePote {
  id: string
  name: string
  indice?: number
  free?: string | null
  excess?: string | null
}

interface CategoriaDoPlanoProps {
  categoria: CategoriaDoPlanoDoMes
  // Os potes do plano, na ordem, para "Mudar de pote"
  potes: OpcaoDePote[]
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
  contasBancarias?: Account[]
  classesVigiadas?: string[]
}

// O erro de valor do backend, ou null quando o erro é outro
function erroDoValor(erro: unknown): string | null {
  const resposta = (erro as { response?: { status?: number; data?: Record<string, unknown> } } | null)?.response
  const valor = resposta?.status === 400 ? resposta.data?.value : undefined
  if (Array.isArray(valor) && valor.length) return String(valor[0])
  return typeof valor === "string" ? valor : null
}

// Linguagem humana no lugar de "Desvio de -90,2%"
function resumoDoGasto(
  gasto: string,
  previsto: string,
): { texto: string; acima: boolean; percentual: number | null; alerta: boolean } {
  const gastoC = paraCentavos(gasto)
  const previstoC = paraCentavos(previsto)
  if (previstoC <= 0) {
    return { texto: `Já saiu ${formatarMoeda(gasto)}`, acima: true, percentual: null, alerta: true }
  }
  const percentual = Math.round((gastoC / previstoC) * 100)
  if (gastoC > previstoC) {
    const excesso = formatarMoeda(deCentavos(gastoC - previstoC))
    return {
      texto: `Já saiu ${formatarMoeda(gasto)} · passou ${excesso}`,
      acima: true,
      percentual,
      alerta: true,
    }
  }
  return {
    texto: `Já saiu ${formatarMoeda(gasto)} (${percentual}% do previsto)`,
    acima: false,
    percentual,
    alerta: percentual >= 80,
  }
}

// "ago", "set", "out": as três primeiras letras do mês
const mesCurto = (mes: number) => nomeDoMes(mes).slice(0, 3)

// PMES-53: de onde vem o previsto, abaixo do nome
export function origemDoPrevisto(categoria: CategoriaDoPlanoDoMes): string {
  if (categoria.without_budget) {
    return "Ainda não aplicado nas Rotas"
  }
  switch (categoria.forecast_origin) {
    case "certos":
      return "Baseado nos gastos certos do mês"
    case "ajuste":
      return "Ajustado neste mês"
    case "sem_media":
      return "Sem histórico recente suficiente"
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

// Etapa 3 (Nível 2): linha limpa em 3 colunas (Identificação | Previsto | Menu ⋯),
// mantendo detalhes e ações secundárias sob demanda.
export function CategoriaDoPlano({
  categoria,
  potes,
  mes,
  editavel,
  onPlano,
  onMovida,
  onAbrirGasto,
  contas = [],
  contasBancarias,
  classesVigiadas = [],
}: CategoriaDoPlanoProps) {
  const nome = categoria.category_name
  const [aberta, setAberta] = useState(false)
  const [ajudaCalculoAberta, setAjudaCalculoAberta] = useState(false)
  const [menuAberto, setMenuAberto] = useState(false)
  const [subMenu, setSubMenu] = useState<"raiz" | "pote" | "conta">("raiz")
  const [previsto, setPrevisto] = useState(categoria.forecast)
  const [previstoRecebido, setPrevistoRecebido] = useState(categoria.forecast)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [statusSalvo, setStatusSalvo] = useState<"idle" | "salvando" | "salvo">("idle")
  const salvoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const idDoErro = useId()
  const idDosDetalhes = useId()

  useEffect(() => {
    return () => {
      if (salvoTimerRef.current) clearTimeout(salvoTimerRef.current)
    }
  }, [])

  // O previsto que vem da API depois de um ajuste ou de uma releitura
  if (categoria.forecast !== previstoRecebido) {
    setPrevistoRecebido(categoria.forecast)
    setPrevisto(categoria.forecast)
  }

  const ajustar = async (valor: string) => {
    if (salvoTimerRef.current) clearTimeout(salvoTimerRef.current)
    setStatusSalvo("salvando")
    try {
      const plano = await salarioService.ajustarPrevisto(mes, categoria.category, valor)
      setErro(null)
      setStatusSalvo("salvo")
      salvoTimerRef.current = setTimeout(() => setStatusSalvo("idle"), 1800)
      onPlano(plano)
    } catch (e) {
      setStatusSalvo("idle")
      const doValor = erroDoValor(e)
      setErro(doValor)
      if (!doValor) tratarErro(e, { mensagemPadrao: "Não foi possível ajustar o previsto. Tente de novo." })
    }
  }

  const ajustarDigitado = () => {
    if (!previsto || previsto === categoria.forecast) return
    void ajustar(previsto)
  }

  const usarMesPassado = async () => {
    if (!categoria.last_month) return
    setOcupado(true)
    await ajustar(categoria.last_month.amount)
    setOcupado(false)
    setMenuAberto(false)
  }

  const moverPote = async (poteId: string | null) => {
    if (ocupado || poteId === categoria.part) {
      setMenuAberto(false)
      return
    }
    setOcupado(true)
    try {
      const resposta = await salarioService.moverCategoria(categoria.category, poteId, mes)
      toast.success("Salvo para os próximos meses.")
      setMenuAberto(false)
      if (resposta?.month_plan) onPlano(resposta.month_plan)
      else onMovida()
    } catch (e) {
      tratarErro(e, { mensagemPadrao: "Não foi possível mudar o pote da categoria. Tente de novo." })
    } finally {
      setOcupado(false)
    }
  }

  const primeiraConta = contas.find((c) => c.primary) ?? contas[0]
  const contaAtualId = categoria.account?.id ?? primeiraConta?.id
  const contaAtualNome = contas.find((c) => c.id === contaAtualId)?.name ?? primeiraConta?.name

  const trocarConta = async (contaId: string) => {
    if (ocupado || !categoria.part || contaId === contaAtualId || !primeiraConta) {
      setMenuAberto(false)
      return
    }
    setOcupado(true)
    try {
      const resposta = await salarioService.trocarContaDaCategoria(
        categoria.category,
        categoria.part,
        contaId === primeiraConta.id ? null : contaId,
        mes,
      )
      toast.success("Salvo para os próximos meses.")
      setMenuAberto(false)
      if (resposta?.month_plan) onPlano(resposta.month_plan)
      else onMovida()
    } catch (e) {
      tratarErro(e, { mensagemPadrao: "Não foi possível trocar a conta da categoria. Tente de novo." })
    } finally {
      setOcupado(false)
    }
  }

  const comGasto = categoria.spent !== null && paraCentavos(categoria.spent) > 0
  const previstoEmEdicao = editavel ? previsto || "0" : categoria.forecast
  const certosAcima = paraCentavos(categoria.certain_total) - paraCentavos(previstoEmEdicao)
  const mesPassado = categoria.last_month
  const gastoInfo = comGasto && categoria.spent ? resumoDoGasto(categoria.spent, previstoEmEdicao) : null
  const mediaCentavos = paraCentavos(categoria.average)
  const diferencaDaMedia = paraCentavos(previstoEmEdicao) - mediaCentavos
  const escolhasDePote: (Omit<OpcaoDePote, "id"> & { id: string | null })[] = [
    ...potes,
    { id: null, name: FORA_DOS_POTES },
  ]
  const nomeDoPoteAtual = categoria.part
    ? (potes.find((p) => p.id === categoria.part)?.name ?? "Pote atual")
    : FORA_DOS_POTES
  const textoMesPassado = mesPassado
    ? `Usar ${formatarMoeda(mesPassado.amount)} de ${nomeDoMes(mesPassado.month)}`
    : null
  const infoClasse = infoDaClasseDaCategoria(categoria)
  const estaVigiada = Boolean(infoClasse && classesVigiadas.includes(infoClasse.id))

  return (
    <motion.li
      layout="position"
      layoutId={`categoria-${categoria.category}`}
      aria-label={nome}
      className={cn("min-h-14 py-2.5", estaVigiada && "-mx-2.5 rounded-lg bg-surface/70 px-2.5")}
    >
      {/* 3 colunas limpas: Identificação | Previsto | Menu de ações */}
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 sm:flex-nowrap">
        <QuadradoDaCategoria nome={nome} icone={categoria.category_icon} cor={categoria.category_color} />

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label={`Detalhes de ${nome}`}
              aria-expanded={aberta}
              aria-controls={idDosDetalhes}
              onClick={() => setAberta((a) => !a)}
              className="w-fit max-w-full cursor-pointer truncate rounded-sm text-left text-[15px] font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {nome}
            </button>
            {contas.length > 1 && contaAtualNome && contaAtualId !== primeiraConta?.id && (
              <span className="truncate text-[12px] text-fg-secondary">· {contaAtualNome}</span>
            )}
            {estaVigiada && infoClasse && (
              <span
                data-vigia-badge=""
                className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-card px-2 py-0.5 text-[11.5px] font-medium text-foreground"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: infoClasse.color }}
                />
                {infoClasse.name}
              </span>
            )}
          </div>
          <p className="text-[13px] text-fg-secondary">{origemDoPrevisto(categoria)}</p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-end gap-2.5 sm:ml-auto sm:w-auto sm:flex-nowrap">
          {gastoInfo && (
            <div className="w-full space-y-1 sm:w-52 sm:text-right">
              <span
                className={cn(
                  "block text-[12px] font-medium tabular-nums leading-tight",
                  gastoInfo.acima
                    ? "text-warn"
                    : gastoInfo.alerta
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-fg-secondary",
                )}
              >
                {gastoInfo.texto}
              </span>
              {gastoInfo.percentual !== null && (
                <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-200",
                      gastoInfo.acima || (gastoInfo.percentual >= 85) ? "bg-warn" : "bg-inflow",
                    )}
                    style={{ width: `${Math.min(100, Math.max(4, gastoInfo.percentual))}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {editavel ? (
            <div className="flex flex-col items-end gap-0.5">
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
              {statusSalvo !== "idle" && (
                <span aria-live="polite" className="text-[11px] font-medium tabular-nums">
                  {statusSalvo === "salvando" ? (
                    <span className="text-muted-foreground">Salvando...</span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-inflow">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Salvo
                    </span>
                  )}
                </span>
              )}
            </div>
          ) : (
            <span className="value-m">{formatarMoeda(categoria.forecast)}</span>
          )}

          <Popover
            open={menuAberto}
            onOpenChange={(abertoNovo) => {
              setMenuAberto(abertoNovo)
              if (abertoNovo) setSubMenu("raiz")
            }}
          >
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border border-transparent text-fg-secondary transition-colors hover:border-gold-line/40 hover:bg-gold/10 hover:text-foreground data-[state=open]:border-gold-line/40 data-[state=open]:bg-gold/10 data-[state=open]:text-foreground"
                aria-label={`Ações de ${nome}`}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 overflow-hidden rounded-xl border-border p-0 shadow-lg">
              {subMenu === "raiz" && (
                <div>
                  <div className="flex items-center gap-2.5 border-b border-border-subtle bg-surface/60 px-3.5 py-2.5">
                    <QuadradoDaCategoria
                      nome={nome}
                      icone={categoria.category_icon}
                      cor={categoria.category_color}
                      pequeno
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-foreground">{nome}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-fg-secondary">
                        <span className="tabular-nums">Previsto {formatarMoeda(categoria.forecast)}</span>
                        {infoClasse && (
                          <span className="inline-flex items-center gap-1">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: infoClasse.color }}
                            />
                            {infoClasse.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-0.5 p-1.5">
                    <button
                      type="button"
                      aria-label={aberta ? "Ocultar detalhes" : "Ver gastos certos e média"}
                      onClick={() => {
                        setAberta((a) => !a)
                        setMenuAberto(false)
                      }}
                      className="group flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-fg-secondary transition-colors group-hover:bg-gold/15 group-hover:text-gold-line"
                      >
                        <Info className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium text-foreground">
                          {aberta ? "Ocultar detalhes" : "Ver gastos certos e média"}
                        </span>
                        <span className="block truncate text-[11.5px] text-fg-muted">
                          Histórico e gastos previstos
                        </span>
                      </span>
                    </button>

                    {editavel && mesPassado && textoMesPassado && (
                      <button
                        type="button"
                        disabled={ocupado}
                        aria-label={textoMesPassado}
                        onClick={usarMesPassado}
                        className="group flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-fg-secondary transition-colors group-hover:bg-gold/15 group-hover:text-gold-line"
                        >
                          <History className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium text-foreground">
                            {textoMesPassado}
                          </span>
                          <span className="block truncate text-[11.5px] text-fg-muted">
                            Aplicar valor do último mês
                          </span>
                        </span>
                      </button>
                    )}

                    {editavel && (
                      <button
                        type="button"
                        onClick={() => setSubMenu("pote")}
                        className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-fg-secondary transition-colors group-hover:bg-gold/15 group-hover:text-gold-line"
                          >
                            <ArrowRightLeft className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-medium text-foreground">
                              Mudar de pote
                            </span>
                            <span className="block truncate text-[11.5px] text-fg-muted">
                              Atual: {nomeDoPoteAtual}
                            </span>
                          </span>
                        </span>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-fg-muted transition-colors group-hover:text-gold-line"
                          aria-hidden="true"
                        />
                      </button>
                    )}

                    {editavel && contas.length > 1 && categoria.part && (
                      <button
                        type="button"
                        onClick={() => setSubMenu("conta")}
                        className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-fg-secondary transition-colors group-hover:bg-gold/15 group-hover:text-gold-line"
                          >
                            <Landmark className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-medium text-foreground">
                              Trocar conta
                            </span>
                            {contaAtualNome && (
                              <span className="block truncate text-[11.5px] text-fg-muted">
                                Atual: {contaAtualNome}
                              </span>
                            )}
                          </span>
                        </span>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-fg-muted transition-colors group-hover:text-gold-line"
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {subMenu === "pote" && (
                <div>
                  <div className="flex items-center gap-2 border-b border-border-subtle bg-surface/60 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => setSubMenu("raiz")}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-[12px] font-medium text-fg-secondary transition-colors hover:bg-gold/10 hover:text-gold-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Voltar</span>
                    </button>
                    <span className="min-w-0 flex-1 truncate text-right text-[12px] font-medium text-fg-muted">
                      Pote de {nome}
                    </span>
                  </div>
                  <ul role="listbox" aria-label={`Pote de ${nome}`} className="max-h-64 space-y-0.5 overflow-y-auto p-1.5">
                    {escolhasDePote.map((escolha, idx) => {
                      const marcada = escolha.id === categoria.part
                      const estourado = Boolean(escolha.excess && paraCentavos(escolha.excess) > 0)
                      const folgaTexto = estourado
                        ? `Passou ${formatarMoeda(escolha.excess)}`
                        : escolha.free !== null && escolha.free !== undefined
                          ? `Sobrou ${formatarMoeda(escolha.free)}`
                          : null

                      return (
                        <li key={escolha.id ?? "fora"}>
                          <button
                            type="button"
                            disabled={ocupado}
                            aria-label={escolha.name}
                            onClick={() => void moverPote(escolha.id)}
                            className={cn(
                              "flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13.5px] transition-colors hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                              marcada && "bg-gold/10 font-semibold",
                              escolha.id === null && "mt-1.5 border-t border-border-subtle pt-2 text-fg-secondary",
                            )}
                          >
                            <span className="flex min-w-0 flex-1 items-center gap-2.5">
                              {escolha.id !== null ? (
                                <span
                                  aria-hidden="true"
                                  className={cn("h-2.5 w-2.5 shrink-0 rounded-full", corDaParte(escolha.indice ?? idx))}
                                />
                              ) : (
                                <CircleOff className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-foreground">{escolha.name}</span>
                                {folgaTexto && (
                                  <span
                                    className={cn(
                                      "block font-mono text-[11.5px] font-normal tabular-nums",
                                      estourado
                                        ? "text-warn"
                                        : escolha.free && paraCentavos(escolha.free) < 0
                                          ? "text-outflow"
                                          : "text-inflow",
                                    )}
                                  >
                                    {folgaTexto}
                                  </span>
                                )}
                              </span>
                            </span>
                            {marcada && <Check className="h-4 w-4 shrink-0 text-gold-line" aria-hidden="true" />}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              {subMenu === "conta" && (
                <div>
                  <div className="flex items-center gap-2 border-b border-border-subtle bg-surface/60 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => setSubMenu("raiz")}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-[12px] font-medium text-fg-secondary transition-colors hover:bg-gold/10 hover:text-gold-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Voltar</span>
                    </button>
                    <span className="min-w-0 flex-1 truncate text-right text-[12px] font-medium text-fg-muted">
                      Conta de {nome}
                    </span>
                  </div>
                  <ul role="listbox" aria-label={`Conta de ${nome}`} className="max-h-64 space-y-0.5 overflow-y-auto p-1.5">
                    {contas.map((conta) => {
                      const marcada = conta.id === contaAtualId
                      const completa = contasBancarias?.find((c) => c.id === conta.id)
                      const inst = resolverInstituicao(completa?.institution, conta.name)
                      return (
                        <li key={conta.id}>
                          <button
                            type="button"
                            disabled={ocupado}
                            aria-label={conta.name}
                            onClick={() => void trocarConta(conta.id)}
                            className={cn(
                              "flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13.5px] transition-colors hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                              marcada && "bg-gold/10 font-semibold",
                            )}
                          >
                            <span className="flex min-w-0 flex-1 items-center gap-2">
                              <LogoInstituicao
                                instituicao={inst}
                                corFallback={completa?.color ?? undefined}
                                tipoConta={completa?.type}
                                tamanho="xs"
                              />
                              <span className="min-w-0 flex-1 truncate text-foreground">{conta.name}</span>
                              {conta.primary && (
                                <span className="shrink-0 rounded-full border border-border-subtle bg-surface px-1.5 py-0.5 text-[10.5px] font-medium text-fg-muted">
                                  Principal
                                </span>
                              )}
                            </span>
                            {marcada && <Check className="h-4 w-4 shrink-0 text-gold-line" aria-hidden="true" />}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {erro && (
        <p id={idDoErro} className="mt-1 text-right text-[13px] text-outflow">
          {erro}
        </p>
      )}

      {certosAcima > 0 && (
        <p className="mt-1 text-right text-[13px] text-warn">
          Os gastos certos já somam {formatarMoeda(categoria.certain_total)} (passam em {formatarMoeda(deCentavos(certosAcima))}).
        </p>
      )}

      {aberta && (
        <div
          id={idDosDetalhes}
          className="mt-3 space-y-3 rounded-xl border border-border-subtle bg-surface/70 p-4 text-sm sm:ml-[54px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold uppercase tracking-wide text-fg-muted">
              Como este limite foi montado
            </span>
            <button
              type="button"
              aria-expanded={ajudaCalculoAberta}
              onClick={() => setAjudaCalculoAberta((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border-subtle bg-card px-2.5 py-1 text-[12px] font-medium text-fg-secondary transition-colors hover:border-gold-line/40 hover:bg-gold/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <HelpCircle className="h-3.5 w-3.5 text-gold-line" aria-hidden="true" />
              Como isso é calculado?
            </button>
          </div>

          {ajudaCalculoAberta && (
            <div className="flex items-start gap-3 rounded-xl border border-gold-line/30 bg-gold/8 p-3">
              <div className="shrink-0 pt-0.5">
                <Zimi estado="analisando" tamanho={34} ignorarPreferencia />
              </div>
              <div className="min-w-0 flex-1 space-y-1 text-[12.5px] leading-relaxed text-foreground">
                <p>
                  <span className="font-semibold">Média do mês:</span> calculada sobre os seus últimos meses fechados nesta categoria (meses fora da curva ficam de fora para não distorcer).
                </p>
                <p>
                  <span className="font-semibold">Gastos certos:</span> soma contas recorrentes, compras parceladas no cartão, lançamentos pendentes e repetições esperadas para o mês.
                </p>
                <p>
                  <span className="font-semibold">Regra do limite:</span> o sistema sugere o maior valor entre a média e os certos do mês, somando gastos planejados. Se quiser mudar, basta digitar no campo acima.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-border-subtle bg-card p-3">
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="text-fg-secondary">Média do mês:</span>
                <span className="value-m">{formatarMoeda(categoria.average)}</span>
              </div>

              {categoria.average_months.length > 0 ? (
                <div className="space-y-1.5">
                  <ul aria-label={`Meses da média de ${nome}`} className="flex flex-wrap gap-1.5">
                    {categoria.average_months.map((m) => (
                      <li
                        key={`${m.year}-${m.month}`}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[12px] tabular-nums",
                          m.excluded
                            ? "border-border-subtle bg-surface/60 text-fg-muted line-through"
                            : "border-border-subtle bg-surface/50 text-foreground",
                        )}
                      >
                        <span className="capitalize">{mesCurto(m.month)}</span>
                        <span className="font-mono">{formatarMoeda(m.spent)}</span>
                        {m.excluded && (
                          <span className="no-underline rounded bg-warn/12 px-1 text-[10.5px] font-medium text-warn">
                            Fora da curva
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {categoria.atypical && (
                    <p className="text-[12px] text-fg-secondary">
                      Mês de {nomeDoMes(categoria.atypical.month)} ignorado pelo gasto atípico ({categoria.atypical.description} {formatarMoeda(categoria.atypical.amount)}).
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[12.5px] text-fg-secondary">
                  Sem histórico recente nos últimos meses para calcular a média.
                </p>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-border-subtle bg-card p-3">
              <div className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="text-fg-secondary">Certos no mês:</span>
                <span className="value-m">{formatarMoeda(categoria.certain_total)}</span>
              </div>

              {!categoria.certain.length ? (
                <div className="space-y-1 text-[12.5px] text-fg-secondary">
                  <p>Nenhum gasto certo neste mês.</p>
                  <p className="text-[12px] text-fg-muted">
                    Contas recorrentes, parcelas no cartão e pendências desta categoria aparecem aqui.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {ORIGENS.map(({ origem, rotulo }) => {
                    const certos = categoria.certain.filter((c) => c.origin === origem)
                    if (!certos.length) return null
                    return (
                      <div key={origem} className="space-y-1">
                        <p className="text-[12px] font-semibold text-fg-secondary">{rotulo}</p>
                        <ul aria-label={rotulo} className="divide-y divide-border-subtle">
                          {certos.map((certo) => (
                            <li key={certo.id ?? certo.key} className="flex items-baseline justify-between gap-2 py-1 text-[12.5px]">
                              <span className="min-w-0 truncate">{certo.description}</span>
                              <span className="flex shrink-0 items-baseline gap-2">
                                <span className="font-mono text-[11.5px] tabular-nums text-fg-muted">
                                  {certo.origin === "repeat" ? "por volta de " : ""}
                                  {format(lerData(certo.date), "dd/MM/yyyy")}
                                </span>
                                <span className="font-mono font-medium tabular-nums">{formatarMoeda(certo.amount)}</span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {categoria.forecast_origin === "ajuste" && mediaCentavos > 0 && diferencaDaMedia !== 0 && (
            <p className="text-[12.5px] text-fg-secondary tabular-nums">
              Você ajustou o limite deste mês para{" "}
              <span className="font-mono font-medium text-foreground">{formatarMoeda(previstoEmEdicao)}</span> (
              <span className="font-mono">{formatarMoeda(deCentavos(Math.abs(diferencaDaMedia)))}</span>{" "}
              {diferencaDaMedia > 0 ? "acima da média" : "abaixo da média"}).
            </p>
          )}

          {categoria.planned.length > 0 && (
            <div className="space-y-1 rounded-xl border border-border-subtle bg-card p-3">
              <p className="text-[13px] font-semibold">Gastos planejados</p>
              <ul aria-label="Gastos planejados" className="divide-y divide-border-subtle">
                {categoria.planned.map((gasto) => (
                  <li key={gasto.id} className="flex items-baseline justify-between gap-3 py-1.5">
                    {editavel && onAbrirGasto ? (
                      <button
                        type="button"
                        className="min-w-0 cursor-pointer truncate text-left underline-offset-2 hover:underline"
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
