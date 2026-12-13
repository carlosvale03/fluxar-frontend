import {
  allInstitutions,
  byCompe,
  byIspb,
  logoCdnUrl,
  type Institution,
} from "logos-bancos-br"

import {
  BANKS,
  type BankOption,
  type CategoriaInstituicao,
} from "@/data/banks"

export interface InstituicaoResolvida {
  id: string
  nome: string
  cor: string
  corSecundaria?: string
  logoUrl: string | null
  categoria: CategoriaInstituicao
  compe?: string
  ispb?: string
}

const COR_PADRAO_INSTITUICAO = "#64748B"

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function contemPalavra(textoNormalizado: string, termoNormalizado: string): boolean {
  if (!termoNormalizado) return false
  const regex = new RegExp(`(?:^|[^a-z0-9])${escaparRegex(termoNormalizado)}(?:$|[^a-z0-9])`)
  return regex.test(textoNormalizado)
}

function obterLogoDaLib(ref: { ispb?: string; compe?: string } | Institution): string | null {
  if ("logo" in ref) {
    if (!ref.logo) return null
    return logoCdnUrl(ref, { format: "svg" }) ?? logoCdnUrl(ref, { format: "png" })
  }

  const entrada = ref.ispb ? byIspb(ref.ispb) : ref.compe ? byCompe(ref.compe) : undefined
  if (!entrada || !entrada.logo) return null
  return logoCdnUrl(entrada, { format: "svg" }) ?? logoCdnUrl(entrada, { format: "png" })
}

function converterCurado(bank: BankOption): InstituicaoResolvida {
  const entrada = bank.ispb ? byIspb(bank.ispb) : bank.compe ? byCompe(bank.compe) : undefined
  return {
    id: bank.value,
    nome: bank.label,
    cor: bank.color,
    corSecundaria: bank.secondaryColor,
    logoUrl: entrada ? obterLogoDaLib(entrada) : null,
    categoria: bank.categoria ?? "banco",
    compe: bank.compe ?? entrada?.compe ?? undefined,
    ispb: bank.ispb ?? entrada?.ispb,
  }
}

function converterDaLib(inst: Institution): InstituicaoResolvida {
  const nome = inst.displayName || inst.shortName || inst.name
  return {
    id: inst.compe ? `compe:${inst.compe}` : `ispb:${inst.ispb}`,
    nome,
    cor: COR_PADRAO_INSTITUICAO,
    logoUrl: obterLogoDaLib(inst),
    categoria: "banco",
    compe: inst.compe ?? undefined,
    ispb: inst.ispb,
  }
}

function encontrarCuradoPorValor(valorNormalizado: string): BankOption | undefined {
  return BANKS.find((b) => {
    if (normalizar(b.value) === valorNormalizado) return true
    if (normalizar(b.label) === valorNormalizado) return true
    if (b.compe && normalizar(b.compe) === valorNormalizado) return true
    if (b.ispb && normalizar(b.ispb) === valorNormalizado) return true
    if (b.aliases?.some((a) => normalizar(a) === valorNormalizado)) return true
    return false
  })
}

function encontrarNaLibPorValor(valorNormalizado: string): Institution | undefined {
  if (valorNormalizado.startsWith("compe:")) {
    const code = valorNormalizado.slice(6)
    const porCompe = byCompe(code)
    if (porCompe) return porCompe
  }
  if (valorNormalizado.startsWith("ispb:")) {
    const ispb = valorNormalizado.slice(5)
    const porIspb = byIspb(ispb)
    if (porIspb) return porIspb
  }
  if (/^\d{1,4}$/.test(valorNormalizado)) {
    const porCompe = byCompe(valorNormalizado)
    if (porCompe) return porCompe
  }
  if (/^\d{8}$/.test(valorNormalizado)) {
    const porIspb = byIspb(valorNormalizado)
    if (porIspb) return porIspb
  }

  return allInstitutions().find((inst) => {
    const candidatos = [inst.displayName, inst.shortName, inst.name]
      .filter(Boolean)
      .map((c) => normalizar(c as string))
    return candidatos.includes(valorNormalizado)
  })
}

