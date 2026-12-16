import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { PlanoDoMes, PlanoDoSalario } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import {
  CATEGORIAS_DE_RECEITA,
  CONTAS,
  METAS,
  MODELOS,
  PLANO_SALVO,
  SEM_PLANO,
  categoriaDoMes,
  referencias,
  resposta,
} from "./dados"

// PMES-52: a Partilha chama as partes de "potes" nos textos; nenhum texto
// da página fala em "parte". Os nomes no código e a API continuam.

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

// Novembro com o salário confirmado e Mercado em Essenciais
const PLANO_DO_MES: PlanoDoMes = {
  year: 2026,
  month: 11,
  editable: true,
  is_current_month: true,
  has_plan: true,
  applied: false,
  applied_at: null,
  first_time: false,
  total: "3000.00",
  total_origin: "entradas",
  incomes: [],
  incomes_confirmed: true,
  expected_amount: null,
  to_distribute: [],
  apply_preview: { create: 1, update: 0 },
  parts: [
    {
      id: "p-ess",
      name: "Essenciais",
      amount: "1500.00",
      forecast_total: "400.00",
      free: "1100.00",
      excess: null,
      spent: null,
      deviation: null,
      categories: [categoriaDoMes({ part: "p-ess" })],
    },
  ],
  unassigned: { forecast_total: "0.00", spent: null, deviation: null, categories: [], without_forecast: [] },
}

function comPlano(plano: PlanoDoSalario) {
  const dados: Record<string, unknown> = {
    "/salary/references/": referencias(),
    "/salary/plan/": plano,
    "/salary/models/": MODELOS,
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS_DE_RECEITA,
    "/salary/month-plan/": PLANO_DO_MES,
  }
  get.mockImplementation(((url: string) => resposta(dados[url] ?? [])) as typeof api.get)
}

// "parte" ou "partes" como palavra; "Partilha" não conta
const PARTE = /(^|[^\p{L}])partes?(?![\p{L}])/iu

const textoDe = (elemento: HTMLElement) => elemento.textContent ?? ""

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
})

describe("Potes nos textos da Partilha", { timeout: 15000 }, () => {
  it("com o plano salvo, nenhum texto da página fala em \"parte\"", async () => {
    comPlano(PLANO_SALVO)
    render(<SalarioPage />)

    await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
    await screen.findByRole("list", { name: "Potes do plano" })

    expect(screen.getByRole("region", { name: "Plano de divisão" })).toHaveTextContent(
      "Os potes são atendidos na ordem; o que sobra fica livre na conta onde a entrada caiu.",
    )
    expect(textoDe(document.body)).not.toMatch(PARTE)
  })

  it("no editor do plano, os textos e os botões falam em pote", async () => {
    comPlano(PLANO_SALVO)
    render(<SalarioPage />)

    await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Editar plano" }))

    expect(screen.getByRole("button", { name: "Adicionar pote" })).toBeInTheDocument()
    expect(screen.getByLabelText("Nome do pote 1")).toHaveAttribute("placeholder", "Nome do pote")
    expect(textoDe(document.body)).not.toMatch(PARTE)
  })

  it("sem plano, a escolha de modelos fala em potes", async () => {
    comPlano(SEM_PLANO)
    render(<SalarioPage />)

    await screen.findByRole("region", { name: "Escolha do modelo" })
    expect(screen.getByText("Escolha um modelo para seus potes")).toBeInTheDocument()
    expect(textoDe(screen.getByRole("region", { name: "Configuração inicial da partilha" }))).not.toMatch(PARTE)
  })
})
