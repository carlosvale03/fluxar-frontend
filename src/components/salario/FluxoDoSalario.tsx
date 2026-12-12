"use client"

import { BarraDaDivisao, COR_DO_LIVRE, PontoDaCor, corDaParte, varDaParte } from "@/components/salario/BarraDaDivisao"
import { textoDoDestino } from "@/components/salario/DestinoDaEntrada"
import { useMovimentoReduzido, useTelaEstreita } from "@/hooks/use-midia"
import { deCentavos, formatarMoeda, paraCentavos } from "@/lib/dinheiro"
import type { BarraDaDivisao as Barra } from "@/lib/salario"
import { cn } from "@/lib/utils"

interface FluxoDoSalarioProps {
  // O total do mês
  total: string
  // As entradas que formam o total; sem elas (valor esperado), o total entra
  // como uma origem só. AD-066: `destino` é o pote da entrada "Tudo para";
  // sem ele, a entrada é dividida pelas regras
  entradas: { id: string; description: string; amount: string; destino?: { id: string; name: string } | null }[]
  // Os potes do plano, na ordem, com o valor de cada um no mês
  potes: { id: string; name: string; amount: string | null }[]
}

interface Destino {
  chave: string
  nome: string
  centavos: number
  // A posição do pote no plano (a cor); null é o livre
  indice: number | null
}

interface Origem {
  chave: string
  nome: string
  centavos: number
  // AD-066: a posição do pote da entrada "Tudo para"; null passa pelas regras
  direto: number | null
}

// Alturas em px: a soma das faixas, o mínimo de cada linha e o espaço entre elas
const ALTURA_DAS_FAIXAS = 200
const LINHA_DA_ENTRADA = 60
const LINHA_DO_POTE = 36
const ESPACO_DA_ENTRADA = 8
const ESPACO_DO_POTE = 6
// O coletor fica em 40% da largura das fitas (viewBox de 100 de largura)
const COLETOR = 40
const LARGURA_DO_COLETOR = 2

interface Linha {
  topo: number
  altura: number
  // A faixa dentro da linha, centrada
  faixa: number
  topoDaFaixa: number
}

// Empilha as linhas de cima para baixo, centradas na altura do desenho
function empilhar(faixas: number[], minimo: number, espaco: number, altura: number): Linha[] {
  const alturas = faixas.map((f) => Math.max(f, minimo))
  const usada = alturas.reduce((s, a) => s + a, 0) + espaco * Math.max(faixas.length - 1, 0)
  let topo = (altura - usada) / 2
  return faixas.map((faixa, i) => {
    const linha = { topo, altura: alturas[i], faixa, topoDaFaixa: topo + (alturas[i] - faixa) / 2 }
    topo += alturas[i] + espaco
    return linha
  })
}

// Uma fita de (x0, a0..a0+h0) até (x1, b0..b0+h1), com curvas suaves
function fita(x0: number, a0: number, h0: number, x1: number, b0: number, h1: number): string {
  const meio = (x0 + x1) / 2
  return [
    `M${x0} ${a0}`,
    `C${meio} ${a0} ${meio} ${b0} ${x1} ${b0}`,
    `L${x1} ${b0 + h1}`,
    `C${meio} ${b0 + h1} ${meio} ${a0 + h0} ${x0} ${a0 + h0}`,
    "Z",
  ].join(" ")
}

// PMES-58: no celular, a barra de 100% da divisão com os mesmos potes
function barraDosPotes(destinos: Destino[], base: number): Barra {
  let restante = 10000
  const fatias = destinos
    .filter((d) => d.indice !== null)
    .map((d) => {
      const centesimos = Math.min(Math.round((d.centavos * 10000) / base), restante)
      restante -= centesimos
      return { nome: d.nome, indice: d.indice!, centesimos, centavos: d.centavos, reduzida: false }
    })
  const livre = destinos.find((d) => d.indice === null)
  return {
    fatias,
    livre: livre ? restante : 0,
    livreEmCentavos: livre?.centavos ?? 0,
    somaDosPercentuais: 0,
    somaDosFixos: 0,
    fixasForaDaBarra: 0,
  }
}

