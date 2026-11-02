import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import { PlanoDoMes } from "@/components/salario/PlanoDoMes"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { CategoriaADistribuir, PlanoDoMes as Plano } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { CATEGORIAS_DE_RECEITA, MODELOS, SEM_PLANO, categoriaDoMes, parte, referencias, resposta } from "./dados"

// PMES-25: o plano numa coluna, na ordem etapas, total com fluxo, a
// distribuir, potes, fora dos potes e barra de ação. PMES-62: sem animação de
// entrada com movimento reduzido. PMES-07: total pelas entradas sugeridas.
// PLANO-17: sem total, pede o valor esperado. PLANO-25 e PMES-14: o mês atual
// e o seguinte se planejam; os anteriores ficam só para leitura. PLANO-26 e
// PMES-48: "Aplicar nas Rotas" com a prévia. PLANO-31: travado, diz o recurso
// que falta. Edge Case: sem plano de divisão salvo.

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
    first_time: false,
    total: "4000.00",
    total_origin: "entradas",
    incomes: [
      {
        id: "e-bolsa",
        date: "2026-10-30",
        description: "Bolsa IC",
        account: "c-nubank",
        account_name: "Nubank",
        category: "cat-bolsa",
        category_name: "Bolsa",
        amount: "4000.00",
        status: "COMPLETED",
      },
    ],
    incomes_confirmed: true,
    expected_amount: null,
    to_distribute: [],
    apply_preview: { create: 1, update: 0 },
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

// O plano de divisão salvo, para a regra de cada pote
const PARTES_DO_PLANO = [parte({ id: "p-nec", name: "Necessidades", value: "55.00" })]

function mostrar() {
  return render(<PlanoDoMes temPlano partesDoPlano={PARTES_DO_PLANO} onIrParaPlano={onIrParaPlano} />)
}

