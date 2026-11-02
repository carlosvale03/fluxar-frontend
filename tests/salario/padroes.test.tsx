import { render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PadroesDeGasto } from "@/components/salario/PadroesDeGasto"
import { api } from "@/services/apiClient"
import type { PadroesDeGasto as Padroes } from "@/types/salario"

import { resposta } from "./dados"

// PMES-54: o painel só consulta a média, os 3 meses e o pote de cada
// categoria; sem pote, "A distribuir" ou "Fora dos potes". PMES-55: nada de
// gravar, editar ou recusar padrão.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const get = vi.mocked(api.get)

const NOVEMBRO = { year: 2026, month: 11 }

// O exemplo da spec: R$ 300, R$ 0 e R$ 401 de agosto a outubro dão R$ 234
const CONSULTA: Padroes = {
  months: [
    { year: 2026, month: 8 },
    { year: 2026, month: 9 },
    { year: 2026, month: 10 },
  ],
  categories: [
    {
      category: "cat-mercado",
      category_name: "Mercado",
      part: { id: "p-nec", name: "Necessidades" },
      outside: false,
      average: "234.00",
      months: [
        { year: 2026, month: 8, spent: "300.00" },
        { year: 2026, month: 9, spent: "0.00" },
        { year: 2026, month: 10, spent: "401.00" },
      ],
    },
    {
      category: "cat-lanche",
      category_name: "Lanche",
      part: null,
      outside: false,
      average: "56.00",
      months: [
        { year: 2026, month: 8, spent: "50.00" },
        { year: 2026, month: 9, spent: "60.00" },
        { year: 2026, month: 10, spent: "58.00" },
      ],
    },
    {
      category: "cat-pet",
      category_name: "Pet",
      part: null,
      outside: true,
      average: "150.00",
      months: [
        { year: 2026, month: 8, spent: "150.00" },
        { year: 2026, month: 9, spent: "150.00" },
        { year: 2026, month: 10, spent: "150.00" },
      ],
    },
  ],
}

function abrir() {
  render(<PadroesDeGasto aberto onOpenChange={vi.fn()} mes={NOVEMBRO} />)
}

beforeEach(() => {
  vi.clearAllMocks()
  get.mockImplementation((() => resposta(CONSULTA)) as typeof api.get)
})

describe("Padrões de gasto", () => {
  it("pede a consulta do mês planejado", async () => {
    abrir()

    await screen.findByRole("list", { name: "Médias por categoria" })
    expect(get).toHaveBeenCalledWith("/salary/spending-patterns/", { params: { year: 2026, month: 11 } })
  })

  it("mostra a média, o gasto de cada mês e o pote da categoria", async () => {
    abrir()

    const mercado = within(await screen.findByRole("list", { name: "Médias por categoria" })).getByRole("listitem", {
      name: "Mercado",
    })
    expect(mercado.textContent?.replace(/\s/g, " ")).toContain("Média do mês R$ 234,00")
    expect(mercado).toHaveTextContent("Necessidades")
    const meses = within(mercado).getByRole("list", { name: "Meses de Mercado" })
    expect(within(meses).getAllByRole("listitem").map((m) => m.textContent?.replace(/\s/g, " "))).toEqual([
      "agosto: R$ 300,00",
      "setembro: R$ 0,00",
      "outubro: R$ 401,00",
    ])
  })

  it("a categoria sem escolha gravada aparece com \"A distribuir\"", async () => {
    abrir()

    const lanche = within(await screen.findByRole("list", { name: "Médias por categoria" })).getByRole("listitem", {
      name: "Lanche",
    })
    expect(lanche).toHaveTextContent("A distribuir")
    expect(lanche).not.toHaveTextContent("Fora dos potes")
  })

  it("a categoria gravada fora dos potes aparece com \"Fora dos potes\"", async () => {
    abrir()

    const pet = within(await screen.findByRole("list", { name: "Médias por categoria" })).getByRole("listitem", {
      name: "Pet",
    })
    expect(pet).toHaveTextContent("Fora dos potes")
    expect(pet).not.toHaveTextContent("A distribuir")
  })

  it("não tem campo de valor nem botão de aceitar, editar ou recusar", async () => {
    abrir()

    await screen.findByRole("list", { name: "Médias por categoria" })
    const painel = screen.getByRole("dialog")
    expect(within(painel).queryByRole("textbox")).not.toBeInTheDocument()
    expect(within(painel).queryByRole("spinbutton")).not.toBeInTheDocument()
    for (const nome of ["Aceitar", "Editar", "Recusar", "Excluir", "Salvar"]) {
      expect(within(painel).queryByRole("button", { name: nome })).not.toBeInTheDocument()
    }
  })

  it("sem categorias, mostra o estado vazio", async () => {
    get.mockImplementation((() => resposta({ months: [], categories: [] })) as typeof api.get)
    abrir()

    expect(await screen.findByText("Nenhuma categoria de despesa com histórico ainda.")).toBeInTheDocument()
  })
})
