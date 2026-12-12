import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EscolhaDoPote } from "@/components/salario/EscolhaDoPote"
import { api } from "@/services/apiClient"

import { resposta } from "./dados"

// PMES-19: a lista dos potes na ordem do plano, mais "Fora dos potes", com o
// atual marcado. PMES-20: escolher grava e mostra "Salvo para os próximos
// meses.". PMES-24: teclado, com os nomes lidos pelo leitor de tela.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const put = vi.mocked(api.put)

const POTES = [
  { id: "p-nec", name: "Necessidades" },
  { id: "p-lib", name: "Liberdade financeira" },
  { id: "p-edu", name: "Educação" },
  { id: "p-div", name: "Diversão" },
]
const LANCHE = { id: "cat-lanche", name: "Lanche" }

const onMovida = vi.fn()

// undefined é a categoria a distribuir
function mostrar(atual: string | null | undefined) {
  render(
    <EscolhaDoPote categoria={LANCHE} potes={POTES} atual={atual} onMovida={onMovida}>
      <button type="button">Mudar de pote</button>
    </EscolhaDoPote>,
  )
}

async function abrir() {
  await userEvent.click(screen.getByRole("button", { name: "Mudar de pote" }))
  return screen.findByRole("listbox", { name: "Pote de Lanche" })
}

beforeEach(() => {
  vi.clearAllMocks()
  put.mockImplementation(((_url: string, corpo: unknown) => resposta(corpo)) as typeof api.put)
})

describe("Escolha do pote", () => {
  it("abre com os potes na ordem do plano, \"Fora dos potes\" no fim e o atual marcado", async () => {
    mostrar("p-nec")

    const lista = await abrir()
    const opcoes = within(lista).getAllByRole("option")
    expect(opcoes.map((o) => o.textContent)).toEqual([
      "Necessidades",
      "Liberdade financeira",
      "Educação",
      "Diversão",
      "Fora dos potes",
    ])
    expect(within(lista).getByRole("option", { name: "Necessidades" })).toHaveAttribute("aria-selected", "true")
    expect(within(lista).getByRole("option", { name: "Diversão" })).toHaveAttribute("aria-selected", "false")
    // O foco vai para o pote atual
    expect(within(lista).getByRole("option", { name: "Necessidades" })).toHaveFocus()
  })

  it("\"Fora dos potes\" aparece marcado quando é a escolha atual", async () => {
    mostrar(null)

    const lista = await abrir()
    expect(within(lista).getByRole("option", { name: "Fora dos potes" })).toHaveAttribute("aria-selected", "true")
  })

  it("categoria a distribuir abre sem pote marcado", async () => {
    mostrar(undefined)

    const lista = await abrir()
    for (const opcao of within(lista).getAllByRole("option")) expect(opcao).toHaveAttribute("aria-selected", "false")
  })

  it("clicar em Diversão grava o pote e mostra \"Salvo para os próximos meses.\"", async () => {
    mostrar("p-nec")

    await userEvent.click(within(await abrir()).getByRole("option", { name: "Diversão" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-lanche", part: "p-div" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Salvo para os próximos meses."))
    expect(onMovida).toHaveBeenCalledWith("p-div")
    await vi.waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())
  })

  it("\"Fora dos potes\" envia o pote nulo", async () => {
    mostrar("p-nec")

    await userEvent.click(within(await abrir()).getByRole("option", { name: "Fora dos potes" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-lanche", part: null }))
    await vi.waitFor(() => expect(onMovida).toHaveBeenCalledWith(null))
  })

  it("escolhe pelo teclado com as setas e Enter", async () => {
    mostrar("p-nec")

    await abrir()
    await userEvent.keyboard("{ArrowDown}{ArrowDown}")
    expect(screen.getByRole("option", { name: "Educação" })).toHaveFocus()
    await userEvent.keyboard("{ArrowUp}")
    expect(screen.getByRole("option", { name: "Liberdade financeira" })).toHaveFocus()
    await userEvent.keyboard("{Enter}")

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-lanche", part: "p-lib" }))
  })

  it("Esc fecha a lista sem gravar", async () => {
    mostrar("p-nec")

    await abrir()
    await userEvent.keyboard("{Escape}")

    await vi.waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())
    expect(put).not.toHaveBeenCalled()
  })

  it("escolher o pote atual só fecha a lista", async () => {
    mostrar("p-nec")

    await userEvent.click(within(await abrir()).getByRole("option", { name: "Necessidades" }))

    await vi.waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument())
    expect(put).not.toHaveBeenCalled()
  })

  it("com erro, avisa e mantém o pote anterior marcado", async () => {
    put.mockRejectedValue({ response: { status: 400, data: { detail: "Categoria inválida." } } })
    mostrar("p-nec")

    const lista = await abrir()
    await userEvent.click(within(lista).getByRole("option", { name: "Diversão" }))

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Categoria inválida."))
    expect(toast.success).not.toHaveBeenCalled()
    expect(onMovida).not.toHaveBeenCalled()
    expect(within(lista).getByRole("option", { name: "Necessidades" })).toHaveAttribute("aria-selected", "true")
    expect(within(lista).getByRole("option", { name: "Diversão" })).toHaveAttribute("aria-selected", "false")
  })
})
