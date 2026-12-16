import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import RecurringTransactionsPage from "@/app/(app)/transacoes/recorrentes/page"
import { CentralPendencias } from "@/components/layout/central-pendencias"
import { navegacaoAtiva } from "@/components/layout/navegacao"
import { TransactionDeleteDialog } from "@/components/transactions/transaction-delete-dialog"
import { api } from "@/services/apiClient"
import { getActionCenter } from "@/services/reports"
import type { Transaction } from "@/types/transactions"

process.env.TZ = "America/Sao_Paulo"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/transacoes/recorrentes",
}))

vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

vi.mock("@/services/reports", () => ({
  getActionCenter: vi.fn(),
}))

vi.mock("@/hooks/use-plan", () => ({
  usePlan: () => ({
    podeUsar: () => true,
    limite: () => null,
    limiteAtingido: () => false,
    atualizarUso: vi.fn(),
  }),
}))

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: { id: "u1", name: "Carlos", access: { downgrade_required: false } },
  }),
}))

vi.mock("@/contexts/registro-global-context", () => ({
  useRegistroGlobal: () => ({
    abrirRegistro: vi.fn(),
    abrirLote: vi.fn(),
    abrirConferirSaldos: vi.fn(),
  }),
}))

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

const mockGet = vi.mocked(api.get)
const mockPost = vi.mocked(api.post)
const mockPatch = vi.mocked(api.patch)
const mockDelete = vi.mocked(api.delete)
const mockGetActionCenter = vi.mocked(getActionCenter)

const CONTA_INTER = {
  id: "acc-1",
  name: "Banco Inter - C.Corrente",
  institution: "Banco Inter",
  type: "CHECKING",
  color: "#ff7a00",
  balance: "1000.00",
  is_active: true,
}

const SERIE_HBO = {
  id: "rec-1",
  description: "HBO",
  amount: "10.00",
  type: "EXPENSE",
  account: "acc-1",
  account_detail: {
    id: "acc-1",
    name: "Banco Inter - C.Corrente",
    institution: "Banco Inter",
    color: "#ff7a00",
    type: "CHECKING",
  },
  category: "cat-1",
  category_detail: {
    id: "cat-1",
    name: "Hbo max",
    type: "EXPENSE",
    color: "#f59e0b",
    subcategories: [],
  },
  tags: [],
  tags_detail: [],
  frequency: "MONTHLY",
  start_date: "2026-12-16",
  end_date: null,
  last_processed: "2026-12-16",
  next_due_date: "2027-01-16",
  is_active: true,
  generated_count: 1,
  pending_count: 1,
  next_pending_transaction: {
    id: "tx-pendente-1",
    date: "2026-12-20",
    amount: "10.00",
    status: "PENDING",
  },
  created_at: "2026-12-16T10:00:00Z",
  updated_at: "2026-12-16T10:00:00Z",
}

const SERIE_PAUSADA = {
  ...SERIE_HBO,
  id: "rec-2",
  description: "Academia",
  amount: "120.00",
  is_active: false,
  last_processed: null,
  next_due_date: null,
  generated_count: 0,
  pending_count: 0,
  next_pending_transaction: null,
}

const RESUMO = {
  active_count: 1,
  paused_count: 1,
  income_count: 0,
  expense_count: 1,
  monthly_income: "0.00",
  monthly_expense: "10.00",
  monthly_balance: "-10.00",
  pending_occurrences_count: 1,
  pending_occurrences_amount: "10.00",
}

