import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ForaDosPotes } from "@/components/salario/ForaDosPotes"
import type { SemParteDoMes } from "@/types/salario"

import { categoriaDoMes } from "./dados"

// PMES-32 (com PLANO-23): as categorias "Fora dos potes" com previsto num
// grupo recolhido depois dos potes, com o total e sem livre

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))

const POTES = [
  { id: "p-nec", name: "Necessidades" },
  { id: "p-div", name: "Diversão" },
]
const NOVEMBRO = { year: 2026, month: 11 }

const PET = categoriaDoMes({ category: "cat-pet", category_name: "Pet", part: null, average: "150.00", forecast: "150.00" })
const VIAGEM = categoriaDoMes({
  category: "cat-viagem",
  category_name: "Viagem",
  part: null,
  average: "0.00",
  forecast_origin: "sem_media",
  forecast: "0.00",
})

const GRUPO: SemParteDoMes = { forecast_total: "150.00", spent: null, deviation: null, categories: [PET], without_forecast: [VIAGEM] }

const props = { potes: POTES, mes: NOVEMBRO, editavel: true, onPlano: vi.fn(), onMovida: vi.fn() }

const grupo = () => screen.getByRole("region", { name: "Fora dos potes" })
const cabecalho = () => within(grupo()).getByRole("button", { name: /Fora dos potes/ })

beforeEach(() => vi.clearAllMocks())

describe("Grupo Fora dos potes", () => {
  it("vem recolhido, com o total previsto e sem livre", () => {
    render(<ForaDosPotes grupo={GRUPO} {...props} />)

    expect(cabecalho()).toHaveAttribute("aria-expanded", "false")
    expect(cabecalho()).toHaveTextContent("1 categoria")
    expect(cabecalho()).toHaveTextContent("Total previsto R$ 150,00")
    expect(grupo()).not.toHaveTextContent("Livre")
    expect(within(grupo()).queryByRole("listitem")).not.toBeInTheDocument()
  })

  it("abrir mostra as categorias com previsto, e as sem previsto ficam à mão", async () => {
    render(<ForaDosPotes grupo={GRUPO} {...props} />)

    await userEvent.click(cabecalho())
    expect(cabecalho()).toHaveAttribute("aria-expanded", "true")
    const lista = within(grupo()).getByRole("list", { name: "Categorias fora dos potes" })
    expect(within(lista).getAllByRole("listitem").map((li) => li.getAttribute("aria-label"))).toEqual(["Pet"])
    expect(within(lista).getByLabelText("Previsto de Pet")).toBeInTheDocument()

    await userEvent.click(within(grupo()).getByRole("button", { name: "Mais 1 sem previsto" }))
    expect(within(grupo()).getByRole("listitem", { name: "Viagem" })).toBeInTheDocument()

    await userEvent.click(cabecalho())
    expect(within(grupo()).queryByRole("listitem")).not.toBeInTheDocument()
  })

  it("no mês atual, mostra o realizado do grupo", () => {
    render(<ForaDosPotes grupo={{ ...GRUPO, spent: "90.00" }} {...props} />)

    expect(grupo()).toHaveTextContent("Realizado R$ 90,00")
  })

  it("sem categorias com previsto, o grupo não aparece", () => {
    const { container } = render(
      <ForaDosPotes grupo={{ ...GRUPO, forecast_total: "0.00", categories: [] }} {...props} />,
    )

    expect(screen.queryByRole("region", { name: "Fora dos potes" })).not.toBeInTheDocument()
    expect(container).toBeEmptyDOMElement()
  })
})