function detectarPorNomeDaConta(nomeConta: string): InstituicaoResolvida | null {
  const normNome = normalizar(nomeConta)
  if (!normNome) return null

  // Verifica primeiro termos compostos/mais específicos em BANKS
  const candidatos: { bank: BankOption; peso: number }[] = []
  for (const bank of BANKS) {
    const termos = [bank.label, bank.value, ...(bank.aliases ?? [])]
      .map(normalizar)
      .filter((t) => t.length >= 2)

    for (const termo of termos) {
      if (contemPalavra(normNome, termo)) {
        candidatos.push({ bank, peso: termo.length })
      }
    }
  }

  if (candidatos.length > 0) {
    candidatos.sort((a, b) => b.peso - a.peso)
    return converterCurado(candidatos[0].bank)
  }

  // Fallback para bancos com displayName no dataset oficial
  const daLib = allInstitutions().find((inst) => {
    if (!inst.displayName || inst.displayName.length < 3) return false
    return contemPalavra(normNome, normalizar(inst.displayName))
  })
  if (daLib) {
    return converterDaLib(daLib)
  }

  // Padrão para vale alimentação/refeição sem marca explícita
  if (
    contemPalavra(normNome, "vale alimentacao") ||
    contemPalavra(normNome, "vale refeicao") ||
    contemPalavra(normNome, "alimentacao") ||
    contemPalavra(normNome, "refeicao")
  ) {
    return {
      id: "beneficio-generico",
      nome: "Benefícios",
      cor: "#10B981",
      corSecundaria: "#047857",
      logoUrl: null,
      categoria: "beneficio",
    }
  }

  return null
}

/**
 * Resolve uma instituição a partir do campo salvo (`institution`) ou, em
 * fallback automático, pelo nome da conta (para contas antigas sem vínculo).
 */
export function resolverInstituicao(
  institution?: string | null,
  nomeConta?: string | null
): InstituicaoResolvida | null {
  const raw = institution?.trim()
  const norm = raw ? normalizar(raw) : ""

  if (norm && norm !== "other" && norm !== "pessoal" && norm !== "none") {
    const curado = encontrarCuradoPorValor(norm)
    if (curado) return converterCurado(curado)

    const daLib = encontrarNaLibPorValor(norm)
    if (daLib) {
      // Se o ISPB da lib bater com algum item curado, aproveita as cores curadas
      const curadoPorIspb = BANKS.find((b) => b.ispb && b.ispb === daLib.ispb)
      return curadoPorIspb ? converterCurado(curadoPorIspb) : converterDaLib(daLib)
    }

    return {
      id: raw!,
      nome: raw!,
      cor: COR_PADRAO_INSTITUICAO,
      logoUrl: null,
      categoria: "banco",
    }
  }

  if (nomeConta) {
    return detectarPorNomeDaConta(nomeConta)
  }

  return null
}

/**
 * Busca unificada em instituições curadas (com cores/benefícios) e no catálogo
 * completo do `logos-bancos-br` (COMPE/ISPB/Open Finance).
 */
export function buscarInstituicoes(termo: string, limite = 40): InstituicaoResolvida[] {
  const q = normalizar(termo)
  const resultados: InstituicaoResolvida[] = []
  const ispbsVistos = new Set<string>()
  const nomesVistos = new Set<string>()

  const registrar = (item: InstituicaoResolvida) => {
    const nomeNorm = normalizar(item.nome)
    if (item.ispb && ispbsVistos.has(item.ispb)) return
    if (nomesVistos.has(nomeNorm)) return
    if (item.ispb) ispbsVistos.add(item.ispb)
    nomesVistos.add(nomeNorm)
    resultados.push(item)
  }

  // 1. Curadoria principal (sempre priorizada)
  for (const bank of BANKS) {
    if (!q) {
      registrar(converterCurado(bank))
      continue
    }
    const alvo = normalizar(
      `${bank.label} ${bank.value} ${bank.compe ?? ""} ${(bank.aliases ?? []).join(" ")}`
    )
    if (alvo.includes(q)) {
      registrar(converterCurado(bank))
    }
  }

  // 2. Catálogo completo BCB / Open Finance quando há busca ou espaço
  if (resultados.length < limite) {
    const todas = allInstitutions()
    for (const inst of todas) {
      if (resultados.length >= limite) break
      if (!inst.logo && !q) continue
      const nome = inst.displayName || inst.shortName || inst.name
      const alvo = normalizar(`${nome} ${inst.shortName} ${inst.compe ?? ""} ${inst.ispb}`)
      if (!q || alvo.includes(q)) {
        // Prioriza entradas que tenham displayName ou logo quando sem busca específica
        if (!q && !inst.displayName) continue
        registrar(converterDaLib(inst))
      }
    }
  }

  return resultados.slice(0, limite)
}