// O jsdom não tem matchMedia: cada teste diz quais consultas valem
function comMidia(...valem: string[]) {
  window.matchMedia = ((consulta: string) => ({
    matches: valem.includes(consulta),
    media: consulta,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

const salario = () => screen.getByRole("region", { name: "Salário de novembro" })

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  comMeses({ "2026-11": planoDoMes() })
})

afterEach(() => {
  // @ts-expect-error: volta ao jsdom sem matchMedia
  delete window.matchMedia
})

describe("Plano do mês na Partilha", { timeout: 15000 }, () => {
  it("mostra o total do mês e os potes com a regra, o valor, o previsto e o livre", async () => {
    mostrar()

    const secao = await screen.findByRole("region", { name: "Plano do mês" })
    expect(await within(secao).findByText("Novembro de 2026")).toBeInTheDocument()
    expect(salario()).toHaveTextContent("R$ 4.000,00")
    const pote = within(secao).getByRole("region", { name: "Necessidades" })
    const resumo = within(pote).getByRole("button", { name: /^Necessidades:/ })
    expect(resumo).toHaveTextContent("55%")
    expect(resumo).toHaveTextContent("R$ 2.200,00")
    expect(resumo).toHaveTextContent("Previsto R$ 400,00")
    expect(resumo).toHaveTextContent("Livre R$ 1.800,00")
    // No desktop, o pote com categorias vem aberto
    expect(within(pote).getByRole("listitem", { name: "Mercado" })).toBeInTheDocument()
  })

  it("monta numa coluna: etapas, total com fluxo, a distribuir, potes, fora dos potes e barra de ação", async () => {
    const lanche: CategoriaADistribuir = {
      ...categoriaDoMes({ category: "cat-lanche", category_name: "Lanche", part: null, forecast: "56.00" }),
      suggested_part: null,
      is_new: false,
    }
    const pet = categoriaDoMes({ category: "cat-pet", category_name: "Pet", part: null, forecast: "150.00" })
    comMeses({
      "2026-11": planoDoMes({
        to_distribute: [lanche],
        unassigned: { forecast_total: "150.00", spent: null, deviation: null, categories: [pet], without_forecast: [] },
      }),
    })
    const { container } = mostrar()

    await screen.findByText("Novembro de 2026")
    const blocos = Array.from(container.querySelectorAll("[data-bloco]")).map((b) => b.getAttribute("data-bloco"))
    expect(blocos).toEqual(["etapas", "total", "a-distribuir", "potes", "fora-dos-potes"])
    // Todos na mesma coluna, com a barra de ação no fim
    const coluna = container.querySelector("[data-bloco]")!.parentElement!
    expect(coluna).toHaveClass("flex-col")
    expect(coluna.lastElementChild).toBe(screen.getByRole("region", { name: "Resumo do mês" }))

    expect(within(screen.getByRole("list", { name: "Etapas do mês" })).getAllByRole("listitem")).toHaveLength(3)
    expect(within(salario()).getByRole("img", { name: /^O salário de R\$\s4\.000,00 vem de Bolsa IC/ })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "A distribuir (1)" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Fora dos potes" })).toBeInTheDocument()
    // Os blocos entram em sequência, 50ms um depois do outro
    expect(container.querySelector('[data-bloco="total"]')).toHaveClass("animate-az-enter")
    expect(container.querySelector<HTMLElement>('[data-bloco="potes"]')!.style.animationDelay).toBe("150ms")
  })

  it("com movimento reduzido, nenhum bloco tem animação de entrada", async () => {
    comMidia("(prefers-reduced-motion: reduce)")
    const { container } = mostrar()

    await screen.findByText("Novembro de 2026")
    expect(container.querySelectorAll("[data-bloco]").length).toBeGreaterThan(0)
    expect(container.querySelectorAll('[class*="animate-az-"]')).toHaveLength(0)
    expect(container.querySelectorAll('[style*="animation-delay"]')).toHaveLength(0)
  })

  it('"Escolher entradas" abre a lista de entradas do mês', async () => {
    get.mockImplementation(((url: string) => {
      if (url === "/salary/month-plan/incomes/") return resposta({ window: { start: "2026-10-01", end: "2026-11-30" }, incomes: [] })
      if (url === "/salary/month-plan/") return resposta(planoDoMes())
      return resposta([])
    }) as typeof api.get)
    mostrar()

    await screen.findByText("Novembro de 2026")
    await userEvent.click(within(salario()).getByRole("button", { name: "Escolher entradas" }))

    expect(await screen.findByRole("dialog", { name: "Entradas de novembro" })).toBeInTheDocument()
    await vi.waitFor(() => expect(get).toHaveBeenCalledWith("/salary/month-plan/incomes/", { params: { year: 2026, month: 11 } }))
  })

  it('"Confirme as entradas" das etapas também abre a lista', async () => {
    comMeses({ "2026-11": planoDoMes({ total_origin: "sugestao", incomes_confirmed: false }) })
    mostrar()

    await userEvent.click(await screen.findByRole("button", { name: "Confirme as entradas" }))
    expect(await screen.findByRole("dialog", { name: "Entradas de novembro" })).toBeInTheDocument()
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
      "2026-11": {
        year: 2026,
        month: 11,
        editable: true,
        is_current_month: true,
        has_plan: false,
        applied: false,
        applied_at: null,
        first_time: false,
      },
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

  // PLANO-35: toda categoria do mês recebe gasto planejado, esteja numa
  // parte, sem parte com previsto ou sem previsto
  describe("categorias do gasto planejado", () => {
    const TODAS = ["Mercado", "Pet", "Presentes"]

    beforeEach(() => {
      const pet = categoriaDoMes({ category: "cat-pet", category_name: "Pet", part: null, average: "150.00", forecast: "150.00" })
      const presentes = categoriaDoMes({ category: "cat-presentes", category_name: "Presentes", part: null, average: "0.00", forecast_origin: "sem_media", forecast: "0.00" })
      const plano = planoDoMes({
        unassigned: { forecast_total: "150.00", spent: null, deviation: null, categories: [pet], without_forecast: [presentes] },
      })
      get.mockImplementation(((url: string) => {
        if (url === "/salary/month-plan/") return resposta(plano)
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
  })

  // PMES-07: a média do histórico deixou de ser total (AD-060)
  it('com o total pelas entradas sugeridas, mostra "Sugestão: confirme as entradas"', async () => {
    comMeses({ "2026-11": planoDoMes({ total: "3000.00", total_origin: "sugestao" }) })
    mostrar()

    expect(await screen.findByText("Sugestão: confirme as entradas")).toBeInTheDocument()
    expect(salario()).toHaveTextContent("R$ 3.000,00")
  })

  it("sem entradas nem valor esperado, pede o valor esperado do mês e o envia", async () => {
    comMeses({ "2026-11": planoDoMes({ total: null, total_origin: null, incomes: [], incomes_confirmed: false }) })
    put.mockImplementation((() =>
      resposta(planoDoMes({ total: "3500.00", total_origin: "informado", incomes: [], expected_amount: "3500.00" }))) as typeof api.put)
    mostrar()

    expect(await screen.findByText("Escolha as entradas que pagam novembro.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Ainda não recebi: informar valor esperado" }))
    await userEvent.type(screen.getByLabelText("Quanto você espera receber em novembro"), "3500")
    await userEvent.click(screen.getByRole("button", { name: "Salvar valor esperado" }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/", { year: 2026, month: 11, expected_amount: "3500.00" }),
    )
    await vi.waitFor(() => expect(salario()).toHaveTextContent("R$ 3.500,00"))
    // Com o total informado, o fluxo parte do valor esperado
    expect(within(salario()).getByRole("img", { name: /vem de Valor esperado/ })).toBeInTheDocument()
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
    expect(within(secao).getByRole("listitem", { name: "Mercado" })).toBeInTheDocument()
    expect(within(secao).queryByRole("textbox")).not.toBeInTheDocument()
    expect(within(secao).queryByRole("combobox")).not.toBeInTheDocument()
    expect(within(secao).queryByRole("button", { name: "Mudar de pote" })).not.toBeInTheDocument()
    expect(within(secao).queryByRole("button", { name: "Adicionar categorias" })).not.toBeInTheDocument()
    expect(within(secao).queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
    expect(within(secao).queryByRole("button", { name: "Novo gasto planejado" })).not.toBeInTheDocument()
    expect(within(secao).getByRole("button", { name: "Ver entradas" })).toBeInTheDocument()
  })

  it('"Aplicar nas Rotas" mostra a prévia, chama a API e mostra o plano aplicado', async () => {
    post.mockImplementation((() =>
      resposta(planoDoMes({ applied: true, applied_at: "2026-11-02T10:00:00-03:00" }))) as typeof api.post)
    mostrar()

    await userEvent.click(await screen.findByRole("button", { name: "Aplicar nas Rotas" }))
    const previa = await screen.findByRole("dialog")
    expect(previa).toHaveTextContent("Vai criar 1 Rota e atualizar 0")
    await userEvent.click(within(previa).getByRole("button", { name: "Confirmar" }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/month-plan/apply/", { year: 2026, month: 11 }))
    expect(
      await screen.findByText("Aplicado nas Rotas em 02/11/2026. As mudanças vão direto para as Rotas."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith("Plano aplicado nas Rotas.")
    // A etapa Aplicar ganha a marca de concluída
    expect(screen.getByText("Aplicar").closest("li")).toHaveAttribute("data-estado", "concluida")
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
