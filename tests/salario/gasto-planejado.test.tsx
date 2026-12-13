import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { GastoPlanejadoForm } from "@/components/salario/GastoPlanejadoForm"
import { api } from "@/services/apiClient"
import type { GastoPlanejado } from "@/types/salario"

import { resposta } from "./dados"

// PLANO-35: incluir um gasto planejado no mês. PLANO-36: sem descrição, sem
// categoria ou com valor zero, recusa e indica o campo. PLANO-37: excluir.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const post = vi.mocked(api.post)
const del = vi.mocked(api.delete)

const NOVEMBRO = { year: 2026, month: 11 }
const CATEGORIAS = [
  { id: "cat-mercado", name: "Mercado" },
  { id: "cat-presentes", name: "Presentes" },
]
const PLANO = { year: 2026, month: 11, editable: true, is_current_month: true, has_plan: true, applied: false, applied_at: null }

const onPlano = vi.fn()
const onOpenChange = vi.fn()

function abrir(gasto: GastoPlanejado | null = null) {
  render(
    <GastoPlanejadoForm
      aberto
      onOpenChange={onOpenChange}
      mes={NOVEMBRO}
      categorias={CATEGORIAS}
      gasto={gasto}
      onPlano={onPlano}
    />,
  )
  return screen.getByRole("dialog")
}

async function escolherCategoria(nome: string) {
  await userEvent.click(screen.getByLabelText("Categoria"))
  await userEvent.click(await screen.findByRole("option", { name: nome }))
}

beforeEach(() => {
  vi.clearAllMocks()
  post.mockImplementation((() => resposta(PLANO)) as typeof api.post)
  del.mockImplementation((() => resposta(PLANO)) as typeof api.delete)
})

describe("Gasto planejado do mês", () => {
  it("com descrição, categoria e valor, inclui o gasto no mês", async () => {
    const dialogo = abrir()

    await userEvent.type(within(dialogo).getByLabelText("Descrição"), "Presente da mãe")
    await escolherCategoria("Presentes")
    await userEvent.type(within(dialogo).getByLabelText("Valor"), "10000")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Incluir no plano" }))

    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith("/salary/month-plan/planned/", {
        year: 2026,
        month: 11,
        description: "Presente da mãe",
        category: "cat-presentes",
        value: "100.00",
      }),
    )
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledWith(PLANO))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("sem descrição e sem categoria, indica os campos e não envia", async () => {
    const dialogo = abrir()

    await userEvent.type(within(dialogo).getByLabelText("Valor"), "10000")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Incluir no plano" }))

    await vi.waitFor(() => expect(within(dialogo).getByLabelText("Descrição")).toHaveAttribute("aria-invalid", "true"))
    expect(within(dialogo).getByLabelText("Descrição")).toHaveAccessibleDescription("Este campo é obrigatório.")
    expect(within(dialogo).getByLabelText("Categoria")).toHaveAccessibleDescription("Este campo é obrigatório.")
    expect(post).not.toHaveBeenCalled()
  })

  it("com valor zero, indica o valor e não envia", async () => {
    const dialogo = abrir()

    await userEvent.type(within(dialogo).getByLabelText("Descrição"), "Presente da mãe")
    await escolherCategoria("Presentes")
    await userEvent.type(within(dialogo).getByLabelText("Valor"), "0")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Incluir no plano" }))

    await vi.waitFor(() =>
      expect(within(dialogo).getByLabelText("Valor")).toHaveAccessibleDescription("O valor deve ser maior que zero."),
    )
    expect(post).not.toHaveBeenCalled()
  })

  it("o erro do backend aparece no campo", async () => {
    post.mockRejectedValue({ response: { status: 400, data: { category: ["Categoria não encontrada."] } } })
    const dialogo = abrir()

    await userEvent.type(within(dialogo).getByLabelText("Descrição"), "Presente da mãe")
    await escolherCategoria("Presentes")
    await userEvent.type(within(dialogo).getByLabelText("Valor"), "10000")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Incluir no plano" }))

    await vi.waitFor(() =>
      expect(within(dialogo).getByLabelText("Categoria")).toHaveAccessibleDescription("Categoria não encontrada."),
    )
    expect(onPlano).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it("excluir o gasto planejado chama a API e fecha", async () => {
    const dialogo = abrir({ id: "g-1", description: "Presente da mãe", amount: "100.00" })

    expect(dialogo).toHaveTextContent("Presente da mãe")
    expect(dialogo).toHaveTextContent("R$ 100,00")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Excluir" }))

    await vi.waitFor(() => expect(del).toHaveBeenCalledWith("/salary/month-plan/planned/g-1/"))
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledWith(PLANO))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
