import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ADistribuir } from "@/components/salario/ADistribuir"
import { api } from "@/services/apiClient"
import type { CategoriaADistribuir } from "@/types/salario"

import { categoriaDoMes, resposta } from "./dados"

// PMES-16: "A distribuir ({quantidade})", com previsto primeiro e as demais
// em "Mais {quantidade} sem previsto". PMES-17: "Sugerido: {pote}" com
// "Aceitar", ou "Sem sugestão". PMES-18: "Aceitar sugestões". PMES-19: o
// nome abre a lista de potes. PMES-23: a marca "Nova".

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const post = vi.mocked(api.post)
const put = vi.mocked(api.put)

const POTES = [
  { id: "p-nec", name: "Necessidades" },
  { id: "p-div", name: "Diversão" },
]

function aDistribuir(trocas: Partial<CategoriaADistribuir> = {}): CategoriaADistribuir {
  return { ...categoriaDoMes({ part: null }), suggested_part: null, is_new: false, ...trocas }
}

// Fora de ordem, para conferir que as com previsto vêm primeiro
const SETUP = aDistribuir({ category: "cat-setup", category_name: "Setup", forecast: "0.00", average: "0.00" })
const CASA = aDistribuir({
  category: "cat-casa",
  category_name: "Casa",
  forecast: "350.00",
  suggested_part: { id: "p-nec", name: "Necessidades" },
})
const LANCHE = aDistribuir({ category: "cat-lanche", category_name: "Lanche", forecast: "56.00", is_new: true })
const TODAS = [SETUP, CASA, LANCHE]

const onMudou = vi.fn()

function mostrar(categorias: CategoriaADistribuir[] = TODAS, { editavel = true }: { editavel?: boolean } = {}) {
  return render(<ADistribuir categorias={categorias} potes={POTES} editavel={editavel} onMudou={onMudou} />)
}

const grupo = () => screen.getByRole("region", { name: /Categorias sem pote/ })

beforeEach(() => {
  vi.clearAllMocks()
  put.mockImplementation(((_url: string, corpo: unknown) => resposta(corpo)) as typeof api.put)
  post.mockImplementation((() => resposta({ accepted: 1 })) as typeof api.post)
})

describe("Grupo A distribuir", () => {
  it("o título traz a quantidade de categorias", () => {
    mostrar()

    expect(within(grupo()).getByRole("heading", { name: "Categorias sem pote (3)" })).toBeInTheDocument()
  })

  it("mostra primeiro as com previsto e recolhe as sem previsto em \"Mostrar N sem gasto previsto\"", async () => {
    mostrar()

    const comPrevisto = within(grupo()).getByRole("list", { name: "Categorias a distribuir" })
    expect(within(comPrevisto).getAllByRole("listitem").map((i) => i.getAttribute("aria-label"))).toEqual(["Casa", "Lanche"])
    expect(within(comPrevisto).getByRole("listitem", { name: "Casa" })).toHaveTextContent("R$ 350,00")
    expect(screen.queryByRole("listitem", { name: "Setup" })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Mostrar 1 sem gasto previsto" }))

    const semPrevisto = screen.getByRole("list", { name: "Categorias a distribuir sem previsto" })
    expect(within(semPrevisto).getByRole("listitem", { name: "Setup" })).toBeInTheDocument()
  })

  it("\"Sugerido: Necessidades\" com \"Aceitar\" grava o pote sugerido", async () => {
    mostrar()

    const casa = screen.getByRole("listitem", { name: "Casa" })
    expect(casa).toHaveTextContent("Sugerido: Necessidades")
    await userEvent.click(within(casa).getByRole("button", { name: "Aceitar" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-casa", part: "p-nec" }))
    await vi.waitFor(() => expect(onMudou).toHaveBeenCalledTimes(1))
  })

  it("sem sugestão, mostra \"Sem sugestão\" com botão \"Escolher pote\" e nenhum botão de aceitar", () => {
    mostrar()

    const lanche = screen.getByRole("listitem", { name: "Lanche" })
    expect(lanche).toHaveTextContent("Sem sugestão")
    expect(within(lanche).getByRole("button", { name: "Escolher pote" })).toBeInTheDocument()
    expect(within(lanche).queryByRole("button", { name: "Aceitar" })).not.toBeInTheDocument()
  })

  it("a categoria nova tem a marca \"Nova\"", () => {
    mostrar()

    expect(within(screen.getByRole("listitem", { name: "Lanche" })).getByText("Nova")).toBeInTheDocument()
    expect(within(screen.getByRole("listitem", { name: "Casa" })).queryByText("Nova")).not.toBeInTheDocument()
  })

  it("\"Aceitar sugestões\" chama a rota e pede o plano de novo", async () => {
    mostrar()

    await userEvent.click(within(grupo()).getByRole("button", { name: /^Aceitar sugestões/ }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/category-parts/accept-suggestions/", undefined))
    await vi.waitFor(() => expect(onMudou).toHaveBeenCalledTimes(1))
  })

  it("sem nenhuma sugestão, não oferece \"Aceitar sugestões\"", () => {
    mostrar([LANCHE, SETUP])

    expect(within(grupo()).queryByRole("button", { name: /^Aceitar sugestões/ })).not.toBeInTheDocument()
  })

  it("clicar no nome abre a lista de potes da categoria", async () => {
    mostrar()

    await userEvent.click(screen.getByRole("button", { name: "Lanche" }))

    const lista = await screen.findByRole("listbox", { name: "Pote de Lanche" })
    expect(within(lista).getAllByRole("option").map((o) => o.textContent)).toEqual(["Necessidades", "Diversão", "Fora dos potes"])
    await userEvent.click(within(lista).getByRole("option", { name: "Diversão" }))
    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-lanche", part: "p-div" }))
    await vi.waitFor(() => expect(onMudou).toHaveBeenCalled())
  })

  it("sem categorias, o grupo não aparece", () => {
    const { container } = mostrar([])

    expect(container).toBeEmptyDOMElement()
  })

  it("em mês passado, mostra as categorias sem botões", () => {
    mostrar(TODAS, { editavel: false })

    expect(screen.getByRole("listitem", { name: "Casa" })).toHaveTextContent("Sugerido: Necessidades")
    const botoes = within(grupo()).queryAllByRole("button").map((b) => b.textContent)
    expect(botoes).toEqual(["Mostrar 1 sem gasto previsto"])
  })
})
