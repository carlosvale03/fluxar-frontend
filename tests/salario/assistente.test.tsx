import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PlanoDoMes } from "@/components/salario/PlanoDoMes"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { CategoriaADistribuir, EntradaDaJanela, PlanoDoMes as Plano } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { categoriaDoMes, parte, resposta } from "./dados"

// PMES-40: na primeira vez, o assistente abre na seção com "Entradas",
// "Categorias nos potes" e "Previstos" e "Passo N de 3". PMES-41: o passo 1
// só avança com as entradas confirmadas ou o valor esperado. PMES-42: o passo
// 2 mostra "A distribuir" com "Aceitar sugestões". PMES-43: o passo 3 mostra
// os previstos com a origem. PMES-44: "Fazer depois" fecha e mostra o plano.
// PMES-45: concluir mostra a mensagem final.

const auth = vi.hoisted(() => ({ user: null as User | null }))
const estadoDoAuth = () => ({ user: auth.user, isLoading: false, refreshUser: vi.fn() })

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => estadoDoAuth() }))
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

const CASA: CategoriaADistribuir = {
  ...categoriaDoMes({ category: "cat-casa", category_name: "Casa", part: null, forecast: "900.00" }),
  suggested_part: { id: "p-nec", name: "Necessidades" },
  is_new: false,
}

const BOLSA: EntradaDaJanela = {
  id: "e-bolsa",
  date: "2026-10-30",
  description: "Bolsa IC",
  account: "c-nubank",
  account_name: "Nubank",
  category: "cat-bolsa",
  category_name: "Bolsa",
  amount: "4000.00",
  status: "COMPLETED",
  selected: false,
  suggested: true,
  used_in: null,
}

// Novembro de 2026, a primeira vez: a sugestão de entradas ainda não foi
// confirmada e Casa ainda não tem pote
function planoDoMes(trocas: Partial<Plano> = {}): Plano {
  return {
    year: 2026,
    month: 11,
    editable: true,
    is_current_month: true,
    has_plan: true,
    applied: false,
    applied_at: null,
    first_time: true,
    total: "4000.00",
    total_origin: "sugestao",
    incomes: [BOLSA],
    incomes_confirmed: false,
    expected_amount: null,
    to_distribute: [CASA],
    apply_preview: { create: 1, update: 0 },
    parts: [
      {
        id: "p-nec",
        name: "Necessidades",
        amount: "2200.00",
        forecast_total: "400.00",
        free: "1800.00",
        excess: null,
        spent: null,
        deviation: null,
        categories: [categoriaDoMes({ part: "p-nec" })],
      },
    ],
    unassigned: { forecast_total: "0.00", spent: null, deviation: null, categories: [], without_forecast: [] },
    ...trocas,
  }
}

const CONFIRMADO = planoDoMes({ total_origin: "entradas", incomes_confirmed: true })

function comPlano(plano: Plano) {
  get.mockImplementation(((url: string) => {
    if (url === "/salary/month-plan/incomes/") {
      return resposta({ window: { start: "2026-10-01", end: "2026-11-30" }, incomes: [BOLSA] })
    }
    return resposta(plano)
  }) as typeof api.get)
}

function mostrar() {
  return render(<PlanoDoMes temPlano partesDoPlano={[parte({ id: "p-nec", name: "Necessidades" })]} onIrParaPlano={vi.fn()} />)
}

const assistente = () => screen.findByRole("region", { name: "Assistente do plano do mês" })
const continuar = () => screen.getByRole("button", { name: "Continuar" })

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  comPlano(planoDoMes())
  post.mockImplementation((() => resposta({ first_time: false })) as typeof api.post)
  put.mockImplementation((() => resposta(CONFIRMADO)) as typeof api.put)
})

