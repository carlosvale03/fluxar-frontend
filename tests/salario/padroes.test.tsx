import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PadroesDeGasto } from "@/components/salario/PadroesDeGasto"
import { api } from "@/services/apiClient"
import type { PadroesDeGasto as Padroes } from "@/types/salario"

import { resposta } from "./dados"

// PLANO-07 e PLANO-08: sugestões do histórico. PLANO-09: aceitar, editar ou
// criar um padrão. PLANO-10: valor fora do intervalo junto do campo.
// PLANO-11: a média ao lado do padrão salvo. PLANO-12: recusar a sugestão.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const get = vi.mocked(api.get)
const post = vi.mocked(api.post)
const put = vi.mocked(api.put)
const del = vi.mocked(api.delete)

const COM_SUGESTAO: Padroes = {
  months_used: 3,
  patterns: [{ category: "cat-luz", category_name: "Luz", value: "180.00", average: "195.50" }],
  suggestions: [
    { category: "cat-mercado", category_name: "Mercado", suggested_value: "234.00", average: "233.67", months_with_spending: 2 },
  ],
}

const SEM_SUGESTAO: Padroes = { ...COM_SUGESTAO, suggestions: [] }

const CATEGORIAS = [
  { id: "cat-luz", name: "Luz" },
  { id: "cat-mercado", name: "Mercado" },
  { id: "cat-lazer", name: "Lazer" },
]

const onMudou = vi.fn()

function abrir() {
  render(<PadroesDeGasto aberto onOpenChange={vi.fn()} categorias={CATEGORIAS} onMudou={onMudou} />)
}

const sugestao = async (nome: string) =>
  within(await screen.findByRole("list", { name: "Sugestões do histórico" })).getByRole("listitem", { name: nome })
const padraoSalvo = async (nome: string) =>
  within(await screen.findByRole("list", { name: "Padrões salvos" })).getByRole("listitem", { name: nome })

beforeEach(() => {
  vi.clearAllMocks()
  get.mockImplementation((() => resposta(COM_SUGESTAO)) as typeof api.get)
})

describe("Padrões de gasto", () => {
  it("aceitar a sugestão envia o valor sugerido", async () => {
    put.mockImplementation((() => resposta(SEM_SUGESTAO)) as typeof api.put)
    abrir()

    const mercado = await sugestao("Mercado")
    expect(mercado).toHaveTextContent("R$ 234,00")
    await userEvent.click(within(mercado).getByRole("button", { name: "Aceitar" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/spending-patterns/cat-mercado/", { value: "234.00" }))
    await vi.waitFor(() => expect(onMudou).toHaveBeenCalled())
  })

  it("editar a sugestão envia o valor digitado", async () => {
    put.mockImplementation((() => resposta(SEM_SUGESTAO)) as typeof api.put)
    abrir()

    await userEvent.click(within(await sugestao("Mercado")).getByRole("button", { name: "Editar" }))
    const campo = screen.getByLabelText("Valor do padrão de Mercado")
    await userEvent.clear(campo)
    await userEvent.type(campo, "250")
    await userEvent.click(screen.getByRole("button", { name: "Salvar o padrão de Mercado" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/spending-patterns/cat-mercado/", { value: "250.00" }))
  })

  it("o erro 400 do valor aparece junto do campo, com o valor digitado preservado", async () => {
    put.mockRejectedValue({
      response: { status: 400, data: { value: ["Informe um valor entre zero e R$ 9.999.999.999,99."] } },
    })
    abrir()

    await userEvent.click(within(await padraoSalvo("Luz")).getByRole("button", { name: "Editar" }))
    const campo = screen.getByLabelText("Valor do padrão de Luz")
    await userEvent.clear(campo)
    await userEvent.type(campo, "99999999999")
    await userEvent.click(screen.getByRole("button", { name: "Salvar o padrão de Luz" }))

    expect(await screen.findByText("Informe um valor entre zero e R$ 9.999.999.999,99.")).toBeInTheDocument()
    expect(screen.getByLabelText("Valor do padrão de Luz")).toHaveAccessibleDescription(
      "Informe um valor entre zero e R$ 9.999.999.999,99.",
    )
    // O campo continua com o valor digitado, mostrado em reais ao sair dele
    const digitado = (screen.getByLabelText("Valor do padrão de Luz") as HTMLInputElement).value
    expect(digitado.replace(/\s/g, " ")).toBe("R$ 99.999.999.999,00")
    expect(onMudou).not.toHaveBeenCalled()
  })

  it("recusar tira a sugestão", async () => {
    post.mockImplementation((() => resposta(SEM_SUGESTAO)) as typeof api.post)
    abrir()

    await userEvent.click(within(await sugestao("Mercado")).getByRole("button", { name: "Recusar" }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/spending-patterns/cat-mercado/dismiss/"))
    await vi.waitFor(() => expect(screen.queryByRole("list", { name: "Sugestões do histórico" })).not.toBeInTheDocument())
    expect(screen.queryByText("Mercado")).not.toBeInTheDocument()
  })

  it("o padrão salvo mostra o valor e a \"Média dos últimos 3 meses\" ao lado", async () => {
    abrir()

    const luz = await padraoSalvo("Luz")
    expect(luz).toHaveTextContent("R$ 180,00")
    expect(within(luz).getByText("Média dos últimos 3 meses").parentElement).toHaveTextContent("R$ 195,50")
  })

  it("criar um padrão para outra categoria envia a categoria e o valor", async () => {
    put.mockImplementation((() => resposta(SEM_SUGESTAO)) as typeof api.put)
    abrir()

    await screen.findByRole("list", { name: "Padrões salvos" })
    await userEvent.click(screen.getByLabelText("Categoria do novo padrão"))
    // Só as categorias sem padrão salvo
    expect(screen.queryByRole("option", { name: "Luz" })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole("option", { name: "Lazer" }))
    await userEvent.type(screen.getByLabelText("Valor do novo padrão"), "90")
    await userEvent.click(screen.getByRole("button", { name: "Criar padrão" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/spending-patterns/cat-lazer/", { value: "90.00" }))
  })

  it("excluir o padrão salvo chama a API", async () => {
    del.mockImplementation((() => resposta({ ...SEM_SUGESTAO, patterns: [] })) as typeof api.delete)
    abrir()

    await userEvent.click(within(await padraoSalvo("Luz")).getByRole("button", { name: "Excluir" }))

    await vi.waitFor(() => expect(del).toHaveBeenCalledWith("/salary/spending-patterns/cat-luz/"))
    await vi.waitFor(() => expect(screen.queryByRole("list", { name: "Padrões salvos" })).not.toBeInTheDocument())
  })

  it("sem padrões nem sugestões, mostra o estado vazio", async () => {
    get.mockImplementation((() => resposta({ months_used: 3, patterns: [], suggestions: [] })) as typeof api.get)
    abrir()

    expect(
      await screen.findByText("Nenhum padrão no histórico. Crie um padrão para cada categoria que você quer acompanhar."),
    ).toBeInTheDocument()
  })
})
