import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TransactionFilters, type FilterState } from "@/components/transactions/transaction-filters"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import { paramsDaExportacao } from "@/services/import-export"

import { usuario } from "../permissoes/acesso"

const auth = vi.hoisted(() => ({ user: null as User | null }))
const estadoDoAuth = () => ({ user: auth.user, isLoading: false, refreshUser: vi.fn() })

vi.mock("@/contexts/auth-context", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const get = vi.mocked(api.get)

const CATEGORIAS = [
  {
    id: "casa",
    name: "Casa",
    type: "EXPENSE",
    color: "#6366f1",
    icon: "Home",
    parent: null,
    subcategories: [
      {
        id: "energia",
        name: "Energia",
        type: "EXPENSE",
        color: "#6366f1",
        icon: "Zap",
        parent: "casa",
        subcategories: [
          {
            id: "solar",
            name: "Placa Solar",
            type: "EXPENSE",
            color: "#eab308",
            icon: "",
            parent: "energia",
            subcategories: [],
          },
        ],
      },
      { id: "internet", name: "Internet", type: "EXPENSE", color: "#6366f1", icon: "Wifi", parent: "casa", subcategories: [] },
    ],
  },
  {
    id: "salario",
    name: "Salário",
    type: "INCOME",
    color: "#16a34a",
    icon: "Banknote",
    parent: null,
    subcategories: [],
  },
]

const CONTAS = [
  {
    id: "acc-mp",
    name: "Mercado Pago",
    type: "CHECKING",
    institution: "Mercado Pago",
    color: "#009ee3",
    balance: "1000.00",
    is_active: true,
  },
]

const TAGS = [
  { id: "tag-lav", name: "lav", color: "#ec4899" },
]

const FILTROS_BASE: FilterState = {
  startDate: new Date(2026, 11, 1),
  endDate: new Date(2026, 11, 31),
  type: "ALL",
  categoryIds: [],
  accountId: "ALL",
}

function servidor(url: string) {
  if (url === "/categories/") return Promise.resolve({ data: CATEGORIAS })
  if (url === "/accounts/") return Promise.resolve({ data: CONTAS })
  if (url === "/expense-classes/") return Promise.resolve({ data: [] })
  if (url === "/tags/") return Promise.resolve({ data: TAGS })
  return Promise.resolve({ data: [] })
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  get.mockImplementation(servidor as typeof api.get)
})

describe("Filtros do Diário de Bordo", () => {
  it("filtra por situação (Efetivadas e Pendentes) e inclui status na exportação", async () => {
    const onApply = vi.fn()
    render(<TransactionFilters currentFilters={FILTROS_BASE} onApplyFilters={onApply} />)

    await userEvent.click(screen.getByRole("button", { name: /^filtrar/i }))
    const painel = await screen.findByRole("dialog")

    await userEvent.click(within(painel).getByRole("button", { name: "Pendentes" }))
    await userEvent.click(within(painel).getByRole("button", { name: /aplicar filtros/i }))

    expect(onApply).toHaveBeenLastCalledWith(expect.objectContaining({ status: "PENDING" }))
    expect(paramsDaExportacao({ ...FILTROS_BASE, status: "PENDING" }).get("status")).toBe("PENDING")

    await userEvent.click(screen.getByRole("button", { name: /^filtrar/i }))
    const painel2 = await screen.findByRole("dialog")
    await userEvent.click(within(painel2).getByRole("button", { name: "Efetivadas" }))
    await userEvent.click(within(painel2).getByRole("button", { name: /aplicar filtros/i }))

    expect(onApply).toHaveBeenLastCalledWith(expect.objectContaining({ status: "COMPLETED" }))
  })

  it("permite filtrar por Transferências, Compras no cartão e Pagamentos de fatura", async () => {
    const onApply = vi.fn()
    render(<TransactionFilters currentFilters={FILTROS_BASE} onApplyFilters={onApply} />)

    await userEvent.click(screen.getByRole("button", { name: /^filtrar/i }))
    const painel = await screen.findByRole("dialog")

    await userEvent.click(within(painel).getByLabelText("Tipo de lançamento"))
    await userEvent.click(await screen.findByRole("option", { name: "Transferências" }))
    await userEvent.click(within(painel).getByRole("button", { name: /aplicar filtros/i }))
    expect(onApply).toHaveBeenLastCalledWith(expect.objectContaining({ type: "TRANSFER" }))

    await userEvent.click(screen.getByRole("button", { name: /^filtrar/i }))
    const painel2 = await screen.findByRole("dialog")
    await userEvent.click(within(painel2).getByLabelText("Tipo de lançamento"))
    await userEvent.click(await screen.findByRole("option", { name: "Compras no cartão" }))
    await userEvent.click(within(painel2).getByRole("button", { name: /aplicar filtros/i }))
    expect(onApply).toHaveBeenLastCalledWith(expect.objectContaining({ type: "CREDIT_CARD" }))

    await userEvent.click(screen.getByRole("button", { name: /^filtrar/i }))
    const painel3 = await screen.findByRole("dialog")
    await userEvent.click(within(painel3).getByLabelText("Tipo de lançamento"))
    await userEvent.click(await screen.findByRole("option", { name: "Pagamentos de fatura" }))
    await userEvent.click(within(painel3).getByRole("button", { name: /aplicar filtros/i }))
    expect(onApply).toHaveBeenLastCalledWith(expect.objectContaining({ type: "INVOICE_PAYMENT" }))
  })

  it("busca recursivamente na árvore de categorias e limpa subcategorias redundantes ao marcar a mãe", async () => {
    const onApply = vi.fn()
    render(<TransactionFilters currentFilters={FILTROS_BASE} onApplyFilters={onApply} />)

    await userEvent.click(screen.getByRole("button", { name: /^filtrar/i }))
    const painel = await screen.findByRole("dialog")

    // Subcategoria profunda começa recolhida e aparece ao buscar pelo nome
    expect(within(painel).queryByRole("checkbox", { name: "Placa Solar" })).not.toBeInTheDocument()
    await userEvent.type(within(painel).getByLabelText("Buscar categoria"), "Solar")

    const solar = await within(painel).findByRole("checkbox", { name: "Placa Solar" })
    await userEvent.click(solar)
    // Marcar a mãe ("Casa") deve cobrir toda a subárvore e remover "solar" redundante
    await userEvent.click(within(painel).getByRole("checkbox", { name: "Casa" }))
    await userEvent.click(within(painel).getByRole("button", { name: /aplicar filtros/i }))

    expect(onApply).toHaveBeenLastCalledWith(expect.objectContaining({ categoryIds: ["casa"] }))
  })

  it("exibe ícone de calendário nos botões de data e marcadores em tag colorida no filtro", async () => {
    render(
      <TransactionFilters
        currentFilters={{ ...FILTROS_BASE, tagIds: ["tag-lav"] }}
        onApplyFilters={vi.fn()}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: /^filtrar/i }))
    const painel = await screen.findByRole("dialog")

    const btnInicio = within(painel).getByRole("button", { name: /Início: 01\/12\/2026/i })
    const btnFim = within(painel).getByRole("button", { name: /Fim: 31\/12\/2026/i })
    expect(btnInicio.querySelector("svg")).toBeInTheDocument()
    expect(btnFim.querySelector("svg")).toBeInTheDocument()

    const removerLav = await within(painel).findByRole("button", { name: "Remover o marcador lav" })
    const tagEl = removerLav.parentElement
    expect(tagEl).toHaveTextContent("lav")
    expect(tagEl?.style.backgroundColor).toMatch(/ec4899|236,\s*72,\s*153/i)
  })
})
