"use client"

import { useEffect, useRef, useState } from "react"
import { format } from "date-fns"
import { AlertTriangle, ArrowRight, CheckCircle2, Plus, Scissors, Undo2, X } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MoneyInput } from "@/components/ui/money-input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { lerData } from "@/lib/datas"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import { tratarErro } from "@/lib/erros"
import { novoIdentificador } from "@/lib/identificador"
import { quantidadeDeTransacoes, resumoDoDesconto } from "@/lib/salario"
import { cn } from "@/lib/utils"
import { salarioService } from "@/services/salario"
import type {
  AjustesDaDivisao,
  DivisaoDoSalario,
  ItemDaDivisaoCalculada,
  PartilhaDaSaida,
  RevisaoDaDivisao as Revisao,
  SaidaDoSalario,
  SaidasDaDivisao,
} from "@/types/salario"

const dataCurta = (data: string | null | undefined) => (data ? format(lerData(data), "dd/MM/yyyy") : "")

// SALARIO-71: o Select do Radix não aceita valor vazio
const NAO_DESCONTAR = "nao-descontar"
// Saídas visíveis antes de "Mostrar todas"
const SAIDAS_VISIVEIS = 6
// Espera entre a troca da parte de uma saída e o novo cálculo
const ESPERA_DO_RECALCULO = 300
// SALARIO-73: a divisão sem transferências, só com as saídas descontadas
const SAIDAS_COBRIRAM = "Nenhuma transferência a fazer: as saídas já cobriram os potes."
// SALARIO-74: a recusa do backend quando o total da revisão mudou
const DIVISAO_MUDOU = "A divisão mudou desde a revisão. Confira de novo antes de gerar."
// AD-065: a recusa da repartição que passa do valor da saída
const SOMA_ACIMA = "A soma das partes passa do valor da saída."

// AD-065: uma linha da repartição em edição; `amount` é o texto decimal do
// MoneyInput ("400.00") ou vazio
type LinhaDaReparticao = PartilhaDaSaida

// As linhas completas, com pote e valor maior que zero, vão no pedido
const partilhasDe = (linhas: LinhaDaReparticao[]): PartilhaDaSaida[] =>
  linhas.filter((linha) => linha.part && paraCentavos(linha.amount || "0") > 0)

const somaDe = (linhas: LinhaDaReparticao[]) =>
  partilhasDe(linhas).reduce((soma, linha) => soma + paraCentavos(linha.amount), 0)

// O que a saída desconta no pedido: o valor inteiro, a soma da repartição ou nada
const descontadoDe = (saida: SaidaDoSalario) =>
  saida.part_id ? paraCentavos(saida.amount) : (saida.split ?? []).reduce((soma, p) => soma + paraCentavos(p.amount), 0)

interface Pedido {
  ajustes: AjustesDaDivisao
  escolhas: SaidasDaDivisao
}

const VAZIO: Pedido = { ajustes: {}, escolhas: {} }

// "Despesa", "Transferência para Reserva", "Aporte em Viagem", "Fatura do
// Nubank". A API não diz se a transferência foi um aporte: é aporte quando o
// destino tem o nome de uma meta do plano
function tipoDaSaida(saida: SaidaDoSalario, itens: ItemDaDivisaoCalculada[]): string {
  const destino = saida.destination_name
  switch (saida.type) {
    case "EXPENSE":
      return saida.category_name ? `Saída (${saida.category_name})` : "Saída"
    case "TRANSFER_OUT":
      if (!destino) return "Transferência"
      return itens.some((item) => item.destination_type === "GOAL" && item.destination_name === destino)
        ? `Aporte em ${destino}`
        : `Transferência para ${destino}`
    case "INVOICE_PAYMENT":
      return destino ? `Fatura do ${destino}` : "Pagamento de fatura"
    case "CREDIT_CARD":
      return destino ? `Compra no ${destino}` : "Compra no cartão"
    default:
      return "Saída"
  }
}

// AD-068: um pote da revisão, com os itens de cada conta que recebe. `item`
// junta as contas: o valor do pote e o que ele transfere somados
interface PoteDaRevisao {
  item: ItemDaDivisaoCalculada
  contas: ItemDaDivisaoCalculada[]
  gera: boolean
}

const somaDos = (itens: ItemDaDivisaoCalculada[], campo: "amount" | "transfer") =>
  deCentavos(itens.reduce((soma, item) => soma + paraCentavos(item[campo] ?? item.amount), 0))

