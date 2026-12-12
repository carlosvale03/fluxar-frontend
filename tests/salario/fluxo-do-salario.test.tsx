import { render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { FluxoDoSalario } from "@/components/salario/FluxoDoSalario"

// PMES-57: o fluxo das entradas para os potes, com fitas proporcionais e o
// rótulo para leitor de tela. PMES-58: abaixo de 768px, a barra de 100%.
// PMES-62: com movimento reduzido, nada animado.

// Independent Test do PMES-62: R$ 4.437,00 de Bolsa IC e Vale nos Seis potes
const ENTRADAS = [
  { id: "e-bolsa", description: "Bolsa IC", amount: "4000.00" },
  { id: "e-vale", description: "Vale alimentação", amount: "437.00" },
]
const POTES = [
  { id: "p-nec", name: "Necessidades", amount: "2440.35" },
  { id: "p-lib", name: "Liberdade financeira", amount: "443.70" },
  { id: "p-pou", name: "Poupança para gastos futuros", amount: "443.70" },
  { id: "p-edu", name: "Educação", amount: "443.70" },
  { id: "p-div", name: "Diversão", amount: "443.70" },
  { id: "p-doa", name: "Doações", amount: "221.85" },
]

// O jsdom não tem matchMedia: cada teste diz quais consultas valem
function comMidia(...valem: string[]) {
  window.matchMedia = ((consulta: string) => ({
    matches: valem.includes(consulta),
    media: consulta,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

afterEach(() => {
  // @ts-expect-error: volta ao jsdom sem matchMedia
  delete window.matchMedia
})

// O Intl separa "R$" do valor com espaço sem quebra
const semNbsp = (texto: string | null) => (texto ?? "").replace(/ /g, " ")

const mostrar = () => render(<FluxoDoSalario total="4437.00" entradas={ENTRADAS} potes={POTES} />)

describe("Fluxo do salário", () => {
  it("o rótulo para leitor de tela lista as duas entradas e os seis potes em reais", () => {
    mostrar()

    expect(semNbsp(screen.getByRole("img").getAttribute("aria-label"))).toBe(
      "O salário de R$ 4.437,00 vem de Bolsa IC R$ 4.000,00, Vale alimentação R$ 437,00 " +
        "e se divide em Necessidades R$ 2.440,35, Liberdade financeira R$ 443,70, " +
        "Poupança para gastos futuros R$ 443,70, Educação R$ 443,70, Diversão R$ 443,70, Doações R$ 221,85.",
    )
  })

  it("cada pote aparece com o nome e o valor, na ordem do plano", () => {
    const { container } = mostrar()

    const linhas = Array.from(container.querySelectorAll("li")).map((li) => semNbsp(li.textContent))
    expect(linhas).toEqual([
      "NecessidadesR$ 2.440,35",
      "Liberdade financeiraR$ 443,70",
      "Poupança para gastos futurosR$ 443,70",
      "EducaçãoR$ 443,70",
      "DiversãoR$ 443,70",
      "DoaçõesR$ 221,85",
    ])
    expect(screen.getByText("Bolsa IC")).toBeInTheDocument()
    expect(screen.getByText("Vale alimentação")).toBeInTheDocument()
  })

  it("a fita maior é a do pote de maior valor, e as iguais têm a mesma largura", () => {
    const { container } = mostrar()

    const larguras: Record<string, number> = Object.fromEntries(
      Array.from(container.querySelectorAll("[data-fita]")).map((f) => [f.getAttribute("data-fita")!, Number(f.getAttribute("data-largura"))]),
    )
    const maior = Object.entries(larguras).sort((a, b) => b[1] - a[1])[0][0]
    expect(maior).toBe("p-nec")
    expect(larguras["p-lib"]).toBe(larguras["p-div"])
    expect(larguras["p-doa"]).toBeLessThan(larguras["p-div"])
  })

  it("o que sobra do total fora dos potes aparece como Livre", () => {
    render(<FluxoDoSalario total="5000.00" entradas={[{ id: "e", description: "Emprego", amount: "5000.00" }]} potes={POTES} />)

    expect(semNbsp(screen.getByRole("img").getAttribute("aria-label"))).toContain("Doações R$ 221,85, Livre R$ 563,00.")
  })

  it("abaixo de 768px, mostra a barra de 100% com os mesmos potes e valores", () => {
    comMidia("(max-width: 767.98px)")
    const { container } = mostrar()

    expect(container.querySelector("svg")).not.toBeInTheDocument()
    expect(screen.getByRole("img", { name: /^Divisão do salário:/ })).toHaveAccessibleName(
      "Divisão do salário: Necessidades 55%, Liberdade financeira 10%, Poupança para gastos futuros 10%, Educação 10%, Diversão 10%, Doações 5%",
    )
    const grupo = screen.getByRole("group")
    expect(within(grupo).getAllByRole("listitem").map((li) => semNbsp(li.textContent))).toEqual([
      "NecessidadesR$ 2.440,35",
      "Liberdade financeiraR$ 443,70",
      "Poupança para gastos futurosR$ 443,70",
      "EducaçãoR$ 443,70",
      "DiversãoR$ 443,70",
      "DoaçõesR$ 221,85",
    ])
  })

  it("desenha da esquerda para a direita, e com movimento reduzido nenhuma classe de animação é aplicada", () => {
    const { container, unmount } = mostrar()
    expect(container.querySelector("svg")).toHaveClass("animate-az-draw")
    unmount()

    comMidia("(prefers-reduced-motion: reduce)")
    const reduzido = mostrar()
    expect(reduzido.container.querySelectorAll('[class*="animate-"]')).toHaveLength(0)
  })

  // AD-066: as entradas "Dividir" passam pelas regras; as "Tudo para" vão direto ao pote
  const COM_VALE = [ENTRADAS[0], { ...ENTRADAS[1], destino: { id: "p-nec", name: "Necessidades" } }]

  it('a entrada "Tudo para" vai direto ao pote, numa fita própria, e a "Dividir" passa pelas regras', () => {
    const { container } = render(<FluxoDoSalario total="4437.00" entradas={COM_VALE} potes={POTES} />)

    expect(semNbsp(screen.getByRole("img").getAttribute("aria-label"))).toContain(
      "vem de Bolsa IC R$ 4.000,00, Vale alimentação R$ 437,00 direto para Necessidades e se divide em",
    )
    expect(container.querySelector('[data-direta="e-vale"]')).toBeInTheDocument()
    expect(container.querySelector('[data-direta="e-bolsa"]')).not.toBeInTheDocument()
    expect(screen.getByText("Tudo para Necessidades")).toBeInTheDocument()
    expect(screen.getByText("Dividir")).toBeInTheDocument()
  })

  it('no celular, diz para onde vai a entrada "Tudo para"', () => {
    comMidia("(max-width: 767.98px)")
    render(<FluxoDoSalario total="4437.00" entradas={COM_VALE} potes={POTES} />)

    expect(screen.getByText(/Vale alimentação vai toda para Necessidades\./)).toHaveTextContent(
      "As outras entradas se dividem pelas regras do plano.",
    )
  })
})
