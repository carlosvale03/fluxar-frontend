import { nomeDoMes } from "@/lib/datas"
import { lerValorDigitado, maiorQueZero } from "@/lib/dinheiro"
import type { Account } from "@/types/accounts"
import type { CreditCard } from "@/types/cards"
import type { Transaction } from "@/types/transactions"

export const CHAVE_ULTIMA_CONTA = "azimute.ultima_conta_id"
export const CHAVE_ULTIMO_CARTAO = "azimute.ultimo_cartao_id"

export type AbaDeLancamento = "EXPENSE" | "CARD" | "INCOME" | "TRANSFER"

function lerStorage(chave: string): string | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage.getItem(chave)
  } catch {
    return null
  }
}

function salvarStorage(chave: string, valor: string): void {
  if (typeof window === "undefined" || !valor) return
  try {
    window.localStorage.setItem(chave, valor)
  } catch {
    // Ignora falha de armazenamento em modo privado
  }
}

export function lerUltimaConta(): string | null {
  return lerStorage(CHAVE_ULTIMA_CONTA)
}

export function salvarUltimaConta(id: string): void {
  salvarStorage(CHAVE_ULTIMA_CONTA, id)
}

export function lerUltimoCartao(): string | null {
  return lerStorage(CHAVE_ULTIMO_CARTAO)
}

export function salvarUltimoCartao(id: string): void {
  salvarStorage(CHAVE_ULTIMO_CARTAO, id)
}

/**
 * Calcula em qual fatura (mês e ano) uma compra cai de acordo com o dia de fechamento.
 */
export function calcularMesFatura(
  dataCompra: Date,
  closingDay: number
): { month: number; year: number; label: string } {
  const anoBase = dataCompra.getFullYear()
  const mesBase = dataCompra.getMonth() + 1
  const fechamento = Math.max(1, Math.min(31, closingDay))

  let month = mesBase
  let year = anoBase

  if (dataCompra.getDate() >= fechamento) {
    if (mesBase === 12) {
      month = 1
      year += 1
    } else {
      month = mesBase + 1
    }
  }

  return {
    month,
    year,
    label: `${nomeDoMes(month)} de ${year}`,
  }
}

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

export interface ResultadoEntradaRapida {
  aba?: AbaDeLancamento
  amount?: string
  description?: string
  installments?: number
  account_id?: string
  card_id?: string
  category_id?: string
}

/**
 * Extrai a categoria id de uma transação histórica compatível com o tipo desejado.
 */
export function sugerirCategoriaPeloHistorico(
  descricao: string,
  tipoDesejado: "INCOME" | "EXPENSE",
  historico: Transaction[]
): string | undefined {
  const termo = normalizar(descricao)
  if (termo.length < 2) return undefined

  const compativel = (t: Transaction) => {
    if (tipoDesejado === "INCOME") return t.type === "INCOME"
    return t.type === "EXPENSE" || t.type === "CREDIT_CARD_EXPENSE" || t.type === "CREDIT_CARD"
  }

  const candidatas = historico.filter((t) => compativel(t) && t.description)

  // Prioriza correspondência exata ou por prefixo/inclusão forte
  const exata = candidatas.find((t) => normalizar(t.description) === termo)
  const incluida =
    exata ??
    candidatas.find((t) => {
      const desc = normalizar(t.description)
      return desc.includes(termo) || termo.includes(desc)
    })

  if (!incluida) return undefined
  const cat = incluida.category as unknown
  if (typeof cat === "string" && cat) return cat
  if (cat && typeof cat === "object" && "id" in cat) return String((cat as { id: unknown }).id)
  return incluida.category_detail?.id || undefined
}

/**
 * Interpreta texto livre em 1 linha (ex.: "45,90 mercado nubank", "120 tenis 3x inter", "+3500 salario").
 * Processamento 100% local, sem chamadas externas.
 */
