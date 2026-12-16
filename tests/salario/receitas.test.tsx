import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { PlanoDoSalario } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { CATEGORIAS_DE_RECEITA, CONTAS, METAS, MODELOS, PLANO_SALVO, SEM_PLANO, planoDoMes, referencias, resposta } from "./dados"

// SALARIO-14 no fluxo da Partilha, etapa 2: as categorias que contam como
// salário (para a sugestão das entradas) abrem num painel lateral pelo
// "Categorias de salário" do cabeçalho da etapa, com ou sem plano. Grava só as
// categorias (PUT /salary/categories/) e relê o plano do mês. A seção
// "Entradas do salário" da coluna lateral, que recolhia e abria, saiu (AD-064).

const auth = vi.hoisted(() => ({ user: null as User | null }))
const estadoDoAuth = () => ({ user: auth.user, isLoading: false, refreshUser: vi.fn() })

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/salario",
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const get = vi.mocked(api.get)
const put = vi.mocked(api.put)

// Salário com a subcategoria Bônus, e Freelance
const CATEGORIAS = [
  {
    ...CATEGORIAS_DE_RECEITA[0],
    subcategories: [
      { id: "cat-bonus", name: "Bônus", type: "INCOME", icon: "Gift", color: "#00aa00", is_active: true, is_default: false, parent: "cat-salario", subcategories: [] },
    ],
  },
  CATEGORIAS_DE_RECEITA[1],
]

function comPlano(plano: PlanoDoSalario) {
  const dados: Record<string, unknown> = {
    "/salary/references/": referencias(),
    "/salary/plan/": plano,
    "/salary/models/": MODELOS,
    "/salary/month-plan/": planoDoMes({ has_plan: plano.has_plan }),
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS,
  }
  get.mockImplementation(((url: string) => resposta(dados[url] ?? [])) as typeof api.get)
}

const chamadasDoMes = () => get.mock.calls.filter(([url]) => url === "/salary/month-plan/")

// "Categorias de salário" fica no cabeçalho da etapa 2 e abre o painel
async function abrirPainel() {
  render(<SalarioPage />)
  await screen.findByRole("heading", { name: "Partilha" })
  const navEtapas = screen.queryByRole("navigation", { name: "Etapas do mês" })
  if (navEtapas) {
    await userEvent.click(within(navEtapas).getByRole("link", { name: /^Entradas/ }))
  }
  await userEvent.click(await screen.findByRole("button", { name: "Categorias de salário" }))
  const painel = await screen.findByRole("dialog", { name: "Categorias de salário" })
  await within(painel).findAllByRole("checkbox")
  return painel
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  comPlano(SEM_PLANO)
  put.mockImplementation(((url: string, corpo: unknown) =>
    resposta(url === "/salary/categories/" ? { ...SEM_PLANO, ...(corpo as object) } : { ...PLANO_SALVO, ...(corpo as object) })) as typeof api.put)
})

