import { render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { PlanoDoSalario, ReferenciasDoSalario } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { CATEGORIAS_DE_RECEITA, CONTAS, METAS, MODELOS, parte, recebimento, referencias, resposta } from "./dados"

// PMES-50: com as entradas de novembro confirmadas, a prévia do "Seu plano"
// usa o total do mês, com "Com o salário de novembro (R$ X)". PMES-51: sem
// elas, continua com o salário recebido mais recente.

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

// Necessidades com 55% e Guardar com 45%
const PLANO: PlanoDoSalario = {
  has_plan: true,
  parts: [
    parte({ id: "p-nec", name: "Necessidades", value: "55.00", destination_type: "SALARY_ACCOUNT", destination_name: "Fica na conta do salário" }),
    parte({ id: "p-gua", name: "Guardar", value: "45.00" }),
  ],
  salary_categories: ["cat-salario"],
}

// O salário recebido mais recente é o vale de R$ 437,00
function comReferencias(refs: ReferenciasDoSalario) {
  const dados: Record<string, unknown> = {
    "/salary/pending/": [recebimento({ amount: "437.00", date: "2026-10-30" })],
    "/salary/references/": refs,
    "/salary/plan/": PLANO,
    "/salary/models/": MODELOS,
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS_DE_RECEITA,
  }
  get.mockImplementation(((url: string) => resposta(dados[url] ?? [])) as typeof api.get)
}

const legenda = (nome: string) =>
  within(screen.getByRole("list", { name: "Partes do plano" })).getByRole("listitem", { name: nome })

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
})

describe("Salário do mês na prévia do Seu plano", { timeout: 15000 }, () => {
  it("com as entradas de novembro confirmadas, a prévia usa o total do mês", async () => {
    comReferencias({ ...referencias(), month_salary: { year: 2026, month: 11, amount: "4437.00" } })
    render(<SalarioPage />)

    expect(await screen.findByText(/^Com o salário de novembro \(R\$\s4\.437,00\)/)).toBeInTheDocument()
    await vi.waitFor(() => expect(legenda("Necessidades")).toHaveTextContent("R$ 2.440,35"))
    expect(legenda("Necessidades")).toHaveTextContent("55%")
    expect(screen.queryByText(/^Com o salário recebido/)).not.toBeInTheDocument()
    // O campo da simulação vem com o mesmo valor
    expect((screen.getByLabelText("Valor do salário") as HTMLInputElement).value).toMatch(/4\.437,00/)
  })

  it("sem entradas confirmadas no mês, mantém o salário recebido mais recente", async () => {
    comReferencias(referencias())
    render(<SalarioPage />)

    expect(await screen.findByText(/^Com o salário recebido \(R\$\s437,00\)/)).toBeInTheDocument()
    await vi.waitFor(() => expect(legenda("Necessidades")).toHaveTextContent("R$ 240,35"))
    expect(screen.queryByText(/^Com o salário de novembro/)).not.toBeInTheDocument()
  })
})
