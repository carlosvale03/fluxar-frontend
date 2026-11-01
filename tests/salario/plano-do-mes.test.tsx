import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import { PlanoDoMes } from "@/components/salario/PlanoDoMes"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { PlanoDoMes as Plano } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { CATEGORIAS_DE_RECEITA, MODELOS, SEM_PLANO, categoriaDoMes, referencias, resposta } from "./dados"

// PLANO-14: o plano do mês com o total e as partes. PLANO-16: total pela
// estimativa. PLANO-17: sem total, pede o valor esperado. PLANO-25: o mês
// atual e o seguinte se planejam; os anteriores ficam só para leitura.
// PLANO-26: "Aplicar nas Rotas". PLANO-31: travado, diz o recurso que falta.
// Edge Case: sem plano de divisão salvo.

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
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const get = vi.mocked(api.get)
const post = vi.mocked(api.post)
const put = vi.mocked(api.put)

// Novembro de 2026 é o mês atual
function planoDoMes(trocas: Partial<Plano> = {}): Plano {
  return {
    year: 2026,
    month: 11,
    editable: true,
    is_current_month: true,
    has_plan: true,
    applied: false,
    applied_at: null,
    total: "4000.00",
    total_origin: "salario",
    expected_amount: null,
    parts: [
      {
        id: "p-nec",
        name: "Necessidades",
        amount: "2200.00",
        forecast_total: "400.00",
        free: "1800.00",
        excess: "0.00",
        spent: null,
        deviation: null,
        categories: [categoriaDoMes({ part: "p-nec" })],
      },
    ],
    unassigned: { forecast_total: "0.00", spent: null, deviation: null, categories: [], without_forecast: [] },
    ...trocas,
  }
}

// O GET responde pelo mês pedido; sem mês, o atual
function comMeses(meses: Record<string, Plano>) {
  get.mockImplementation(((url: string, config?: { params?: { year: number; month: number } }) => {
    if (url !== "/salary/month-plan/") return resposta([])
    const chave = config?.params ? `${config.params.year}-${config.params.month}` : "2026-11"
    return resposta(meses[chave])
  }) as typeof api.get)
}

const chamadasDoMes = () => get.mock.calls.filter(([url]) => url === "/salary/month-plan/")

const onIrParaPlano = vi.fn()

function mostrar() {
  render(<PlanoDoMes temPlano onIrParaPlano={onIrParaPlano} />)
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  comMeses({ "2026-11": planoDoMes() })
})

