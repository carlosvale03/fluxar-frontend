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

const STOPWORDS_DESTINO = new Set([
  "conta",
  "corrente",
  "cartao",
  "credito",
  "debito",
  "banco",
  "digital",
  "poupanca",
  "principal",
  "meu",
  "minha",
  "de",
  "da",
  "do",
  "no",
  "na",
  "em",
  "via",
  "pelo",
  "pela",
  "com",
])

const PREPOSICOES_BORDA = new Set(["no", "na", "em", "de", "do", "da", "via", "pelo", "pela", "para", "pro", "pra"])
const PISTAS_CARTAO = new Set(["credito", "cartao", "fatura"])
const PISTAS_CONTA = new Set(["pix", "debito", "conta", "dinheiro", "especie"])

const APELIDOS_BANCOS: Array<{ chaves: string[]; apelidos: string[] }> = [
  { chaves: ["nubank", "nuconta", "nu pagamentos"], apelidos: ["nu", "nubank", "nuconta", "roxinho"] },
  { chaves: ["itau"], apelidos: ["itau"] },
  { chaves: ["inter"], apelidos: ["inter"] },
  { chaves: ["banco do brasil", "bb"], apelidos: ["bb", "banco do brasil"] },
  { chaves: ["mercado pago", "mercadopago"], apelidos: ["mp", "mercado pago", "mercadopago"] },
  { chaves: ["c6"], apelidos: ["c6", "c6bank"] },
  { chaves: ["santander"], apelidos: ["santander"] },
  { chaves: ["bradesco"], apelidos: ["bradesco"] },
  { chaves: ["caixa", "cef"], apelidos: ["caixa", "cef"] },
  { chaves: ["picpay"], apelidos: ["picpay"] },
  { chaves: ["xp"], apelidos: ["xp"] },
  { chaves: ["btg"], apelidos: ["btg"] },
  { chaves: ["carteira", "dinheiro", "especie"], apelidos: ["carteira", "dinheiro", "especie", "cash"] },
]