describe("Assistente da primeira vez", { timeout: 15000 }, () => {
  it("com first_time, abre no passo 1 com os três passos", async () => {
    mostrar()
    const secao = await assistente()

    expect(within(secao).getByText("Passo 1 de 3")).toBeInTheDocument()
    const passos = within(secao).getByRole("list", { name: "Passos do assistente" })
    expect(within(passos).getAllByRole("listitem").map((p) => p.textContent)).toEqual([
      "1Entradas",
      "2Categorias nos potes",
      "3Previstos",
    ])
    expect(within(passos).getAllByRole("listitem")[0]).toHaveAttribute("aria-current", "step")
    // O passo 1 mostra a escolha de entradas do mês, com a sugestão
    expect(within(secao).getByText("Sugestão: confirme as entradas")).toBeInTheDocument()
    expect(within(secao).getByRole("button", { name: "Escolher entradas" })).toBeInTheDocument()
    // O plano em si fica para depois
    expect(screen.queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
  })

  it("não avança sem confirmar as entradas; confirmar libera o passo 2", async () => {
    mostrar()
    await assistente()

    expect(continuar()).toBeDisabled()
    expect(screen.getByText("Confirme as entradas ou informe o valor esperado para seguir.")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Escolher entradas" }))
    await userEvent.click(await screen.findByRole("button", { name: "Confirmar entradas" }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/incomes/", { year: 2026, month: 11, transactions: ["e-bolsa"] }),
    )
    await vi.waitFor(() => expect(continuar()).toBeEnabled())
  })

  it("o valor esperado informado também libera o passo 2", async () => {
    comPlano(planoDoMes({ total: "4437.00", total_origin: "informado", expected_amount: "4437.00", incomes: [] }))
    mostrar()
    await assistente()

    expect(continuar()).toBeEnabled()
  })

  it("o passo 2 mostra as categorias a distribuir com \"Aceitar sugestões\"", async () => {
    comPlano(CONFIRMADO)
    mostrar()
    await assistente()

    await userEvent.click(continuar())

    expect(screen.getByText("Passo 2 de 3")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "A distribuir (1)" })).toBeInTheDocument()
    expect(screen.getByText("Sugerido: Necessidades")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Aceitar sugestões" }))
    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/category-parts/accept-suggestions/"))
  })

  it("o passo 3 mostra os previstos com a origem de cada um", async () => {
    comPlano(CONFIRMADO)
    mostrar()
    await assistente()

    await userEvent.click(continuar())
    await userEvent.click(continuar())

    expect(screen.getByText("Passo 3 de 3")).toBeInTheDocument()
    const lista = screen.getByRole("list", { name: "Previstos de Necessidades" })
    const mercado = within(lista).getByRole("listitem", { name: "Mercado" })
    expect(within(mercado).getByText("Média de ago a out")).toBeInTheDocument()
    // O MoneyInput formata com o espaço não separável do pt-BR
    expect(within(mercado).getByLabelText<HTMLInputElement>("Previsto de Mercado").value).toMatch(/^R\$\s400,00$/)
  })

  it("\"Fazer depois\" fecha o assistente, chama a rota e mostra o plano", async () => {
    mostrar()
    await assistente()

    await userEvent.click(screen.getByRole("button", { name: "Fazer depois" }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/month-plan/wizard/"))
    await vi.waitFor(() => expect(screen.queryByRole("region", { name: "Assistente do plano do mês" })).not.toBeInTheDocument())
    expect(screen.getByRole("region", { name: "Salário de novembro" })).toBeInTheDocument()
    expect(screen.queryByText("Configuração salva. Nos próximos meses é só conferir e aplicar.")).not.toBeInTheDocument()
  })

  it("concluir mostra o plano com \"Configuração salva. Nos próximos meses é só conferir e aplicar.\"", async () => {
    comPlano(CONFIRMADO)
    mostrar()
    await assistente()

    await userEvent.click(continuar())
    await userEvent.click(continuar())
    await userEvent.click(screen.getByRole("button", { name: "Concluir" }))

    expect(await screen.findByText("Configuração salva. Nos próximos meses é só conferir e aplicar.")).toBeInTheDocument()
    expect(post).toHaveBeenCalledWith("/salary/month-plan/wizard/")
    expect(screen.queryByRole("region", { name: "Assistente do plano do mês" })).not.toBeInTheDocument()
  })

  it("com first_time falso, não abre", async () => {
    comPlano(planoDoMes({ first_time: false }))
    mostrar()

    expect(await screen.findByRole("region", { name: "Salário de novembro" })).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Assistente do plano do mês" })).not.toBeInTheDocument()
    expect(screen.queryByText("Passo 1 de 3")).not.toBeInTheDocument()
  })
})