// A página inteira é pesada no jsdom quando a suíte roda em paralelo
describe("Categorias de salário", { timeout: 15000 }, () => {
  it("sem plano, o painel mostra as categorias de receita com as subcategorias e as salvas marcadas", async () => {
    const painel = await abrirPainel()

    expect(painel).toHaveTextContent("As receitas nestas categorias entram na sugestão das entradas de cada mês.")
    const caixas = within(painel).getAllByRole("checkbox")
    expect(caixas.map((c) => c.getAttribute("id"))).toEqual([
      "categoria-do-salario-cat-salario",
      "categoria-do-salario-cat-bonus",
      "categoria-do-salario-cat-freela",
    ])
    expect(within(painel).getByRole("checkbox", { name: "Salário" })).toBeChecked()
    expect(within(painel).getByRole("checkbox", { name: "Bônus" })).not.toBeChecked()
    expect(within(painel).getByRole("checkbox", { name: "Freelance" })).not.toBeChecked()
  })

  it("Salvar só habilita quando a escolha muda", async () => {
    const painel = await abrirPainel()
    const salvar = within(painel).getByRole("button", { name: "Salvar" })

    expect(salvar).toBeDisabled()
    await userEvent.click(within(painel).getByRole("checkbox", { name: "Freelance" }))
    expect(salvar).toBeEnabled()
    await userEvent.click(within(painel).getByRole("checkbox", { name: "Freelance" }))
    expect(salvar).toBeDisabled()
  })

  it("salvar envia só as categorias, fecha o painel e relê o plano do mês", async () => {
    comPlano(PLANO_SALVO)
    const painel = await abrirPainel()
    await vi.waitFor(() => expect(chamadasDoMes()).toHaveLength(1))

    await userEvent.click(within(painel).getByRole("checkbox", { name: "Freelance" }))
    await userEvent.click(within(painel).getByRole("checkbox", { name: "Salário" }))
    await userEvent.click(within(painel).getByRole("button", { name: "Salvar" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(put).toHaveBeenCalledWith("/salary/categories/", { salary_categories: ["cat-freela"] })
    expect(toast.success).toHaveBeenCalledWith("Categorias de salário salvas.")
    await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: "Categorias de salário" })).not.toBeInTheDocument())
    // A sugestão das entradas depende das categorias: o mês é relido
    await vi.waitFor(() => expect(chamadasDoMes()).toHaveLength(2))

    // Aberto de novo, a nova escolha vem marcada e Salvar desabilitado
    await userEvent.click(screen.getByRole("button", { name: "Categorias de salário" }))
    const denovo = await screen.findByRole("dialog", { name: "Categorias de salário" })
    expect(await within(denovo).findByRole("checkbox", { name: "Freelance" })).toBeChecked()
    expect(within(denovo).getByRole("checkbox", { name: "Salário" })).not.toBeChecked()
    expect(within(denovo).getByRole("button", { name: "Salvar" })).toBeDisabled()
  })

  it("salvar o plano grava só os potes, sem reenviar as categorias", async () => {
    const painel = await abrirPainel()

    await userEvent.click(within(painel).getByRole("checkbox", { name: "Freelance" }))
    await userEvent.click(within(painel).getByRole("button", { name: "Salvar" }))
    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    await userEvent.click(await screen.findByRole("button", { name: "Usar o modelo 50/30/20" }))
    await userEvent.click(screen.getByRole("button", { name: "Salvar plano" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(2))
    expect(put.mock.calls[1][0]).toBe("/salary/plan/")
    expect(put.mock.calls[1][1]).not.toHaveProperty("salary_categories")
  })

  it("uma categoria salva que foi inativada não aparece nem vai no envio", async () => {
    comPlano({ ...SEM_PLANO, salary_categories: ["cat-salario", "cat-inativada"] })
    const painel = await abrirPainel()

    const salvar = within(painel).getByRole("button", { name: "Salvar" })
    expect(within(painel).getByText("1 marcada")).toBeInTheDocument()
    expect(salvar).toBeDisabled()
    await userEvent.click(within(painel).getByRole("checkbox", { name: "Freelance" }))
    await userEvent.click(salvar)

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(put).toHaveBeenCalledWith("/salary/categories/", { salary_categories: ["cat-salario", "cat-freela"] })
  })

  it("a categoria recusada pelo backend aparece no toast, e a escolha continua no painel", async () => {
    put.mockRejectedValue({ response: { status: 400, data: { salary_categories: ["Categoria não encontrada."] } } })
    const painel = await abrirPainel()

    await userEvent.click(within(painel).getByRole("checkbox", { name: "Freelance" }))
    await userEvent.click(within(painel).getByRole("button", { name: "Salvar" }))

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Categoria não encontrada."))
    expect(screen.getByRole("dialog", { name: "Categorias de salário" })).toBeInTheDocument()
    expect(within(painel).getByRole("checkbox", { name: "Freelance" })).toBeChecked()
    expect(within(painel).getByRole("button", { name: "Salvar" })).toBeEnabled()
  })
})
