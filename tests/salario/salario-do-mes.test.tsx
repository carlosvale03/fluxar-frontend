import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { PlanoDoMes, PlanoDoSalario, ReferenciasDoSalario } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { CATEGORIAS_DE_RECEITA, CONTAS, METAS, MODELOS, parte, planoDoMes, referencias, resposta } from "./dados"

// PMES-50 no fluxo da Partilha: a base da etapa 1 (a barra e o editor) é o
// salário do mês na tela, com "Com o salário de novembro (R$ X)". Sem o
// plano do mês, vale o salário do mês das referências e, sem ele, a média. O
// salário recebido mais recente deixou de ser base, com a lista dos salários
// a dividir (AD-064).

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

function comDados(refs: ReferenciasDoSalario, mes: PlanoDoMes | null) {
  const dados: Record<string, unknown> = {
    "/salary/month-plan/": mes,
    "/salary/references/": refs,
    "/salary/plan/": PLANO,
    "/salary/models/": MODELOS,
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS_DE_RECEITA,
  }
  get.mockImplementation(((url: string) => resposta(dados[url] ?? [])) as typeof api.get)
}

// No editor, o quanto cada pote recebe sobre a base
async function recebeNoEditor(nome: string) {
  await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))
  return within(screen.getByRole("list", { name: "Potes do plano" })).getByRole("listitem", { name: nome })
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
})

describe("Salário do mês na etapa 1", { timeout: 15000 }, () => {
  it("com o plano do mês, a base é o total de novembro", async () => {
    comDados(referencias(), planoDoMes({ total: "4437.00" }))
    render(<SalarioPage />)

    await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
    expect(await screen.findByText(/Com o salário de novembro \(R\$\s4\.437,00\)/)).toBeInTheDocument()
    expect(await recebeNoEditor("Necessidades")).toHaveTextContent("Recebe R$ 2.440,35")
    expect(screen.queryByText(/Com o salário recebido/)).not.toBeInTheDocument()
  })

  it("sem o plano do mês, vale o salário do mês das referências", async () => {
    comDados({ ...referencias(), month_salary: { year: 2026, month: 11, amount: "437.00" } }, null)
    render(<SalarioPage />)

    await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
    expect(await screen.findByText(/Com o salário de novembro \(R\$\s437,00\)/)).toBeInTheDocument()
    expect(await recebeNoEditor("Necessidades")).toHaveTextContent("Recebe R$ 240,35")
  })

  it("sem salário no mês, a base é a média do histórico", async () => {
    comDados(referencias(), null)
    render(<SalarioPage />)

    await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
    expect(await screen.findByText(/Com a média do seu salário \(R\$\s3\.000,00\)/)).toBeInTheDocument()
    expect(screen.queryByText(/Com o salário de novembro/)).not.toBeInTheDocument()
  })
})