export interface ResultadoEntradaRapida {
  aba?: AbaDeLancamento
  amount?: string
  description?: string
  installments?: number
  account_id?: string
  account_name?: string
  card_id?: string
  card_name?: string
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

interface TermoDeBusca {
  frase: string
  peso: number
}

function gerarTermosDestino(nome: string, institution?: string | null): TermoDeBusca[] {
  const termos: TermoDeBusca[] = []
  const vistos = new Set<string>()
  const adicionar = (fraseRaw: string, peso: number) => {
    const frase = normalizar(fraseRaw)
    if (!frase || frase.length < 2 || vistos.has(frase)) return
    vistos.add(frase)
    termos.push({ frase, peso })
  }

  const nomeNorm = normalizar(nome)
  const instNorm = institution ? normalizar(institution) : ""

  adicionar(nomeNorm, 100)
  if (instNorm) adicionar(instNorm, 85)

  for (const token of nomeNorm.split(/\s+/)) {
    if (token.length >= 2 && !STOPWORDS_DESTINO.has(token)) {
      adicionar(token, 70)
    }
  }
  for (const token of instNorm.split(/\s+/)) {
    if (token.length >= 2 && !STOPWORDS_DESTINO.has(token)) {
      adicionar(token, 60)
    }
  }

  const combinado = `${nomeNorm} ${instNorm}`
  for (const grupo of APELIDOS_BANCOS) {
    const bate = grupo.chaves.some((chave) => combinado.includes(chave))
    if (bate) {
      for (const apelido of grupo.apelidos) {
        adicionar(apelido, 50)
      }
    }
  }

  return termos.sort((a, b) => b.peso - a.peso || b.frase.length - a.frase.length)
}

function encontrarMelhorMatch(
  palavrasNorm: string[],
  termos: TermoDeBusca[]
): { peso: number; startIdx: number; len: number } | null {
  for (const termo of termos) {
    const palavrasTermo = termo.frase.split(/\s+/).filter(Boolean)
    if (palavrasTermo.length === 0 || palavrasTermo.length > palavrasNorm.length) continue

    for (let idx = 0; idx <= palavrasNorm.length - palavrasTermo.length; idx++) {
      const fatia = palavrasNorm.slice(idx, idx + palavrasTermo.length)
      if (fatia.every((p, pos) => p === palavrasTermo[pos])) {
        return { peso: termo.peso, startIdx: idx, len: palavrasTermo.length }
      }
    }
  }
  return null
}

function capitalizar(texto: string): string {
  const limpo = texto.trim()
  if (!limpo) return ""
  return limpo.charAt(0).toUpperCase() + limpo.slice(1)
}

/**
 * Interpreta texto livre em 1 linha (ex.: "40 mercado nubank", "120 tenis 3x inter", "+3500 salario").
 * Processamento 100% local, sem chamadas externas.
 */
export function parsearEntradaRapida(
  texto: string,
  opcoes: {
    contas: Account[]
    cartoes: CreditCard[]
    historico: Transaction[]
    abaAtual?: AbaDeLancamento
  }
): ResultadoEntradaRapida {
  const bruto = texto.trim()
  if (!bruto) return {}

  let restante = bruto
  let aba: AbaDeLancamento | undefined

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

  // Extrai valor monetário
  let amount: string | undefined
  const tokens = restante.split(/\s+/).filter(Boolean)
  const tokensRestantes: string[] = []
  let i = 0
  while (i < tokens.length) {
    const token = tokens[i]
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

  const palavrasOriginais = [...tokensRestantes]
  const palavrasNorm = palavrasOriginais.map(normalizar)

  const temPistaCartao =
    (installments !== undefined && installments > 1) ||
    palavrasNorm.some((p) => PISTAS_CARTAO.has(p))
  const temPistaConta = palavrasNorm.some((p) => PISTAS_CONTA.has(p))

  // Avalia melhor conta e melhor cartão
  let melhorConta: { conta: Account; peso: number; startIdx: number; len: number } | null = null
  for (const conta of opcoes.contas.filter((c) => c.is_active !== false)) {
    const termos = gerarTermosDestino(conta.name, conta.institution)
    const match = encontrarMelhorMatch(palavrasNorm, termos)
    if (match && (!melhorConta || match.peso > melhorConta.peso)) {
      melhorConta = { conta, ...match }
    }
  }

  let melhorCartao: { cartao: CreditCard; peso: number; startIdx: number; len: number } | null = null
  for (const cartao of opcoes.cartoes) {
    const termos = gerarTermosDestino(cartao.name, cartao.institution)
    const match = encontrarMelhorMatch(palavrasNorm, termos)
    if (match && (!melhorCartao || match.peso > melhorCartao.peso)) {
      melhorCartao = { cartao, ...match }
    }
  }

  let card_id: string | undefined
  let card_name: string | undefined
  let account_id: string | undefined
  let account_name: string | undefined
  let removerRange: { startIdx: number; len: number } | null = null

  const escolherCartao = () => {
    if (!melhorCartao) return
    card_id = melhorCartao.cartao.id
    card_name = melhorCartao.cartao.name
    if (!aba) aba = "CARD"
    removerRange = { startIdx: melhorCartao.startIdx, len: melhorCartao.len }
  }

  const escolherConta = () => {
    if (!melhorConta) return
    account_id = melhorConta.conta.id
    account_name = melhorConta.conta.name
    removerRange = { startIdx: melhorConta.startIdx, len: melhorConta.len }
  }

  if (aba === "INCOME") {
    escolherConta()
  } else if (melhorConta && melhorCartao) {
    if (temPistaCartao) {
      escolherCartao()
    } else if (temPistaConta) {
      escolherConta()
    } else if (melhorCartao.peso > melhorConta.peso) {
      escolherCartao()
    } else if (melhorConta.peso > melhorCartao.peso) {
      escolherConta()
    } else if (opcoes.abaAtual === "CARD") {
      escolherCartao()
    } else {
      escolherConta()
    }
  } else if (melhorCartao && !temPistaConta) {
    escolherCartao()
  } else if (melhorConta) {
    escolherConta()
  }

  // Remove tokens do destino reconhecido + pistas de meio de pagamento + preposições soltas nas bordas
  let finais = palavrasOriginais.filter((_, idx) => {
    if (removerRange && idx >= removerRange.startIdx && idx < removerRange.startIdx + removerRange.len) {
      return false
    }
    const norm = palavrasNorm[idx]
    if (PISTAS_CARTAO.has(norm) || (PISTAS_CONTA.has(norm) && norm !== "dinheiro")) {
      return false
    }
    return true
  })

  while (finais.length > 1 && PREPOSICOES_BORDA.has(normalizar(finais[0]))) {
    finais = finais.slice(1)
  }
  while (finais.length > 1 && PREPOSICOES_BORDA.has(normalizar(finais[finais.length - 1]))) {
    finais = finais.slice(0, -1)
  }

  const description = capitalizar(finais.join(" "))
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
    account_name,
    card_id,
    card_name,
    category_id,
  }
}
