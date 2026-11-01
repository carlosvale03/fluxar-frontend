import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ParteDoMes, SemParte } from "@/components/salario/ParteDoMes"
import type { ParteDoPlanoDoMes, SemParteDoMes } from "@/types/salario"

import { categoriaDoMes } from "./dados"

// PLANO-14: valor, previsto e livre da parte. PLANO-22: o excesso. PLANO-23:
// o grupo "Sem parte". PLANO-33 e PLANO-34: realizado e desvio da parte.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const PARTES = [
  { id: "p-nec", name: "Necessidades" },
  { id: "p-div", name: "Diversão" },
]
const NOVEMBRO = { year: 2026, month: 11 }

function parteDoMes(trocas: Partial<ParteDoPlanoDoMes> = {}): ParteDoPlanoDoMes {
  return {
    id: "p-nec",
    name: "Necessidades",
    amount: "2200.00",
    forecast_total: "400.00",
    free: "1800.00",
    // O backend manda "0.00" quando a parte não passa do valor
    excess: "0.00",
    spent: null,
    deviation: null,
    categories: [categoriaDoMes({ part: "p-nec" })],
    ...trocas,
  }
}

const props = { partes: PARTES, mes: NOVEMBRO, editavel: true, onPlano: vi.fn(), onMovida: vi.fn() }

const linha = (regiao: HTMLElement, rotulo: string) => within(regiao).getByText(rotulo).parentElement!

beforeEach(() => vi.clearAllMocks())

describe("Cartão da parte no plano do mês", () => {
  it("mostra o valor da parte, a soma dos previstos, o livre e as categorias", () => {
    render(<ParteDoMes parte={parteDoMes()} {...props} />)

    const parte = screen.getByRole("region", { name: "Necessidades" })
    expect(linha(parte, "Valor da parte")).toHaveTextContent("R$ 2.200,00")
    expect(linha(parte, "Previsto")).toHaveTextContent("R$ 400,00")
    expect(linha(parte, "Livre")).toHaveTextContent("R$ 1.800,00")
    const categorias = within(parte).getByRole("list", { name: "Categorias de Necessidades" })
    expect(within(categorias).getByRole("listitem", { name: "Mercado" })).toHaveTextContent("Mercado")
    expect(within(parte).queryByRole("alert")).not.toBeInTheDocument()
    expect(parte).not.toHaveTextContent("O previsto passa desta parte")
  })

  it("com o previsto R$ 120,00 acima da parte, mostra o excesso e o que fazer", () => {
    render(
      <ParteDoMes
        parte={parteDoMes({ amount: "1000.00", forecast_total: "1120.00", free: "-120.00", excess: "120.00" })}
        {...props}
      />,
    )

    const parte = screen.getByRole("region", { name: "Necessidades" })
    expect(within(parte).getByRole("alert")).toHaveTextContent(
      "O previsto passa desta parte em R$ 120,00. Mova categorias ou reduza previstos.",
    )
    expect(linha(parte, "Livre")).toHaveTextContent("-R$ 120,00")
  })

  it("no mês atual mostra a soma do realizado e o desvio da parte", () => {
    render(<ParteDoMes parte={parteDoMes({ spent: "460.00", deviation: 15, categories: [] })} {...props} />)

    const parte = screen.getByRole("region", { name: "Necessidades" })
    expect(linha(parte, "Realizado")).toHaveTextContent("R$ 460,00")
    expect(parte).toHaveTextContent("Desvio de 15%")
  })

  it("a parte com previsto zero mostra o realizado sem percentual de desvio", () => {
    render(
      <ParteDoMes
        parte={parteDoMes({ forecast_total: "0.00", free: "2200.00", spent: "35.00", deviation: null, categories: [] })}
        {...props}
      />,
    )

    const parte = screen.getByRole("region", { name: "Necessidades" })
    expect(linha(parte, "Realizado")).toHaveTextContent("R$ 35,00")
    expect(parte).not.toHaveTextContent("Desvio de")
    expect(parte).not.toHaveTextContent("%")
  })
})

describe("Grupo Sem parte", () => {
  const semParte: SemParteDoMes = {
    forecast_total: "150.00",
    spent: null,
    deviation: null,
    categories: [
      categoriaDoMes({ category: "cat-pet", category_name: "Pet", part: null, average: "150.00", forecast: "150.00" }),
    ],
    without_forecast: [
      categoriaDoMes({ category: "cat-viagem", category_name: "Viagem", part: null, average: "0.00", forecast_origin: "sem_media", forecast: "0.00" }),
    ],
  }

  it("mostra o total das categorias com previsto, sem livre", async () => {
    render(<SemParte grupo={semParte} {...props} />)

    const grupo = screen.getByRole("region", { name: "Sem parte" })
    expect(linha(grupo, "Total previsto")).toHaveTextContent("R$ 150,00")
    expect(within(grupo).queryByText("Livre")).not.toBeInTheDocument()
    const categorias = within(grupo).getByRole("list", { name: "Categorias sem parte" })
    expect(within(categorias).getAllByRole("listitem", { name: /.+/ }).map((li) => li.getAttribute("aria-label"))).toEqual(["Pet"])

    // As categorias sem previsto ficam à mão para ganhar uma parte
    await userEvent.click(within(grupo).getByRole("button", { name: "Mostrar as categorias sem previsto (1)" }))
    expect(within(grupo).getByRole("listitem", { name: "Viagem" })).toBeInTheDocument()
  })

  it("só com categorias sem previsto, o grupo aparece para elas ganharem uma parte", async () => {
    render(<SemParte grupo={{ ...semParte, forecast_total: "0.00", categories: [] }} {...props} />)

    const grupo = screen.getByRole("region", { name: "Sem parte" })
    expect(linha(grupo, "Total previsto")).toHaveTextContent("R$ 0,00")
    await userEvent.click(within(grupo).getByRole("button", { name: "Mostrar as categorias sem previsto (1)" }))
    expect(within(grupo).getByRole("listitem", { name: "Viagem" })).toBeInTheDocument()
  })
})
