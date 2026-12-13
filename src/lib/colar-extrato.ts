import { lerValorDigitado, maiorQueZero } from "@/lib/dinheiro"
import { sugerirCategoriaPeloHistorico } from "@/lib/lancamento-rapido"
import type { Transaction } from "@/types/transactions"

export interface LinhaColada {
  id: string
  date: string // YYYY-MM-DD
  description: string
  amount: string
  type: "EXPENSE" | "INCOME"
  category_id: string
}

function formatarIsoLocal(data: Date): string {
  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, "0")
  const dia = String(data.getDate()).padStart(2, "0")
  return `${ano}-${mes}-${dia}`
}

function extrairData(texto: string, anoPadrao: number, dataFallback: string): { iso: string; resto: string } {
  // Procura dd/mm/aaaa ou dd/mm
  const match = /(?:^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=$|\s)/.exec(texto)
  if (!match) return { iso: dataFallback, resto: texto }

  const dia = Number(match[1])
  const mes = Number(match[2])
  let ano = match[3] ? Number(match[3]) : anoPadrao
  if (ano < 100) ano += 2000

  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return { iso: dataFallback, resto: texto }
  }

  const iso = `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`
  const resto = `${texto.slice(0, match.index)} ${texto.slice(match.index + match[0].length)}`.trim()
  return { iso, resto }
}

/**
 * Converte linhas coladas de extratos bancários ou faturas de cartão em itens revisáveis.
 */
export function parsearLinhasColadas(
  textoBruto: string,
  opcoes: {
    historico: Transaction[]
    dataPadrao?: Date
    modoPadrao?: "EXPENSE" | "INCOME" | "CARD"
  }
): LinhaColada[] {
  const dataRef = opcoes.dataPadrao ?? new Date()
  const anoPadrao = dataRef.getFullYear()
  const dataFallback = formatarIsoLocal(dataRef)

  const linhas = textoBruto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const resultado: LinhaColada[] = []

  linhas.forEach((linhaOriginal, idx) => {
    // 1. Extrai data se existir
    const { iso, resto } = extrairData(linhaOriginal, anoPadrao, dataFallback)

    // 2. Procura o último valor monetário na linha (comum em extratos: Data | Descrição | Valor)
    const tokens = resto.replace(/\t+/g, " ").split(/\s+/).filter(Boolean)
    let valorIdx = -1
    let valorTexto: string | null = null
    let negativo = false
    let positivoExplicito = false

    for (let i = tokens.length - 1; i >= 0; i--) {
      const tok = tokens[i]
      if (!/\d/.test(tok)) continue
      const temMais = tok.startsWith("+")
      const limpoSinal = temMais ? tok.slice(1) : tok
      const lidoNeg = lerValorDigitado(limpoSinal, { negativo: true })
      if (lidoNeg && lidoNeg !== "0.00") {
        if (lidoNeg.startsWith("-")) {
          negativo = true
          valorTexto = lidoNeg.slice(1)
        } else {
          positivoExplicito = temMais
          valorTexto = lidoNeg
        }
        valorIdx = i
        break
      }
    }

    if (!valorTexto || !maiorQueZero(valorTexto)) return

    // Remove o token de valor e eventual "R$" antes dele + separadores "-" nas bordas
    const descTokens = tokens.filter((_, i) => {
      if (i === valorIdx) return false
      if (i === valorIdx - 1 && /^r\$$/i.test(tokens[i])) return false
      return true
    })

    while (descTokens.length > 0 && /^[-–—|•]+$/.test(descTokens[0])) {
      descTokens.shift()
    }
    while (descTokens.length > 0 && /^[-–—|•]+$/.test(descTokens[descTokens.length - 1])) {
      descTokens.pop()
    }

    const description = descTokens.join(" ").trim() || `Lançamento ${idx + 1}`

    let type: "EXPENSE" | "INCOME" = opcoes.modoPadrao === "INCOME" ? "INCOME" : "EXPENSE"
    if (opcoes.modoPadrao !== "CARD") {
      if (positivoExplicito) type = "INCOME"
      else if (negativo) type = "EXPENSE"
    }

    const category_id =
      sugerirCategoriaPeloHistorico(description, type, opcoes.historico) ?? ""

    resultado.push({
      id: `${Date.now()}-${idx}`,
      date: iso,
      description,
      amount: valorTexto,
      type,
      category_id,
    })
  })

  return resultado
}