describe("Página de Recorrentes por série e notificações no sino", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGet.mockImplementation(((url: string) => {
      if (url === "/recurring/") {
        return Promise.resolve({
          data: {
            count: 2,
            total_pages: 1,
            current_page: 1,
            next: null,
            previous: null,
            results: [SERIE_HBO, SERIE_PAUSADA],
            summary: RESUMO,
          },
        })
      }
      if (url === "/accounts/") return Promise.resolve({ data: [CONTA_INTER] })
      if (url === "/categories/") {
        return Promise.resolve({
          data: [
            { id: "cat-1", name: "Hbo max", type: "EXPENSE", color: "#f59e0b", subcategories: [] },
          ],
        })
      }
      if (url === "/tags/") return Promise.resolve({ data: [] })
      return Promise.resolve({ data: [] })
    }) as typeof api.get)
    mockPost.mockResolvedValue({ data: { ...SERIE_HBO, is_active: false, next_due_date: null } } as never)
    mockPatch.mockResolvedValue({ data: { id: "tx-pendente-1", status: "COMPLETED" } } as never)
    mockDelete.mockResolvedValue({ data: {} } as never)
  })

  it("mostra 1 card por série, resumo mensal e status Ativa/Pausada", async () => {
    render(<RecurringTransactionsPage />)

    expect(await screen.findByText("HBO")).toBeInTheDocument()
    expect(screen.getAllByText("HBO")).toHaveLength(1)
    expect(screen.getByText("Academia")).toBeInTheDocument()
    expect(screen.getByText("Balanço fixo mensal")).toBeInTheDocument()
    expect(screen.getByText("1 ativa")).toBeInTheDocument()
    expect(screen.getByText("1 pausada")).toBeInTheDocument()
    expect(screen.getByText("16/01/2027")).toBeInTheDocument()
    expect(screen.getByText("Aguardando 1º vencimento", { exact: false })).toBeInTheDocument()
  })

  it("aplica filtros no servidor e permite pausar, efetivar pendente e excluir", async () => {
    render(<RecurringTransactionsPage />)
    await screen.findByText("HBO")

    // Filtrar pausadas
    await userEvent.click(screen.getByRole("button", { name: "Pausadas" }))
    await waitFor(() =>
      expect(mockGet).toHaveBeenCalledWith("/recurring/", { params: { page: 1, status: "PAUSED" } })
    )

    // Pausar série ativa
    await userEvent.click(screen.getByRole("button", { name: "Pausar HBO" }))
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith("/recurring/rec-1/toggle/"))

    // Desfazer lançamento pendente direto do card
    await userEvent.click(screen.getByRole("button", { name: "Desfazer pendente de HBO" }))
    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/recurring/rec-1/cancel-pending/", {
        transaction_id: "tx-pendente-1",
      })
    )

    // Efetivar lançamento pendente direto do card exige confirmação
    await userEvent.click(screen.getByRole("button", { name: "Efetivar HBO" }))
    expect(mockPatch).not.toHaveBeenCalled()
    expect(await screen.findByRole("heading", { name: /Efetivar "HBO"\?/i })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Confirmar efetivação" }))
    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith("/transactions/tx-pendente-1/", { status: "COMPLETED" })
    )

    // Abrir confirmação de exclusão em série COM lançamentos: oferece inativação e mantém histórico
    mockDelete.mockResolvedValueOnce({
      status: 200,
      data: {
        action: "deactivated",
        detail:
          "Recorrência inativada porque já possui lançamentos vinculados. Os lançamentos criados permanecem no Diário de Bordo.",
        recurring: { ...SERIE_HBO, is_active: false, next_due_date: null },
      },
    } as never)
    await userEvent.click(screen.getByRole("button", { name: "Excluir HBO" }))
    expect(await screen.findByRole("heading", { name: 'Inativar "HBO"?' })).toBeInTheDocument()
    expect(
      screen.getByText(/não será removida do banco: a regra será apenas inativada/i)
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Inativar recorrência" }))
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("/recurring/rec-1/"))

    // Abrir confirmação de exclusão em série SEM lançamentos: remove definitivamente (204)
    mockDelete.mockResolvedValueOnce({ status: 204, data: undefined } as never)
    await userEvent.click(screen.getByRole("button", { name: "Excluir Academia" }))
    expect(await screen.findByRole("heading", { name: 'Excluir "Academia"?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Excluir recorrência" }))
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("/recurring/rec-2/"))
  })

  it("cria nova recorrência pelo modal dedicado enviando POST /recurring/", async () => {
    render(<RecurringTransactionsPage />)
    await screen.findByText("HBO")

    await userEvent.click(screen.getAllByRole("button", { name: /Nova recorrência/i })[0])
    expect(await screen.findByRole("heading", { name: "Nova recorrência" })).toBeInTheDocument()

    const valorInput = screen.getByLabelText("Valor")
    await userEvent.type(valorInput, "4990")
    await userEvent.type(screen.getByLabelText("Descrição"), "Internet")
    await userEvent.click(screen.getByRole("button", { name: "Criar recorrência" }))

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith(
        "/recurring/",
        expect.objectContaining({
          description: "Internet",
          amount: "49.90",
          type: "EXPENSE",
          frequency: "MONTHLY",
          account: "acc-1",
        })
      )
    )
  })

  it("CentralPendencias exibe Recorrentes próximos e confirma em um clique", async () => {
    mockGetActionCenter.mockResolvedValue({
      pending_transactions: { count: 0, total_amount: "0.00", items: [] },
      upcoming_recurring: {
        count: 1,
        total_amount: "10.00",
        items: [
          {
            id: "tx-prox-1",
            recurring_id: "rec-1",
            description: "HBO",
            amount: "10.00",
            date: "2026-12-19",
            type: "EXPENSE",
            account_name: "Banco Inter",
            days_until: 3,
          },
        ],
      },
      upcoming_invoices: [],
      over_limit_budgets: [],
      best_slack_budget: null,
      salary_pending: { count: 0, total_amount: "0.00", first_id: null },
      days_without_entry: 0,
      total_actions: 1,
    })

    render(<CentralPendencias />)
    const botaoSino = await screen.findByRole("button", { name: /Central do dia: 1 pendências/i })
    await userEvent.click(botaoSino)

    expect(await screen.findByText("Recorrentes próximos (1)")).toBeInTheDocument()
    expect(screen.getByText("HBO")).toBeInTheDocument()
    expect(screen.getByText(/vence em 3d \(19\/12\/2026\)/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Ver recorrências" })).toHaveAttribute(
      "href",
      "/transacoes/recorrentes"
    )

    await userEvent.click(screen.getByRole("button", { name: "Confirmar" }))
    await waitFor(() =>
      expect(mockPatch).toHaveBeenCalledWith("/transactions/tx-prox-1/", { status: "COMPLETED" })
    )
  })

  it("navegacaoAtiva destaca apenas Mais em /transacoes/recorrentes, sem acender Diário de Bordo", () => {
    expect(navegacaoAtiva("/transacoes/recorrentes")).toEqual({
      ativoPrincipal: null,
      ativoMais: "/transacoes/recorrentes",
    })
    expect(navegacaoAtiva("/transacoes")).toEqual({
      ativoPrincipal: "/transacoes",
      ativoMais: null,
    })
    expect(navegacaoAtiva("/cartoes/123")).toEqual({
      ativoPrincipal: null,
      ativoMais: "/cartoes",
    })
  })

  it("card ativo sem pendente mostra previsão de geração, histórico, sem barra antiga e antecipa ciclo", async () => {
    const serieSemPendente = {
      ...SERIE_HBO,
      next_pending_transaction: null,
      pending_count: 0,
    }
    mockGet.mockImplementation(((url: string) => {
      if (url === "/recurring/") {
        return Promise.resolve({
          data: {
            count: 2,
            total_pages: 1,
            current_page: 1,
            next: null,
            previous: null,
            results: [serieSemPendente, SERIE_PAUSADA],
            summary: RESUMO,
          },
        })
      }
      if (url === "/accounts/") return Promise.resolve({ data: [CONTA_INTER] })
      if (url === "/categories/") return Promise.resolve({ data: [] })
      if (url === "/tags/") return Promise.resolve({ data: [] })
      return Promise.resolve({ data: [] })
    }) as typeof api.get)

    render(<RecurringTransactionsPage />)

    expect(await screen.findByText(/Gera pendente em 11\/01 e avisa no sino/)).toBeInTheDocument()
    expect(screen.getByText(/Último em 16\/12\/2026 · 1 lançamento/)).toBeInTheDocument()
    expect(screen.queryByText(/das saídas fixas do grupo/)).not.toBeInTheDocument()
    expect(screen.getByText(/Regra pausada\. Novos lançamentos não serão gerados\./)).toBeInTheDocument()

    // Clicar em Antecipar NÃO dispara POST imediato; abre confirmação explicando os efeitos
    await userEvent.click(screen.getByRole("button", { name: "Antecipar HBO" }))
    expect(mockPost).not.toHaveBeenCalledWith("/recurring/rec-1/generate-now/")
    expect(await screen.findByText(/Veja o que acontece ao gerar agora/i)).toBeInTheDocument()
    expect(screen.getByText(/Cria um lançamento pendente/i)).toBeInTheDocument()
    expect(screen.getByText(/Reversível enquanto pendente:/i)).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Confirmar antecipação" }))
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith("/recurring/rec-1/generate-now/"))
  })

  it("TransactionDeleteDialog oferece escopos atual/futuros e toda a série com confirmação forte", async () => {
    const ocorrencia = {
      id: "tx-hbo-2",
      description: "HBO",
      amount: "10.00",
      date: "2026-12-16",
      type: "EXPENSE",
      recurring_source: "rec-1",
      tags: [],
    } as unknown as Transaction

    const { rerender } = render(
      <TransactionDeleteDialog open onOpenChange={vi.fn()} onSuccess={vi.fn()} transaction={ocorrencia} />
    )

    // Escopo padrão SINGLE não exige digitar palavra
    expect(screen.queryByPlaceholderText("Digite EXCLUIR")).not.toBeInTheDocument()
    const btnSingle = screen.getByRole("button", { name: "Excluir lançamento" })
    expect(btnSingle).toBeEnabled()

    // Escopo CURRENT_AND_FUTURE exige digitar EXCLUIR e envia scope + transaction_id
    await userEvent.click(screen.getByLabelText(/Este lançamento e os futuros/))
    const btnFuture = screen.getByRole("button", { name: "Excluir este e futuros" })
    expect(btnFuture).toBeDisabled()
    await userEvent.type(screen.getByPlaceholderText("Digite EXCLUIR"), "EXCLUIR")
    expect(btnFuture).toBeEnabled()
    await userEvent.click(btnFuture)
    await waitFor(() =>
      expect(mockDelete).toHaveBeenCalledWith("/transactions/bulk-delete/", {
        params: {
          recurring_source: "rec-1",
          scope: "CURRENT_AND_FUTURE",
          transaction_id: "tx-hbo-2",
        },
      })
    )

    // Escopo ALL exige digitar EXCLUIR, envia scope=ALL e deixa claro que a regra não sai daqui
    rerender(
      <TransactionDeleteDialog open={false} onOpenChange={vi.fn()} onSuccess={vi.fn()} transaction={ocorrencia} />
    )
    rerender(
      <TransactionDeleteDialog open onOpenChange={vi.fn()} onSuccess={vi.fn()} transaction={ocorrencia} />
    )
    await userEvent.click(screen.getByLabelText(/Toda a série recorrente/))
    expect(screen.getByText(/A regra recorrente não é excluída aqui/i)).toBeInTheDocument()
    const btnAll = screen.getByRole("button", { name: "Excluir lançamentos da série" })
    expect(btnAll).toBeDisabled()
    await userEvent.type(screen.getByPlaceholderText("Digite EXCLUIR"), "EXCLUIR")
    await userEvent.click(btnAll)
    await waitFor(() =>
      expect(mockDelete).toHaveBeenCalledWith("/transactions/bulk-delete/", {
        params: {
          recurring_source: "rec-1",
          scope: "ALL",
        },
      })
    )
  })

  it("RegistroGlobalProvider ignora evento keydown sem event.key sem lançar TypeError", async () => {
    const { RegistroGlobalProvider } = await vi.importActual<
      typeof import("@/contexts/registro-global-context")
    >("@/contexts/registro-global-context")

    const erros: unknown[] = []
    const onError = (e: ErrorEvent) => erros.push(e.error)
    window.addEventListener("error", onError)

    render(
      <RegistroGlobalProvider>
        <div>conteudo</div>
      </RegistroGlobalProvider>
    )

    const eventoSemKey = new Event("keydown")
    Object.defineProperty(eventoSemKey, "key", { value: undefined })
    window.dispatchEvent(eventoSemKey)

    window.removeEventListener("error", onError)
    expect(erros).toHaveLength(0)
  })
})
