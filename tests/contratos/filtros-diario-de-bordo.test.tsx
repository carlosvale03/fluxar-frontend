import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import TransactionsPage from "@/app/(app)/transacoes/page"
import { TransactionFilters, type FilterState } from "@/components/transactions/transaction-filters"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import { paramsDaExportacao } from "@/services/import-export"

import { usuario } from "../permissoes/acesso"

const url = vi.hoisted(() => ({ parametros: new URLSearchParams() }))
const auth = vi.hoisted(() => ({ user: null as User | null }))
const estadoDoAuth = () => ({ user: auth.user, isLoading: false, refreshUser: vi.fn() })

vi.mock("@/contexts/auth-context", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }) }))
vi.mock("next/navigation", () => ({
  useSearchParams: () => url.parametros,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/transacoes",
}))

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

  it("exibe subtítulo completo, descrição truncada, categoria sucinta e tags coloridas na lista do Diário de Bordo", async () => {
    const descLonga = "Pix enviado - Fundacao Universidade Federal Do Piaui - 06517387000134"
    get.mockImplementation(((endpoint: string) => {
      if (endpoint.startsWith("/transactions/")) {
        return Promise.resolve({
          data: {
            count: 1,
            total_pages: 1,
            current_page: 1,
            next: null,
            previous: null,
            results: [
              {
                id: "tx-1",
                description: descLonga,
                amount: "180.00",
                date: "2026-12-10",
                type: "EXPENSE",
                status: "COMPLETED",
                account: "acc-mp",
                account_detail: CONTAS[0],
                category: "energia",
                category_detail: { id: "energia", name: "Energia", color: "#6366f1", icon: "Zap" },
                tags_detail: [{ id: "tag-lav", name: "lav", color: "#ec4899" }],
              },
            ],
            day_totals: { "2026-12-10": "-180.00" },
          },
        })
      }
      return servidor(endpoint)
    }) as typeof api.get)

    render(<TransactionsPage />)

    expect(screen.getByText("Todas as suas movimentações: entradas, saídas, transferências e pendências")).toBeInTheDocument()
    const descricoes = await screen.findAllByText(descLonga)
    expect(descricoes.some((el) => el.classList.contains("truncate") && el.getAttribute("title") === descLonga)).toBe(true)

    const tagsRenderizadas = screen.getAllByText("lav")
    expect(tagsRenderizadas.some((el) => el.parentElement?.style.backgroundColor.match(/ec4899|236,\s*72,\s*153/i))).toBe(true)
    expect(screen.getAllByText("Energia").length).toBeGreaterThan(0)
  })

  it("usa tabela fixa de 5 colunas e expande/recolhe o detalhe completo ao clicar na linha", async () => {
    const descLonga = "Pix enviado - Fundacao Universidade Federal Do Piaui - 06517387000134"
    get.mockImplementation(((endpoint: string) => {
      if (endpoint.startsWith("/transactions/")) {
        return Promise.resolve({
          data: {
            count: 1,
            total_pages: 1,
            current_page: 1,
            next: null,
            previous: null,
            results: [
              {
                id: "tx-exp",
                description: descLonga,
                amount: "180.00",
                date: "2026-12-10",
                created_at: "2026-12-10T14:25:00Z",
                type: "EXPENSE",
                status: "COMPLETED",
                account: "acc-mp",
                account_detail: CONTAS[0],
                category: "energia",
                category_detail: { id: "energia", name: "Energia", color: "#6366f1", icon: "Zap" },
                tags_detail: [
                  { id: "tag-lav", name: "lav", color: "#ec4899" },
                  { id: "tag-casa", name: "moradia", color: "#0ea5e9" },
                  { id: "tag-fixa", name: "fixa", color: "#10b981" },
                ],
              },
            ],
            day_totals: { "2026-12-10": "-180.00" },
          },
        })
      }
      return servidor(endpoint)
    }) as typeof api.get)

    render(<TransactionsPage />)

    const tabela = await screen.findByRole("table")
    const descNoDesktop = await within(tabela).findByText(descLonga)
    expect(tabela).toHaveClass("table-fixed")
    const cabecalhos = within(tabela).getAllByRole("columnheader")
    expect(cabecalhos).toHaveLength(5)
    expect(within(tabela).queryByRole("columnheader", { name: "Hora" })).not.toBeInTheDocument()
    expect(within(tabela).queryByRole("columnheader", { name: "Tipo" })).not.toBeInTheDocument()
    expect(within(tabela).queryByRole("button", { name: `Editar ${descLonga}` })).not.toBeInTheDocument()
    expect(within(tabela).queryByRole("button", { name: `Excluir ${descLonga}` })).not.toBeInTheDocument()
    // Na primeira visualização mostra até 2 tags + "+1"
    expect(within(tabela).getByText("+1")).toBeInTheDocument()

    await userEvent.click(descNoDesktop.closest("tr")!)

    const detalhe = await within(tabela).findByRole("region", { name: `Detalhes de ${descLonga}` })
    expect(detalhe).toHaveTextContent(descLonga)
    expect(detalhe).toHaveTextContent("Saída")
    expect(detalhe).toHaveTextContent("Efetivada")
    expect(detalhe).toHaveTextContent("10/12/2026")
    expect(detalhe).toHaveTextContent("Casa › Energia")
    expect(within(detalhe).getByText("fixa")).toBeInTheDocument()
    expect(within(detalhe).getByRole("button", { name: `Editar ${descLonga}` })).toBeInTheDocument()
    expect(within(detalhe).getByRole("button", { name: "Duplicar" })).toBeInTheDocument()
    expect(within(detalhe).getByRole("button", { name: `Excluir ${descLonga}` })).toBeInTheDocument()

    // Clicar novamente no botão de recolher oculta o detalhe
    const botaoExpandir = within(tabela).getByRole("button", { name: `Ocultar detalhes de ${descLonga}` })
    await userEvent.click(botaoExpandir)
    expect(within(tabela).queryByRole("region", { name: `Detalhes de ${descLonga}` })).not.toBeInTheDocument()
  })
})