export function parsearEntradaRapida(
  texto: string,
  opcoes: {
    contas: Account[]
    cartoes: CreditCard[]
    historico: Transaction[]
  }
): ResultadoEntradaRapida {
  const bruto = texto.trim()
  if (!bruto) return {}

  let restante = bruto
  let aba: AbaDeLancamento | undefined

  // Prefixo "+" indica entrada
  if (restante.startsWith("+")) {
    aba = "INCOME"
    restante = restante.slice(1).trim()
  }

  // Extrai parcelas no formato "2x", "12x" ou "em 3x"
  let installments: number | undefined
  const matchParcelas = /(?:^|\s)(?:em\s+)?(\d{1,2})x(?=$|\s)/i.exec(restante)
  if (matchParcelas) {
    const qtd = Number(matchParcelas[1])
    if (qtd >= 1 && qtd <= 99) {
      installments = qtd
      if (!aba) aba = "CARD"
      restante = `${restante.slice(0, matchParcelas.index)} ${restante.slice(matchParcelas.index + matchParcelas[0].length)}`.trim()
    }
  }

  // Extrai valor monetário (primeiro token numérico válido que não seja apenas palavra)
  let amount: string | undefined
  const tokens = restante.split(/\s+/).filter(Boolean)
  const tokensRestantes: string[] = []
  let i = 0
  while (i < tokens.length) {
    const token = tokens[i]
    // Junta "R$" + próximo token se estiver separado ("R$ 45,90")
    if (!amount && /^r\$$/i.test(token) && i + 1 < tokens.length) {
      const combinado = lerValorDigitado(`${token}${tokens[i + 1]}`)
      if (combinado && maiorQueZero(combinado)) {
        amount = combinado
        i += 2
        continue
      }
    }

    if (!amount && /\d/.test(token)) {
      const lido = lerValorDigitado(token)
      if (lido && maiorQueZero(lido)) {
        amount = lido
        i += 1
        continue
      }
    }

    tokensRestantes.push(token)
    i += 1
  }

  // Procura menção a cartão ou conta (priorizando nomes mais longos primeiro)
  let textoLimpo = tokensRestantes.join(" ")
  const textoNorm = normalizar(textoLimpo)

  let card_id: string | undefined
  let account_id: string | undefined

  const removerTrecho = (origem: string, alvo: string): string => {
    const palavrasOrigem = origem.split(/\s+/).filter(Boolean)
    const palavrasAlvo = normalizar(alvo).split(/\s+/).filter(Boolean)
    if (palavrasAlvo.length === 0) return origem

    for (let idx = 0; idx <= palavrasOrigem.length - palavrasAlvo.length; idx++) {
      const fatia = palavrasOrigem.slice(idx, idx + palavrasAlvo.length).map(normalizar)
      if (fatia.every((p, pos) => p === palavrasAlvo[pos])) {
        return [...palavrasOrigem.slice(0, idx), ...palavrasOrigem.slice(idx + palavrasAlvo.length)].join(" ")
      }
    }
    return origem
  }

  const cartoesOrdenados = [...opcoes.cartoes].sort((a, b) => b.name.length - a.name.length)
  for (const cartao of cartoesOrdenados) {
    const nomeNorm = normalizar(cartao.name)
    if (nomeNorm && textoNorm.includes(nomeNorm)) {
      card_id = cartao.id
      if (!aba) aba = "CARD"
      textoLimpo = removerTrecho(textoLimpo, cartao.name)
      break
    }
  }

  if (!card_id && aba !== "CARD") {
    const contasOrdenadas = [...opcoes.contas]
      .filter((c) => c.is_active !== false)
      .sort((a, b) => b.name.length - a.name.length)
    for (const conta of contasOrdenadas) {
      const nomeNorm = normalizar(conta.name)
      if (nomeNorm && textoNorm.includes(nomeNorm)) {
        account_id = conta.id
        textoLimpo = removerTrecho(textoLimpo, conta.name)
        break
      }
    }
  }

  const description = textoLimpo.trim()
  const tipoParaCategoria: "INCOME" | "EXPENSE" = aba === "INCOME" ? "INCOME" : "EXPENSE"
  const category_id = description
    ? sugerirCategoriaPeloHistorico(description, tipoParaCategoria, opcoes.historico)
    : undefined

  return {
    aba,
    amount,
    description: description || undefined,
    installments,
    account_id,
    card_id,
    category_id,
  }
}