describe("Plano do mês na Partilha", { timeout: 15000 }, () => {
  it("mostra o total do mês, a origem e as partes com o previsto e o livre", async () => {
    mostrar()

    const secao = await screen.findByRole("region", { name: "Plano do mês" })
    expect(await within(secao).findByText("Novembro de 2026")).toBeInTheDocument()
    expect(within(secao).getByText("Total do mês").parentElement).toHaveTextContent("R$ 4.000,00")
    const parte = within(secao).getByRole("region", { name: "Necessidades" })
    expect(within(parte).getByText("Valor da parte").parentElement).toHaveTextContent("R$ 2.200,00")
    expect(within(parte).getByText("Livre").parentElement).toHaveTextContent("R$ 1.800,00")
  })

  it("sem plano de divisão salvo, pede o plano e leva até ele, sem buscar o mês", async () => {
    render(<PlanoDoMes temPlano={false} onIrParaPlano={onIrParaPlano} />)

    expect(screen.getByText("Salve um plano de divisão para planejar as partes.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Ir para o plano" }))
    expect(onIrParaPlano).toHaveBeenCalledTimes(1)
    expect(chamadasDoMes()).toHaveLength(0)
  })

  it("se a API diz que não há plano de divisão, mostra a mesma mensagem", async () => {
    comMeses({
      "2026-11": { year: 2026, month: 11, editable: true, is_current_month: true, has_plan: false, applied: false, applied_at: null },
    })
    mostrar()

    expect(await screen.findByText("Salve um plano de divisão para planejar as partes.")).toBeInTheDocument()
  })

  it("na página, sem plano salvo, a seção mostra a mensagem do plano de divisão", async () => {
    const dados: Record<string, unknown> = {
      "/salary/pending/": [],
      "/salary/references/": referencias(),
      "/salary/plan/": SEM_PLANO,
      "/salary/models/": MODELOS,
      "/categories/": CATEGORIAS_DE_RECEITA,
    }
    get.mockImplementation(((url: string) => resposta(dados[url] ?? [])) as typeof api.get)
    render(<SalarioPage />)

    const secao = await screen.findByRole("region", { name: "Plano do mês" })
    expect(await within(secao).findByText("Salve um plano de divisão para planejar as partes.")).toBeInTheDocument()
  })

  // PLANO-09 e PLANO-35: toda categoria do mês recebe padrão e gasto
  // planejado, esteja numa parte, sem parte com previsto ou sem previsto
  describe("categorias do gasto planejado e dos padrões", () => {
    const TODAS = ["Mercado", "Pet", "Presentes"]

    beforeEach(() => {
      const pet = categoriaDoMes({ category: "cat-pet", category_name: "Pet", part: null, pattern: "150.00", forecast: "150.00" })
      const presentes = categoriaDoMes({ category: "cat-presentes", category_name: "Presentes", part: null, pattern: null, forecast: "0.00" })
      const plano = planoDoMes({
        unassigned: { forecast_total: "150.00", spent: null, deviation: null, categories: [pet], without_forecast: [presentes] },
      })
      get.mockImplementation(((url: string) => {
        if (url === "/salary/month-plan/") return resposta(plano)
        if (url === "/salary/spending-patterns/") return resposta({ months_used: 3, patterns: [], suggestions: [] })
        return resposta([])
      }) as typeof api.get)
    })

    const opcoes = async () => (await screen.findAllByRole("option")).map((o) => o.textContent)

    it("o gasto planejado oferece as categorias das partes, as sem parte e as sem previsto", async () => {
      mostrar()

      const secao = await screen.findByRole("region", { name: "Plano do mês" })
      await userEvent.click(await within(secao).findByRole("button", { name: "Novo gasto planejado" }))
      const dialogo = await screen.findByRole("dialog")
      await userEvent.click(within(dialogo).getByLabelText("Categoria"))
      expect(await opcoes()).toEqual(TODAS)
    })

    it("o novo padrão oferece as categorias das partes, as sem parte e as sem previsto", async () => {
      mostrar()

      const secao = await screen.findByRole("region", { name: "Plano do mês" })
      await userEvent.click(await within(secao).findByRole("button", { name: "Padrões de gasto" }))
      await userEvent.click(await screen.findByLabelText("Categoria do novo padrão"))
      expect(await opcoes()).toEqual(TODAS)
    })
  })

  it('com o total pela média do histórico, mostra "Estimativa pela média dos últimos meses"', async () => {
    comMeses({ "2026-11": planoDoMes({ total: "3000.00", total_origin: "estimativa" }) })
    mostrar()

    expect(await screen.findByText("Estimativa pela média dos últimos meses")).toBeInTheDocument()
    expect(screen.getByText("Total do mês").parentElement).toHaveTextContent("R$ 3.000,00")
  })

  it("sem salário nem histórico, pede o valor esperado do mês e o envia", async () => {
    comMeses({ "2026-11": planoDoMes({ total: null, total_origin: null }) })
    put.mockImplementation((() =>
      resposta(planoDoMes({ total: "3500.00", total_origin: "informado", expected_amount: "3500.00" }))) as typeof api.put)
    mostrar()

    await userEvent.type(await screen.findByLabelText("Quanto você espera receber neste mês"), "3500")
    await userEvent.click(screen.getByRole("button", { name: "Salvar valor esperado" }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/", { year: 2026, month: 11, expected_amount: "3500.00" }),
    )
    await vi.waitFor(() => expect(screen.getByText("Total do mês").parentElement).toHaveTextContent("R$ 3.500,00"))
  })

  it("troca entre o mês atual e o seguinte, e não passa do seguinte", async () => {
    comMeses({
      "2026-11": planoDoMes(),
      "2026-12": planoDoMes({ month: 12, is_current_month: false, total: "4100.00" }),
    })
    mostrar()

    await screen.findByText("Novembro de 2026")
    await userEvent.click(screen.getByRole("button", { name: "Próximo mês" }))

    expect(await screen.findByText("Dezembro de 2026")).toBeInTheDocument()
    expect(get).toHaveBeenLastCalledWith("/salary/month-plan/", { params: { year: 2026, month: 12 } })
    expect(screen.getByRole("button", { name: "Próximo mês" })).toBeDisabled()
    expect(screen.getByLabelText("Previsto de Mercado")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }))
    expect(await screen.findByText("Novembro de 2026")).toBeInTheDocument()
  })

  it("mês passado fica só para leitura", async () => {
    comMeses({
      "2026-11": planoDoMes(),
      "2026-10": planoDoMes({ month: 10, editable: false, is_current_month: false }),
    })
    mostrar()

    await screen.findByText("Novembro de 2026")
    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }))

    expect(await screen.findByText("Outubro de 2026")).toBeInTheDocument()
    expect(get).toHaveBeenLastCalledWith("/salary/month-plan/", { params: { year: 2026, month: 10 } })
    expect(screen.getByText("Mês passado: só leitura.")).toBeInTheDocument()
    const secao = screen.getByRole("region", { name: "Plano do mês" })
    expect(within(secao).queryByRole("textbox")).not.toBeInTheDocument()
    expect(within(secao).queryByRole("combobox")).not.toBeInTheDocument()
    expect(within(secao).queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
    expect(within(secao).queryByRole("button", { name: "Novo gasto planejado" })).not.toBeInTheDocument()
  })

  it('"Aplicar nas Rotas" chama a API e mostra o plano aplicado', async () => {
    post.mockImplementation((() =>
      resposta(planoDoMes({ applied: true, applied_at: "2026-11-02T10:00:00-03:00" }))) as typeof api.post)
    mostrar()

    await userEvent.click(await screen.findByRole("button", { name: "Aplicar nas Rotas" }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/month-plan/apply/", { year: 2026, month: 11 }))
    expect(await screen.findByText("Plano aplicado nas Rotas em 02/11/2026.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith("Plano aplicado nas Rotas.")
  })

  it("com as Rotas travadas no plano de assinatura, diz o recurso que falta e não chama a API", async () => {
    auth.user = usuario({ fechados: ["orcamentos"] })
    mostrar()

    const secao = screen.getByRole("region", { name: "Plano do mês" })
    expect(within(secao).getByRole("note")).toHaveTextContent(
      "O plano do mês precisa do recurso Rotas, que não está disponível no seu plano.",
    )
    expect(within(secao).getByRole("link", { name: "Ver planos" })).toHaveAttribute("href", "/planos")
    expect(chamadasDoMes()).toHaveLength(0)
  })

  it("com o 403 de trava da API, diz o recurso que falta", async () => {
    get.mockRejectedValue({
      response: {
        status: 403,
        data: { detail: "Este recurso não está disponível no seu plano.", code: "plan_locked", feature: "orcamentos" },
      },
    })
    mostrar()

    expect(await screen.findByRole("note")).toHaveTextContent(
      "O plano do mês precisa do recurso Rotas, que não está disponível no seu plano.",
    )
  })
})