// PMES-57, PMES-58 e PMES-62 (o "Fluxo do dinheiro" do DESIGN.md): as
// entradas à esquerda, ligadas por fitas de largura proporcional ao valor a
// cada pote, à direita, na cor do pote, com o nome e o valor. AD-066: as
// entradas "Dividir" passam pelo coletor (as regras do plano), e as "Tudo
// para" vão direto ao pote delas, numa fita própria. O desenho entra da
// esquerda para a direita (motion-draw). Abaixo de 768px, vira a barra de
// 100% da divisão, com o destino das entradas "Tudo para" abaixo.
export function FluxoDoSalario({ total, entradas, potes }: FluxoDoSalarioProps) {
  const reduzido = useMovimentoReduzido()
  const estreita = useTelaEstreita()

  const totalEmCentavos = Math.max(paraCentavos(total), 0)
  const lista = entradas.length ? entradas : [{ id: "esperado", description: "Valor esperado", amount: total, destino: null }]
  const origens: Origem[] = lista.map((e) => {
    const direto = e.destino ? potes.findIndex((p) => p.id === e.destino!.id) : -1
    return { chave: e.id, nome: e.description, centavos: Math.max(paraCentavos(e.amount), 0), direto: direto >= 0 ? direto : null }
  })
  const destinos: Destino[] = potes.map((p, indice) => ({
    chave: p.id,
    nome: p.name,
    centavos: Math.max(paraCentavos(p.amount), 0),
    indice,
  }))
  const diretas = origens.filter((o) => o.direto !== null)
  const somaDosPotes = destinos.reduce((s, d) => s + d.centavos, 0)
  // O que sobra do total fora dos potes
  if (totalEmCentavos > somaDosPotes) {
    destinos.push({ chave: "livre", nome: "Livre", centavos: totalEmCentavos - somaDosPotes, indice: null })
  }

  const base = Math.max(totalEmCentavos, somaDosPotes, 1)
  const paraOPote = (o: Origem) => (o.direto !== null ? ` direto para ${potes[o.direto].name}` : "")
  const rotulo = [
    `O salário de ${formatarMoeda(total)} vem de ${origens.map((o) => `${o.nome} ${formatarMoeda(deCentavos(o.centavos))}${paraOPote(o)}`).join(", ")}`,
    `e se divide em ${destinos.map((d) => `${d.nome} ${formatarMoeda(deCentavos(d.centavos))}`).join(", ")}.`,
  ].join(" ")

  if (estreita) {
    return (
      <div role="group" aria-label={rotulo} className="space-y-3">
        <BarraDaDivisao barra={barraDosPotes(destinos, base)} />
        <ul className="space-y-1.5 text-sm">
          {destinos.map((d) => (
            <li key={d.chave} className="flex items-center gap-2">
              <PontoDaCor className={d.indice === null ? COR_DO_LIVRE : corDaParte(d.indice)} />
              <span className="min-w-0 flex-1 truncate">{d.nome}</span>
              <span className="value-m text-fg-secondary">{formatarMoeda(deCentavos(d.centavos))}</span>
            </li>
          ))}
        </ul>
        {diretas.length > 0 && (
          <p className="text-[13px] text-fg-secondary">
            {diretas.map((o) => `${o.nome} vai toda para ${potes[o.direto!].name}`).join(". ")}.
            {" "}As outras entradas se dividem pelas regras do plano.
          </p>
        )}
      </div>
    )
  }

  const faixa = (centavos: number) => Math.max((ALTURA_DAS_FAIXAS * centavos) / base, 3)
  const faixasDasOrigens = origens.map((o) => faixa(o.centavos))
  const faixasDosDestinos = destinos.map((d) => faixa(d.centavos))
  const alturaDasOrigens =
    faixasDasOrigens.reduce((s, f) => s + Math.max(f, LINHA_DA_ENTRADA), 0) + ESPACO_DA_ENTRADA * (origens.length - 1)
  const alturaDosDestinos =
    faixasDosDestinos.reduce((s, f) => s + Math.max(f, LINHA_DO_POTE), 0) + ESPACO_DO_POTE * (destinos.length - 1)
  const altura = Math.max(alturaDasOrigens, alturaDosDestinos, ALTURA_DAS_FAIXAS)

  const linhasDasOrigens = empilhar(faixasDasOrigens, LINHA_DA_ENTRADA, ESPACO_DA_ENTRADA, altura)
  const linhasDosDestinos = empilhar(faixasDosDestinos, LINHA_DO_POTE, ESPACO_DO_POTE, altura)

  // AD-066: a faixa de cada pote começa pelas entradas "Tudo para" ele, uma
  // depois da outra, e o resto vem do coletor
  const diretoEm = destinos.map((d, i) => {
    let topo = linhasDosDestinos[i].topoDaFaixa
    return origens.map((o) => {
      if (o.direto !== d.indice || d.indice === null || d.centavos === 0) return null
      const altura = (faixasDosDestinos[i] * Math.min(o.centavos, d.centavos)) / d.centavos
      const trecho = { topo, altura }
      topo += altura
      return trecho
    })
  })
  const doColetor = destinos.map((_, i) =>
    Math.max(faixasDosDestinos[i] - diretoEm[i].reduce((s, t) => s + (t?.altura ?? 0), 0), 0),
  )

  // O coletor recebe as entradas "Dividir" empilhadas e solta o resto de cada pote
  const faixasDivididas = origens.map((o, i) => (o.direto === null ? faixasDasOrigens[i] : 0))
  const somaEsquerda = faixasDivididas.reduce((s, f) => s + f, 0)
  const somaDireita = doColetor.reduce((s, f) => s + f, 0)
  const entrada = (altura - somaEsquerda) / 2
  const saida = (altura - somaDireita) / 2
  const topoDoColetor = Math.min(entrada, saida)
  // Onde cada fita chega e sai do coletor, uma depois da outra
  const noColetor = (inicio: number, faixas: number[]) =>
    faixas.map((_, i) => inicio + faixas.slice(0, i).reduce((s, f) => s + f, 0))
  const chegadas = noColetor(entrada, faixasDivididas)
  const saidas = noColetor(saida, doColetor)
  const alturaDoColetor = Math.max(somaEsquerda, somaDireita)

  const corDoDestino = (d: Destino) => (d.indice === null ? "var(--az-serie-outros)" : varDaParte(d.indice))

  return (
    <div
      role="img"
      aria-label={rotulo}
      className="grid grid-cols-[minmax(110px,170px)_minmax(80px,1fr)_minmax(190px,280px)]"
      style={{ height: altura }}
    >
      {/* Entradas */}
      <div aria-hidden className="relative">
        {origens.map((o, i) => (
          <div
            key={o.chave}
            className="absolute inset-x-0 flex flex-col justify-center rounded-md bg-elevated px-3"
            style={{ top: linhasDasOrigens[i].topo, height: linhasDasOrigens[i].altura }}
          >
            <span className="truncate text-[13px] font-semibold">{o.nome}</span>
            <span className="font-mono text-[13px] tabular-nums text-fg-secondary">{formatarMoeda(deCentavos(o.centavos))}</span>
            <span className="truncate text-[13px] text-fg-secondary">
              {o.direto !== null ? textoDoDestino(potes[o.direto]) : "Dividir"}
            </span>
          </div>
        ))}
      </div>

      {/* Fitas: das entradas ao coletor e do coletor a cada pote */}
      <svg
        aria-hidden
        viewBox={`0 0 100 ${altura}`}
        preserveAspectRatio="none"
        // A altura fixa impede o SVG de crescer pela proporção do viewBox
        style={{ height: altura }}
        className={cn("w-full overflow-visible", !reduzido && "animate-az-draw")}
      >
        {origens.map((o, i) => {
          const linha = linhasDasOrigens[i]
          if (o.direto !== null) {
            // AD-066: a entrada "Tudo para" vai direto ao pote, sem passar pelas regras
            const alvo = destinos.findIndex((d) => d.indice === o.direto)
            const trecho = alvo >= 0 ? diretoEm[alvo][i] : null
            if (!trecho) return null
            const d = fita(0, linha.topoDaFaixa, linha.faixa, 100, trecho.topo, trecho.altura)
            return <path key={o.chave} d={d} data-direta={o.chave} style={{ fill: varDaParte(o.direto) }} fillOpacity={0.3} />
          }
          const d = fita(0, linha.topoDaFaixa, linha.faixa, COLETOR, chegadas[i], linha.faixa)
          return <path key={o.chave} d={d} style={{ fill: "var(--az-info)" }} fillOpacity={0.18} />
        })}
        <rect
          x={COLETOR}
          y={topoDoColetor}
          width={LARGURA_DO_COLETOR}
          height={alturaDoColetor}
          className="fill-fg-secondary"
        />
        {destinos.map((destino, i) => {
          const linha = linhasDosDestinos[i]
          const direto = linha.faixa - doColetor[i]
          if (doColetor[i] <= 0) return null
          const d = fita(COLETOR + LARGURA_DO_COLETOR, saidas[i], doColetor[i], 100, linha.topoDaFaixa + direto, doColetor[i])
          return (
            <path
              key={destino.chave}
              d={d}
              data-fita={destino.chave}
              data-largura={linha.faixa.toFixed(2)}
              style={{ fill: corDoDestino(destino) }}
              fillOpacity={0.3}
            />
          )
        })}
      </svg>

      {/* Potes: a barra fina de chegada, o nome e o valor */}
      <ul aria-hidden className={cn("relative", !reduzido && "animate-in fade-in duration-700")}>
        {destinos.map((destino, i) => {
          const linha = linhasDosDestinos[i]
          return (
            <li
              key={destino.chave}
              className="absolute inset-x-0 flex items-center gap-3"
              style={{ top: linha.topo, height: linha.altura }}
            >
              <span className="relative h-full w-1.5 shrink-0">
                <span
                  className={cn(
                    "absolute inset-x-0 rounded-full",
                    destino.indice === null ? COR_DO_LIVRE : corDaParte(destino.indice),
                  )}
                  style={{ top: linha.topoDaFaixa - linha.topo, height: linha.faixa }}
                />
              </span>
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{destino.nome}</span>
              <span className="font-mono text-[13px] tabular-nums text-fg-secondary">
                {formatarMoeda(deCentavos(destino.centavos))}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