// Os itens do mesmo pote vêm juntos, um por conta
function agruparPorPote(itens: ItemDaDivisaoCalculada[]): PoteDaRevisao[] {
  const grupos: ItemDaDivisaoCalculada[][] = []
  for (const item of itens) {
    const ultimo = grupos[grupos.length - 1]
    if (item.part_id && ultimo && ultimo[0].part_id === item.part_id) ultimo.push(item)
    else grupos.push([item])
  }
  return grupos.map((contas) => ({
    item:
      contas.length === 1
        ? contas[0]
        : {
            ...contas[0],
            amount: somaDos(contas, "amount"),
            transfer: somaDos(contas, "transfer"),
            adjusted: contas.some((c) => c.adjusted),
            reduced: contas.some((c) => c.reduced),
            generates_transaction: contas.some((c) => c.generates_transaction),
          },
    contas,
    gera: contas.some((c) => c.generates_transaction),
  }))
}

const sugestoesDe = (saidas: SaidaDoSalario[]): SaidasDaDivisao =>
  Object.fromEntries(saidas.map((saida) => [saida.id, saida.suggested_part_id]))

interface RevisaoDaDivisaoProps {
  // A entrada do mês a dividir (o id da transação); null fecha a revisão
  recebimentoId: string | null
  onOpenChange: (open: boolean) => void
  onGerada: (divisao: DivisaoDoSalario) => void
  onDesfazer: (divisao: DivisaoDoSalario) => void
}

// SALARIO-29 a SALARIO-31 e SALARIO-44: a revisão de cada transação, o ajuste
// por parte, a confirmação forte e, no fim, as transações criadas.
// SALARIO-71: as saídas da conta do salário desde o recebimento, cada uma
// descontada da parte escolhida
export function RevisaoDaDivisao({ recebimentoId, onOpenChange, onGerada, onDesfazer }: RevisaoDaDivisaoProps) {
  const open = recebimentoId !== null
  const [revisao, setRevisao] = useState<Revisao | null>(null)
  // A parte escolhida para cada saída, como aparece nos Selects
  const [escolhas, setEscolhas] = useState<SaidasDaDivisao>({})
  // Texto em edição de cada ajuste, por id da parte
  const [digitados, setDigitados] = useState<Record<string, string>>({})
  const [confirmado, setConfirmado] = useState(false)
  const [recalculando, setRecalculando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [resultado, setResultado] = useState<DivisaoDoSalario | null>(null)
  const [todasAsSaidas, setTodasAsSaidas] = useState(false)
  // AD-065: as linhas de cada saída repartida, por id da saída
  const [reparticoes, setReparticoes] = useState<Record<string, LinhaDaReparticao[]>>({})

  // SALARIO-37, SALARIO-79 e AD-007: uma chave nova a cada abertura da
  // revisão, reenviada em toda nova tentativa até o sucesso; fechar e abrir
  // de novo gera outra, e a chave de uma divisão desfeita recebe 409
  const chaveDaTentativa = useRef("")
  // Ajustes e saídas do último pedido e os da revisão na tela; a geração
  // envia os da tela, iguais aos do pedido fora do recálculo
  const pedido = useRef<Pedido>(VAZIO)
  const aplicado = useRef<Pedido>(VAZIO)
  // Cada cálculo ganha um número, e só a resposta do último entra na tela
  const sequencia = useRef(0)
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  // O recebimento aberto agora: a resposta da geração de outro não entra na tela
  const recebimentoAberto = useRef<string | null>(recebimentoId)
  // As linhas da repartição de agora: o blur do valor chega antes de a troca
  // do texto entrar no estado
  const linhasAtuais = useRef<Record<string, LinhaDaReparticao[]>>({})

  const aplicar = (nova: Revisao, valores: Pedido) => {
    pedido.current = valores
    aplicado.current = valores
    setEscolhas(valores.escolhas)
    setRevisao(nova)
  }

  // A primeira prévia vem sem desconto e com a parte sugerida de cada saída
  // (SALARIO-65); havendo saídas, a revisão pede de novo com as sugestões
  async function carregar(id: string) {
    const numero = ++sequencia.current
    let primeira: Revisao
    try {
      primeira = await salarioService.revisar(id)
    } catch (erro) {
      if (numero !== sequencia.current) return
      tratarErro(erro, { mensagemPadrao: "Não foi possível montar a revisão da divisão. Tente de novo." })
      onOpenChange(false)
      return
    }
    if (numero !== sequencia.current) return
    const saidas = primeira.outflows ?? []
    if (!saidas.length) {
      aplicar(primeira, VAZIO)
      return
    }
    const sugeridas = sugestoesDe(saidas)
    pedido.current = { ajustes: {}, escolhas: sugeridas }
    setEscolhas(sugeridas)
    try {
      const descontada = await salarioService.revisar(id, undefined, sugeridas)
      if (numero === sequencia.current) aplicar(descontada, { ajustes: {}, escolhas: sugeridas })
    } catch (erro) {
      if (numero !== sequencia.current) return
      tratarErro(erro, { mensagemPadrao: "Não foi possível descontar as saídas da divisão. Escolha os potes de novo." })
      // Fica a prévia sem desconto, com todas as saídas em "Não descontar"
      aplicar(primeira, { ajustes: {}, escolhas: Object.fromEntries(saidas.map((saida) => [saida.id, null])) })
    }
  }

  useEffect(() => {
    recebimentoAberto.current = recebimentoId
    if (!recebimentoId) return
    chaveDaTentativa.current = novoIdentificador()
    clearTimeout(espera.current)
    pedido.current = VAZIO
    aplicado.current = VAZIO
    setRevisao(null)
    setEscolhas({})
    setDigitados({})
    setConfirmado(false)
    setRecalculando(false)
    setResultado(null)
    setTodasAsSaidas(false)
    setReparticoes({})
    linhasAtuais.current = {}
    void carregar(recebimentoId)
    // Só quando a revisão abre para um recebimento
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recebimentoId])

  // Fechada a revisão, nenhuma resposta pendente entra mais na tela
  useEffect(() => {
    if (open) return
    sequencia.current += 1
    clearTimeout(espera.current)
  }, [open])

  useEffect(() => () => clearTimeout(espera.current), [])

  // SALARIO-30 e SALARIO-71: pede a prévia com os ajustes e as saídas do
  // pedido; a resposta antiga é descartada, e o erro volta ao que está na tela
  const recalcular = (trocas: Partial<Pedido>, atraso = 0) =>
    new Promise<void>((resolve) => {
      if (!recebimentoId) return resolve()
      const id = recebimentoId
      const valores = { ...pedido.current, ...trocas }
      pedido.current = valores
      const numero = ++sequencia.current
      clearTimeout(espera.current)
      setRecalculando(true)
      espera.current = setTimeout(async () => {
        try {
          const nova = await salarioService.revisar(id, valores.ajustes, valores.escolhas)
          if (numero === sequencia.current) aplicar(nova, valores)
        } catch (erro) {
          if (numero === sequencia.current) {
            tratarErro(erro, { mensagemPadrao: "Não foi possível recalcular a divisão. Os valores anteriores continuam na tela." })
            pedido.current = aplicado.current
            setEscolhas(aplicado.current.escolhas)
          }
        } finally {
          if (numero === sequencia.current) setRecalculando(false)
          resolve()
        }
      }, atraso)
    })

  // SALARIO-30: o ajuste vale só nesta divisão; o backend recalcula o total,
  // o livre e as partes reduzidas
  const aplicarAjuste = async (item: ItemDaDivisaoCalculada) => {
    if (!recebimentoId || !item.part_id) return
    const parte = item.part_id
    const digitado = digitados[parte]
    const esquecer = () =>
      setDigitados(({ [parte]: _removido, ...resto }) => {
        void _removido
        return resto
      })
    if (digitado === undefined) return
    const ajustada = parte in pedido.current.ajustes
    if (!digitado) {
      // Campo limpo: o ajuste sai do pedido, e a parte volta ao valor do plano
      esquecer()
      if (ajustada) {
        const { [parte]: _removido, ...resto } = pedido.current.ajustes
        void _removido
        await recalcular({ ajustes: resto })
      }
      return
    }
    if (digitado === item.amount) {
      esquecer()
      return
    }
    await recalcular({ ajustes: { ...pedido.current.ajustes, [parte]: digitado } })
    esquecer()
  }

  // SALARIO-71: trocar a parte de uma saída recalcula a revisão
  const escolherParte = (saidaId: string, valor: string) => {
    const novas = { ...pedido.current.escolhas, [saidaId]: valor === NAO_DESCONTAR ? null : valor }
    setEscolhas(novas)
    void recalcular({ escolhas: novas }, ESPERA_DO_RECALCULO)
  }

  // AD-065: a repartição entra no pedido só com a soma até o valor da saída;
  // acima dele, a mensagem fica junto da saída e a geração é bloqueada
  const enviarReparticao = (saida: SaidaDoSalario, linhas: LinhaDaReparticao[]) => {
    if (somaDe(linhas) > paraCentavos(saida.amount)) return
    const novas = { ...pedido.current.escolhas, [saida.id]: partilhasDe(linhas) }
    setEscolhas(novas)
    void recalcular({ escolhas: novas }, ESPERA_DO_RECALCULO)
  }

  const trocarLinhas = (saida: SaidaDoSalario, linhas: LinhaDaReparticao[], enviar: boolean) => {
    linhasAtuais.current = { ...linhasAtuais.current, [saida.id]: linhas }
    setReparticoes((atuais) => ({ ...atuais, [saida.id]: linhas }))
    if (enviar) enviarReparticao(saida, linhas)
  }

  // Começa com o pote escolhido (ou o sugerido) com a saída inteira
  const repartir = (saida: SaidaDoSalario, potes: string[]) => {
    const atual = escolhaDe(saida)
    const pote = typeof atual === "string" ? atual : (saida.suggested_part_id ?? potes[0])
    if (!pote) return
    trocarLinhas(saida, [{ part: pote, amount: saida.amount }], true)
  }

  const voltarAUmPote = (saida: SaidaDoSalario) => {
    const linhas = linhasAtuais.current[saida.id] ?? []
    const { [saida.id]: _antigas, ...outras } = linhasAtuais.current
    void _antigas
    linhasAtuais.current = outras
    setReparticoes(({ [saida.id]: _removida, ...resto }) => {
      void _removida
      return resto
    })
    const pote = linhas.find((linha) => linha.part)?.part ?? null
    const novas = { ...pedido.current.escolhas, [saida.id]: pote }
    setEscolhas(novas)
    void recalcular({ escolhas: novas }, ESPERA_DO_RECALCULO)
  }

  const gerar = async () => {
    if (!recebimentoId) return
    const id = recebimentoId
    setGerando(true)
    try {
      const { ajustes, escolhas: saidas } = aplicado.current
      const divisao = await salarioService.gerar(id, chaveDaTentativa.current, ajustes, saidas, revisao?.total)
      // Com outro recebimento aberto, só as listas da página são relidas
      if (recebimentoAberto.current === id) {
        setResultado(divisao)
        toast.success("Divisão gerada.")
      }
      onGerada(divisao)
    } catch (erro) {
      // A chave continua a mesma: o reenvio depois de um erro de rede recebe
      // a divisão já gravada, sem gerar em dobro
      if (recebimentoAberto.current !== id) return
      tratarErro(erro, { mensagemPadrao: "Não foi possível gerar os lançamentos da divisão. Tente de novo." })
      // SALARIO-74: a divisão mudou desde a revisão (uma saída nova, o plano
      // editado em outra aba); a revisão é refeita com as mesmas escolhas e
      // pede a marcação de novo
      const resposta = (erro as { response?: { status?: number; data?: { detail?: unknown } } } | null)?.response
      if (resposta?.status === 400 && resposta.data?.detail === DIVISAO_MUDOU) {
        setConfirmado(false)
        void recalcular({})
      }
    } finally {
      setGerando(false)
    }
  }

  const contaDaEntrada = revisao?.receipt.account_name ? `Fica em ${revisao.receipt.account_name}` : "Fica na conta da entrada"
  const transacoes = revisao?.items.filter((item) => item.generates_transaction) ?? []
  // AD-068: um pote com mais de uma conta que recebe aparece uma vez, com as contas dentro
  const potesDaRevisao = agruparPorPote(revisao?.items ?? [])
  const potesQueGeram = potesDaRevisao.filter((pote) => pote.gera)
  const ficam = potesDaRevisao.filter((pote) => !pote.gera)
  const semDestino = transacoes.some((item) => !item.destination_type)
  const saidas = revisao?.outflows ?? []
  const saidasVisiveis = todasAsSaidas ? saidas : saidas.slice(0, SAIDAS_VISIVEIS)
  // SALARIO-72 e AD-065: o já gasto é a soma do que as saídas descontam
  const jaGasto = saidas.reduce((soma, saida) => soma + descontadoDe(saida), 0)
  // SALARIO-73: sem transação, mas com saídas descontadas, a divisão ainda é
  // gravada, para registrar o desconto
  const soSaidas = transacoes.length === 0 && saidas.some((saida) => descontadoDe(saida) > 0)
  // AD-065: uma repartição acima do valor da saída bloqueia a geração
  const reparticaoAcima = saidas.some(
    (saida) => saida.id in reparticoes && somaDe(reparticoes[saida.id]) > paraCentavos(saida.amount),
  )
  const confirmacao = soSaidas ? "Confirmo a divisão com as saídas descontadas" : "Confirmo que fiz essas transferências no banco"

  const escolhaDe = (saida: SaidaDoSalario) => (saida.id in escolhas ? escolhas[saida.id] : saida.part_id)

  const linhaDaSaida = (saida: SaidaDoSalario) => {
    const escolhida = escolhaDe(saida)
    const inteira = typeof escolhida === "string" ? escolhida : null
    const descricao = saida.description || "Saída"
    const linhas = reparticoes[saida.id]
    const usadas = new Set((linhas ?? []).map((linha) => linha.part))
    // As partes que recebem valor, mais as escolhidas, para o Select mostrar o nome
    const partes = potesDaRevisao
      .map((pote) => pote.item)
      .filter(
        (item) => item.part_id && (paraCentavos(item.amount) > 0 || item.part_id === inteira || usadas.has(item.part_id)),
      )
    const potes = partes.map((item) => item.part_id as string)
    const sugerida = inteira !== null && inteira === saida.suggested_part_id
    const valor = paraCentavos(saida.amount)
    const repartido = linhas ? somaDe(linhas) : 0
    const acima = repartido > valor
    const idDoResumo = `reparticao-de-${saida.id}`
    const ajuda = saida.after_transfer
    return (
      <li key={saida.id} aria-label={descricao} className="space-y-3 p-3">
        <div className="space-y-2 sm:flex sm:items-center sm:gap-3 sm:space-y-0">
          <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" title={descricao}>{descricao}</p>
              <p className="text-[13px] text-muted-foreground tabular-nums">
                {format(lerData(saida.date), "dd/MM")} · {tipoDaSaida(saida, revisao?.items ?? [])}
              </p>
            </div>
            <p className="value-m">{formatarMoeda(saida.amount)}</p>
          </div>
          {linhas ? (
            <Button
              variant="ghost"
              className="h-10 px-3 sm:shrink-0"
              disabled={gerando}
              onClick={() => voltarAUmPote(saida)}
            >
              Voltar a um pote só
            </Button>
          ) : (
            <div className="flex items-center gap-2 sm:w-72 sm:shrink-0">
              <Select
                value={inteira ?? NAO_DESCONTAR}
                onValueChange={(valor) => escolherParte(saida.id, valor)}
                disabled={gerando}
              >
                <SelectTrigger aria-label={`Pote de ${descricao}`} className="h-10 min-w-0 flex-1 rounded-md text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {partes.map((item) => (
                    <SelectItem key={item.part_id} value={item.part_id as string}>
                      {item.name}
                    </SelectItem>
                  ))}
                  <SelectItem value={NAO_DESCONTAR}>Não descontar</SelectItem>
                </SelectContent>
              </Select>
              {sugerida && <span className="text-[13px] font-medium text-muted-foreground">Sugerida</span>}
              <Button
                variant="ghost"
                className="h-10 shrink-0 px-3"
                aria-label={`Repartir ${descricao}`}
                disabled={gerando || potes.length === 0}
                onClick={() => repartir(saida, potes)}
              >
                Repartir
              </Button>
            </div>
          )}
        </div>
        {linhas && (
          <div className="space-y-2" role="group" aria-label={`Repartição de ${descricao}`}>
            <ul className="space-y-2">
              {linhas.map((linha, i) => {
                const numero = i + 1
                const opcoes = partes.filter(
                  (item) => item.part_id === linha.part || !usadas.has(item.part_id as string),
                )
                const trocar = (troca: Partial<LinhaDaReparticao>, enviar: boolean) =>
                  trocarLinhas(
                    saida,
                    (linhasAtuais.current[saida.id] ?? linhas).map((atual, j) => (j === i ? { ...atual, ...troca } : atual)),
                    enviar,
                  )
                return (
                  <li key={`${saida.id}-${numero}`} className="flex items-center gap-2">
                    <Select value={linha.part} onValueChange={(pote) => trocar({ part: pote }, true)} disabled={gerando}>
                      <SelectTrigger
                        aria-label={`Pote ${numero} de ${descricao}`}
                        className="h-10 min-w-0 flex-1 rounded-md text-sm"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {opcoes.map((item) => (
                          <SelectItem key={item.part_id} value={item.part_id as string}>
                            {item.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <MoneyInput
                      variante="compacto"
                      aria-label={`Valor no pote ${numero} de ${descricao}`}
                      aria-describedby={idDoResumo}
                      aria-invalid={acima || undefined}
                      value={linha.amount}
                      className="h-10 w-32 shrink-0 text-sm"
                      disabled={gerando}
                      onValueChange={(texto) => trocar({ amount: texto ?? "" }, false)}
                      onBlur={() => enviarReparticao(saida, linhasAtuais.current[saida.id] ?? linhas)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          e.currentTarget.blur()
                        }
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-10 w-10 shrink-0"
                      aria-label={`Remover pote ${numero} de ${descricao}`}
                      disabled={gerando || linhas.length === 1}
                      onClick={() => trocarLinhas(saida, linhas.filter((_, j) => j !== i), true)}
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                    </Button>
                  </li>
                )
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="ghost"
                className="h-10 px-3"
                disabled={gerando || potes.every((pote) => usadas.has(pote))}
                onClick={() => {
                  const livre = potes.find((pote) => !usadas.has(pote))
                  if (livre) trocarLinhas(saida, [...linhas, { part: livre, amount: "" }], false)
                }}
              >
                <Plus aria-hidden="true" /> Adicionar pote
              </Button>
              <p id={idDoResumo} className="text-right text-[13px] text-muted-foreground tabular-nums">
                Repartido {formatarMoeda(deCentavos(repartido))} de {formatarMoeda(saida.amount)}
                {!acima && (
                  <>
                    <span aria-hidden="true" className="mx-1">·</span>
                    Não descontado {formatarMoeda(deCentavos(valor - repartido))}
                  </>
                )}
              </p>
            </div>
            {acima && (
              <p role="alert" className="flex items-center gap-1.5 text-[13px] font-medium text-destructive">
                <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                {SOMA_ACIMA}
              </p>
            )}
          </div>
        )}
        {/* AD-065: só ajuda; quanto daquilo veio da entrada quem decide é o usuário */}
        {ajuda && ajuda.outflows.length > 0 && (
          <div className="space-y-1 rounded-md bg-elevated px-3 py-2">
            <p className="text-[13px] text-muted-foreground">
              Na {ajuda.account_name}, depois de {format(lerData(saida.date), "dd/MM")}:
            </p>
            <ul aria-label={`Saídas de ${ajuda.account_name} depois da transferência`} className="space-y-0.5">
              {ajuda.outflows.map((outra, i) => (
                <li
                  key={`${outra.date}-${outra.description}-${i}`}
                  className="flex items-baseline justify-between gap-3 text-[13px] text-muted-foreground"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-mono tabular-nums">{format(lerData(outra.date), "dd/MM")}</span>{" "}
                    {outra.description}
                    {outra.category_name && ` · ${outra.category_name}`}
                  </span>
                  <span className="shrink-0 font-mono tabular-nums">{formatarMoeda(outra.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </li>
    )
  }

  const linhaDoItem = ({ item, contas, gera }: PoteDaRevisao) => {
    const id = item.part_id
    const porConta = contas.length > 1
    const gasto = paraCentavos(item.spent)
    const passou = paraCentavos(item.exceeded)
    // As partes com destino numa conta ou numa meta transferem o que sobra
    // do valor calculado depois das saídas (SALARIO-66)
    const transfere = item.destination_type === "ACCOUNT" || item.destination_type === "GOAL"
    return (
      <li key={`${item.name}-${id}`} aria-label={item.name} className="space-y-2 rounded-md border border-border bg-card p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {item.name}
              {item.reduced && (
                <Badge variant="warning">
                  Reduzida
                </Badge>
              )}
              {item.adjusted && (
                <Badge variant="secondary">
                  Ajustada
                </Badge>
              )}
            </p>
            {porConta ? (
              // AD-068: o que vai para cada conta do pote
              <ul aria-label={`Contas de ${item.name}`} className="space-y-0.5">
                {contas.map((conta) => (
                  <li
                    key={conta.account_name ?? conta.destination_name}
                    className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground"
                  >
                    <span>{conta.origin_account?.name ?? revisao?.receipt.account_name}</span>
                    <ArrowRight aria-hidden="true" className="h-3 w-3" />
                    <span>{conta.account_name ?? conta.destination_name}</span>
                    <span aria-hidden="true" className="mx-1">·</span>
                    <span className="font-mono text-foreground tabular-nums">{formatarMoeda(conta.transfer ?? conta.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : gera ? (
              <p className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground">
                <span>{item.origin_account?.name ?? revisao?.receipt.account_name}</span>
                <ArrowRight aria-hidden="true" className="h-3 w-3" />
                <span className={item.destination_name ? "" : "font-medium text-destructive"}>
                  {item.destination_name ?? "Sem destino"}
                </span>
                <span aria-hidden="true" className="mx-1">·</span>
                <span className="font-mono tabular-nums">{dataCurta(revisao?.date)}</span>
              </p>
            ) : (
              <p className="text-[13px] text-muted-foreground">
                {/* AD-066: o pote sem transferência fica na conta onde a entrada caiu */}
                {contaDaEntrada}
              </p>
            )}
            {(transfere || gasto > 0) && (
              <p className="text-[13px] text-muted-foreground tabular-nums">
                Calculado {formatarMoeda(item.amount)}
                {gasto > 0 && ` · Já gasto ${formatarMoeda(item.spent)}`}
              </p>
            )}
          </div>
          {/* Só a parte que gera transação transfere; a que fica na conta mostra o que resta dela depois dos gastos */}
          <p className="text-right whitespace-nowrap">
            <span className="label block text-muted-foreground">
              {gera ? "Transferir" : gasto > 0 ? "Resta" : "Fica na conta"}
            </span>{" "}
            <span className="value-m">
              {formatarMoeda(gera || gasto > 0 ? (item.transfer ?? item.amount) : item.amount)}
            </span>
          </p>
        </div>
        {passou > 0 && (
          <p role="status" className="flex items-center gap-1.5 rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-[13px] font-medium text-warn">
            <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            Passou {formatarMoeda(item.exceeded)} do valor do pote
          </p>
        )}
        {id && (
          <div className="space-y-1">
            <MoneyInput
              variante="compacto"
              aria-label={`Ajustar ${item.name}`}
              aria-describedby={saidas.length ? `ajuste-de-${id}` : undefined}
              value={digitados[id] ?? item.amount}
              className="h-9 text-sm"
              disabled={recalculando || gerando}
              onValueChange={(valor) => setDigitados((atuais) => ({ ...atuais, [id]: valor ?? "" }))}
              onBlur={() => void aplicarAjuste(item)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  e.currentTarget.blur()
                }
              }}
            />
            {/* SALARIO-30 e SALARIO-66: o ajuste troca o valor da parte, e as saídas saem dele depois */}
            {saidas.length > 0 && (
              <p id={`ajuste-de-${id}`} className="text-[13px] text-muted-foreground">
                Valor do pote antes de descontar as saídas
              </p>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    // Enquanto gera, a janela não fecha, como no desfazer
    <Dialog open={open} onOpenChange={(aberta) => !gerando && onOpenChange(aberta)}>
      <DialogContent
        size="md"
        layout="formulario"
        className="bg-card p-0 text-card-foreground"
        onInteractOutside={!resultado ? (evento) => evento.preventDefault() : undefined}
      >
        <DialogHeader className="space-y-0 rounded-t-none border-b border-border bg-gradient-to-b from-elevated/70 to-card pb-5 pl-6 pr-14 pt-6 sm:rounded-t-2xl">
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold-line ring-1 ring-inset ring-gold/20"
            >
              {resultado ? (
                <CheckCircle2 className="size-5 text-inflow" />
              ) : (
                <Scissors className="size-5" />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-1 pt-0.5 text-left">
              <DialogTitle className="display-m leading-tight text-foreground">
                {resultado ? "Divisão gerada" : "Revisar a divisão"}
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
                {resultado
                  ? `${resultado.receipt.description ?? "Salário"} de ${formatarMoeda(resultado.receipt.amount)}`
                  : revisao
                    ? `${revisao.receipt.description} de ${formatarMoeda(revisao.receipt.amount)}, recebido em ${dataCurta(revisao.receipt.date)}`
                    : "Calculando pelo seu plano"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-6 p-6">

            {resultado ? (
              <ResultadoDaDivisao divisao={resultado} onDesfazer={() => onDesfazer(resultado)} onFechar={() => onOpenChange(false)} />
            ) : !revisao ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full rounded-lg" />
                <Skeleton className="h-16 w-full rounded-lg" />
              </div>
            ) : (
              <>
                <section aria-labelledby="saidas-desde-o-salario" className="space-y-2">
                  <div className="space-y-0.5">
                    <h3 id="saidas-desde-o-salario" className="label text-muted-foreground">
                      Saídas desde o salário
                    </h3>
                    <p className="text-[13px] text-muted-foreground">
                      O que já saiu da conta do salário desde que ele caiu. Escolha de qual pote saiu cada valor.
                    </p>
                  </div>
                  {saidas.length ? (
                    <>
                      <ul className="rounded-md border border-border divide-y divide-border" aria-label="Saídas desde o salário">
                        {saidasVisiveis.map(linhaDaSaida)}
                      </ul>
                      {saidas.length > SAIDAS_VISIVEIS && (
                        <Button
                          variant="ghost"
                          className="h-10 px-3"
                          aria-expanded={todasAsSaidas}
                          onClick={() => setTodasAsSaidas((todas) => !todas)}
                        >
                          {todasAsSaidas ? "Mostrar menos" : `Mostrar todas (${saidas.length})`}
                        </Button>
                      )}
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Nenhuma saída desde o salário.</p>
                  )}
                </section>

                <div className="space-y-2">
                  <h3 className="label text-muted-foreground">
                    Lançamentos que serão criados
                  </h3>
                  {transacoes.length ? (
                    <ul className="space-y-2" aria-label="Lançamentos que serão criados">
                      {potesQueGeram.map(linhaDoItem)}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">{soSaidas ? SAIDAS_COBRIRAM : "Nenhum pote do plano gera lançamento."}</p>
                  )}
                </div>

                {ficam.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="label text-muted-foreground">Ficam na conta da entrada</h3>
                    <ul className="space-y-2" aria-label="Potes que ficam na conta da entrada">
                      {ficam.map(linhaDoItem)}
                    </ul>
                  </div>
                )}

                <div aria-live="polite" className="space-y-1 rounded-md border border-border bg-elevated p-4 text-sm">
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Recebido</span>
                    <span className="value-m" data-testid="recebido-da-divisao">{formatarMoeda(revisao.receipt.amount)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Já gasto</span>
                    <span className="value-m" data-testid="gasto-da-divisao">{formatarMoeda(deCentavos(jaGasto))}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Total dos lançamentos</span>
                    <span className="value-m" data-testid="total-da-divisao">{formatarMoeda(revisao.total)}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Fica livre na conta da entrada</span>
                    {/* O livre fica negativo quando as saídas passam do que sobra; mostrado como vem */}
                    <span className={cn("value-m", paraCentavos(revisao.free) < 0 && "text-destructive")} data-testid="livre-da-divisao">
                      {formatarMoeda(revisao.free)}
                    </span>
                  </div>
                </div>

                {semDestino && (
                  <p className="flex items-center gap-1.5 text-[13px] font-medium text-destructive">
                    <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    Escolha para onde vai cada pote do plano antes de gerar.
                  </p>
                )}

                <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border-strong p-4 transition-colors duration-fast hover:bg-elevated">
                  <Checkbox
                    checked={confirmado}
                    onCheckedChange={(marcado) => setConfirmado(marcado === true)}
                    aria-label={confirmacao}
                    className="mt-0.5"
                  />
                  <span className="text-sm font-medium">{confirmacao}</span>
                </label>

                <Button
                  className="h-11 w-full"
                  disabled={
                    !confirmado || (transacoes.length === 0 && !soSaidas) || semDestino || recalculando || reparticaoAcima
                  }
                  loading={gerando}
                  onClick={gerar}
                >
                  {soSaidas
                    ? "Gerar a divisão sem transferências"
                    : `Gerar ${quantidadeDeTransacoes(transacoes.length)} de ${formatarMoeda(revisao.total)}`}
                </Button>
              </>
            )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

// SALARIO-44: as transações criadas e a opção de desfazer
function ResultadoDaDivisao({
  divisao,
  onDesfazer,
  onFechar,
}: {
  divisao: DivisaoDoSalario
  onDesfazer: () => void
  onFechar: () => void
}) {
  const desconto = resumoDoDesconto(divisao.outflows)
  return (
    <div className="space-y-4">
      {/* SALARIO-73: só as saídas foram descontadas, sem transação */}
      {divisao.transactions.length === 0 ? (
        <p className="text-sm font-medium">{SAIDAS_COBRIRAM}</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border" aria-label="Lançamentos criados">
          {divisao.transactions.map((transacao) => (
            <li
              key={transacao.transfer_id ?? transacao.part_name}
              className="flex items-start justify-between gap-3 p-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {transacao.kind === "GOAL_DEPOSIT" ? "Aporte" : "Transferência"}: {transacao.part_name}
                </p>
                <p className="flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground">
                  <span>{transacao.origin_account.name}</span>
                  <ArrowRight aria-hidden="true" className="h-3 w-3" />
                  <span>{transacao.destination_name}</span>
                  <span aria-hidden="true" className="mx-1">·</span>
                  <span className="font-mono tabular-nums">{dataCurta(transacao.date)}</span>
                </p>
              </div>
              <p className="value-m">{formatarMoeda(transacao.amount)}</p>
            </li>
          ))}
        </ul>
      )}
      {desconto && <p className="text-sm text-muted-foreground tabular-nums">{desconto}.</p>}
      <p className="text-sm text-muted-foreground">
        Ficou livre na conta da entrada:{" "}
        <span className={cn("value-m", paraCentavos(divisao.free) < 0 ? "text-destructive" : "text-foreground")}>
          {formatarMoeda(divisao.free)}
        </span>
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {!divisao.undone_at && (
          <Button variant="outline" onClick={onDesfazer}>
            <Undo2 aria-hidden="true" /> Desfazer divisão
          </Button>
        )}
        <Button onClick={onFechar}>
          Concluir
        </Button>
      </div>
      {!divisao.undone_at && (
        <p className="text-[13px] text-muted-foreground">
          Você pode desfazer até {dataCurta(divisao.can_undo_until)}.
        </p>
      )}
    </div>
  )
}
