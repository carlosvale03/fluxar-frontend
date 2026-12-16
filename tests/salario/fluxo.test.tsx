import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { CategoriaADistribuir, PlanoDoMes } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import {
  CATEGORIAS_DE_RECEITA,
  CONTAS,
  METAS,
  MODELOS,
  PLANO_SALVO,
  categoriaDoMes,
  entradaDoMes,
  planoDoMes,
  referencias,
  resposta,
  revisao,
} from "./dados"

// Fluxo da Partilha nas etapas 2 a 4, pela página: navegação por etapa,
// seletor do mês (PLANO-25, PMES-14), entradas inline, potes recolhidos com
// "Categorias sem pote" no topo, aplicação nas Rotas e trava de plano.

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

// Novembro com a Bolsa IC de R$ 4.000,00 e Mercado em Essenciais
const BOLSA = entradaDoMes({ id: "e-bolsa", description: "Bolsa IC", amount: "4000.00", date: "2026-10-30", account_name: "Nubank" })

function novembro(trocas: Partial<PlanoDoMes> = {}): PlanoDoMes {
  const base = planoDoMes({ total: "4000.00", incomes: [BOLSA], apply_preview: { create: 1, update: 0 } })
  return {
    ...base,
    parts: base.parts!.map((p) =>
      p.id === "p-ess" ? { ...p, forecast_total: "400.00", free: "1100.00", categories: [categoriaDoMes({ part: "p-ess" })] } : p,
    ),
    ...trocas,
  }
}

// O GET do mês responde pelo mês pedido; sem mês, o atual. Os outros, pela rota
function comMeses(meses: Record<string, PlanoDoMes>, extra: Record<string, unknown> = {}) {
  const dados: Record<string, unknown> = {
    "/salary/references/": referencias(),
    "/salary/plan/": PLANO_SALVO,
    "/salary/models/": MODELOS,
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS_DE_RECEITA,
    ...extra,
  }
  get.mockImplementation(((url: string, config?: { params?: { year: number; month: number } }) => {
    if (url !== "/salary/month-plan/") return resposta(dados[url] ?? [])
    const chave = config?.params?.year ? `${config.params.year}-${config.params.month}` : "2026-11"
    return resposta(meses[chave])
  }) as typeof api.get)
}

const chamadasDoMes = () => get.mock.calls.filter(([url]) => url === "/salary/month-plan/")
const etapa = (nome: string) => screen.getByRole("region", { name: nome })
const salario = () => screen.getByRole("region", { name: "Salário de novembro" })
const irPara = async (nome: string) => {
  const nav = await screen.findByRole("navigation", { name: "Etapas do mês" })
  await userEvent.click(within(nav).getByRole("link", { name: new RegExp(`^${nome}`) }))
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  comMeses({ "2026-11": novembro() })
})

describe("Fluxo do mês na Partilha", { timeout: 15000 }, () => {
  it("a etapa 2 mostra o total em destaque, a entrada em linha e o mapa visual sob demanda", async () => {
    render(<SalarioPage />)
    await irPara("Entradas")

    await screen.findByRole("region", { name: "Salário de novembro" })
    expect(salario().querySelector(".display-xl")).toHaveTextContent("R$ 4.000,00")
    const bolsa = within(within(salario()).getByRole("list", { name: "Entradas do total" })).getByRole("listitem", { name: "Bolsa IC" })
    expect(bolsa).toHaveTextContent("30/10")
    expect(bolsa).toHaveTextContent("Nubank")
    expect(bolsa).toHaveTextContent("R$ 4.000,00")
    expect(bolsa).toHaveTextContent("A dividir")

    await userEvent.click(within(salario()).getByRole("button", { name: "Ver mapa visual do salário" }))
    expect(within(salario()).getByRole("img", { name: /^O salário de R\$\s4\.000,00 vem de Bolsa IC/ })).toBeInTheDocument()
  })

  it('"Escolher entradas", no cabeçalho da etapa 2, abre a lista de entradas do mês', async () => {
    comMeses({ "2026-11": novembro() }, { "/salary/month-plan/incomes/": { window: { start: "2026-10-01", end: "2026-11-30" }, incomes: [] } })
    render(<SalarioPage />)
    await irPara("Entradas")

    await screen.findByRole("region", { name: "Salário de novembro" })
    await userEvent.click(within(etapa("Entradas")).getByRole("button", { name: "Escolher entradas" }))

    expect(await screen.findByRole("dialog", { name: "Entradas de novembro" })).toBeInTheDocument()
    await vi.waitFor(() => expect(get).toHaveBeenCalledWith("/salary/month-plan/incomes/", { params: { year: 2026, month: 11 } }))
  })

  it('com o total pelas entradas sugeridas, confirma inline em 1 clique', async () => {
    comMeses({ "2026-11": novembro({ total: "3000.00", total_origin: "sugestao", incomes_confirmed: false }) })
    post.mockImplementation((() => resposta(novembro({ total: "3000.00", total_origin: "entradas", incomes_confirmed: true }))) as typeof api.post)
    render(<SalarioPage />)

    expect(await screen.findByRole("note")).toHaveTextContent(/Sugestão:/)
    expect(salario()).toHaveTextContent("R$ 3.000,00")
    await userEvent.click(within(salario()).getByRole("button", { name: "Confirmar estas entradas" }))

    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith("/salary/month-plan/incomes/confirm-suggested/", { year: 2026, month: 11 }),
    )
  })

  it("sem entradas nem valor esperado, pede o valor esperado do mês e o envia", async () => {
    comMeses({ "2026-11": novembro({ total: null, total_origin: null, incomes: [], incomes_confirmed: false }) })
    put.mockImplementation((() =>
      resposta(novembro({ total: "3500.00", total_origin: "informado", incomes: [], incomes_confirmed: false, expected_amount: "3500.00" }))) as typeof api.put)
    render(<SalarioPage />)

    expect(await screen.findByText("Escolha as entradas que pagam novembro.")).toBeInTheDocument()
    expect(within(etapa("Entradas")).getByText("Escolha as entradas")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Ainda não recebi: informar valor esperado" }))
    await userEvent.type(screen.getByLabelText("Quanto você espera receber em novembro"), "350000")
    await userEvent.click(screen.getByRole("button", { name: "Salvar valor esperado" }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/", { year: 2026, month: 11, expected_amount: "3500.00" }),
    )
    await vi.waitFor(() => expect(salario()).toHaveTextContent("R$ 3.500,00"))
    await userEvent.click(within(salario()).getByRole("button", { name: "Ver mapa visual do salário" }))
    expect(within(salario()).getByRole("img", { name: /vem de Valor esperado/ })).toBeInTheDocument()
  })

  it('na etapa 3, "Categorias sem pote" fica no topo num bloco tingido, depois os potes e "Fora dos potes"', async () => {
    const lanche: CategoriaADistribuir = {
      ...categoriaDoMes({ category: "cat-lanche", category_name: "Lanche", part: null, forecast: "56.00" }),
      suggested_part: null,
      is_new: false,
    }
    const pet = categoriaDoMes({ category: "cat-pet", category_name: "Pet", part: null, forecast: "150.00" })
    comMeses({
      "2026-11": novembro({
        to_distribute: [lanche],
        unassigned: { forecast_total: "150.00", spent: null, deviation: null, categories: [pet], without_forecast: [] },
      }),
    })
    render(<SalarioPage />)

    const titulo = await screen.findByRole("heading", { name: "Categorias sem pote (1)" })
    const bloco = titulo.closest("section")!
    expect(bloco).toHaveClass("bg-info/6")
    expect(bloco.className).not.toMatch(/border-dashed/)
    const potes = within(etapa("Potes")).getByRole("group", { name: "Potes do mês" })
    expect(bloco.compareDocumentPosition(potes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(potes).getByText("Potes de gastos do mês")).toBeInTheDocument()
    expect(within(potes).getByText("Potes de guardar e investir")).toBeInTheDocument()
    const regioes = Array.from(
      potes.querySelectorAll<HTMLElement>("[data-pote-id] > section, section[aria-label='Fora dos potes']"),
    ).map((r) => r.getAttribute("aria-label"))
    expect(regioes).toEqual(["Essenciais", "Dispensáveis", "Guardar", "Fora dos potes"])
    expect(within(etapa("Potes")).getByText("1 categoria a distribuir")).toBeInTheDocument()
  })

  it('os potes vazios ficam numa linha compacta, e o pote com categoria mostra "Já saiu" quando houver gasto', async () => {
    const base = novembro()
    comMeses({
      "2026-11": {
        ...base,
        parts: base.parts!.map((p) => (p.id === "p-ess" ? { ...p, spent: "120.00" } : p)),
      },
    })
    render(<SalarioPage />)
    await irPara("Potes")

    const potes = await within(etapa("Potes")).findByRole("group", { name: "Potes do mês" })
    expect(within(potes).getByRole("region", { name: "Guardar" })).toHaveAttribute("data-pote-vazio")
    expect(within(potes).getByRole("region", { name: "Guardar" })).toHaveTextContent("Guardado na meta Viagem")
    expect(within(potes).getByRole("region", { name: "Guardar" })).not.toHaveTextContent("Sem categorias")
    expect(within(potes).getByRole("button", { name: /^Essenciais:/ })).toHaveTextContent("Já saiu R$ 120,00")
  })

  it('"Médias de gasto" e "Novo gasto planejado" ficam no cabeçalho da etapa 3; o gasto oferece todas as categorias do mês', async () => {
    const pet = categoriaDoMes({ category: "cat-pet", category_name: "Pet", part: null, average: "150.00", forecast: "150.00" })
    const presentes = categoriaDoMes({
      category: "cat-presentes",
      category_name: "Presentes",
      part: null,
      average: "0.00",
      forecast_origin: "sem_media",
      forecast: "0.00",
    })
    comMeses({
      "2026-11": novembro({
        unassigned: { forecast_total: "150.00", spent: null, deviation: null, categories: [pet], without_forecast: [presentes] },
      }),
    })
    render(<SalarioPage />)
    await irPara("Potes")

    await within(etapa("Potes")).findByRole("group", { name: "Potes do mês" })
    const cabecalho = etapa("Potes").querySelector("header")!
    expect(within(cabecalho).getByRole("button", { name: "Médias de gasto" })).toBeInTheDocument()
    await userEvent.click(within(cabecalho).getByRole("button", { name: "Novo gasto planejado" }))
    const dialogo = await screen.findByRole("dialog")
    await userEvent.click(within(dialogo).getByLabelText("Categoria"))
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["Mercado", "Pet", "Presentes"])
  })

  it("troca entre o mês atual e o seguinte, e não passa do seguinte", async () => {
    comMeses({
      "2026-11": novembro(),
      "2026-12": novembro({ month: 12, is_current_month: false, total: "4100.00" }),
    })
    render(<SalarioPage />)

    await screen.findByRole("region", { name: "Limites nas Rotas" })
    await userEvent.click(screen.getByRole("button", { name: "Próximo mês" }))

    expect(await screen.findByText("Dezembro de 2026")).toBeInTheDocument()
    expect(get).toHaveBeenLastCalledWith("/salary/month-plan/", {
      params: { year: 2026, month: 12, include: "undoable_divisions,insights" },
    })
    expect(screen.getByRole("button", { name: "Próximo mês" })).toBeDisabled()

    await irPara("Potes")
    await userEvent.click(await screen.findByRole("button", { name: /^Essenciais:/ }))
    expect(screen.getByLabelText("Previsto de Mercado")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }))
    expect(await screen.findByText("Novembro de 2026")).toBeInTheDocument()
  })

  it("mês passado fica só para leitura", async () => {
    comMeses({
      "2026-11": novembro(),
      "2026-10": novembro({ month: 10, editable: false, is_current_month: false }),
    })
    render(<SalarioPage />)

    await screen.findByRole("region", { name: "Limites nas Rotas" })
    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }))

    expect(await screen.findByText("Outubro de 2026")).toBeInTheDocument()
    expect(get).toHaveBeenLastCalledWith("/salary/month-plan/", {
      params: { year: 2026, month: 10, include: "undoable_divisions,insights" },
    })
    expect(screen.getAllByText("Mês passado: só leitura.").length).toBeGreaterThanOrEqual(1)
    await irPara("Aplicação")
    expect(within(etapa("Aplicação")).queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()

    await irPara("Potes")
    const potes = etapa("Potes")
    await userEvent.click(within(potes).getByRole("button", { name: /^Essenciais:/ }))
    expect(within(potes).getByRole("listitem", { name: "Mercado" })).toBeInTheDocument()
    expect(within(potes).queryByRole("textbox")).not.toBeInTheDocument()
    expect(within(potes).queryByRole("button", { name: /Adicionar categorias/ })).not.toBeInTheDocument()
    expect(within(potes).queryByRole("button", { name: "Novo gasto planejado" })).not.toBeInTheDocument()

    await irPara("Entradas")
    expect(within(etapa("Entradas")).getByRole("button", { name: "Ver entradas" })).toBeInTheDocument()
  })

  it('"Aplicar nas Rotas" da etapa 4 aplica os limites e avança para a nova aba Transações sem criar transações', async () => {
    post.mockImplementation(((url: string) => {
      if (url === "/salary/month-plan/apply/") {
        return resposta(novembro({ applied: true, applied_at: "2026-11-02T10:00:00-03:00", apply_preview: { create: 0, update: 0 } }))
      }
      if (url === "/salary/divisions/preview/") {
        return resposta(revisao())
      }
      return resposta({})
    }) as typeof api.post)
    render(<SalarioPage />)

    const rotas = await screen.findByRole("region", { name: "Limites nas Rotas" })
    await userEvent.click(within(rotas).getByRole("button", { name: "Aplicar nas Rotas" }))
    const previa = await screen.findByRole("dialog")
    expect(previa).toHaveTextContent("Vai criar 1 Rota e atualizar 0")
    await userEvent.click(within(previa).getByRole("button", { name: "Confirmar" }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/month-plan/apply/", { year: 2026, month: 11 }))
    expect(toast.success).toHaveBeenCalledWith("Plano aplicado nas Rotas.")
    expect(await screen.findByRole("region", { name: "Transações" })).toBeInTheDocument()
    expect(await screen.findByText(/Rotas criadas! Revise as transações sugeridas abaixo/)).toBeInTheDocument()
    expect(post.mock.calls.filter(([url]) => url === "/salary/divisions/")).toHaveLength(0)
    expect(
      within(screen.getByRole("region", { name: "Quadro da partilha" })).getByRole("button", { name: "Dividir Bolsa IC" }),
    ).toBeInTheDocument()
  })

  it("com as Rotas travadas no plano de assinatura, as etapas 2 a 4 dizem o recurso que falta e não chamam a API", async () => {
    auth.user = usuario({ fechados: ["orcamentos"] })
    render(<SalarioPage />)

    await screen.findByRole("region", { name: "Entradas" })
    const notas = within(etapa("Entradas")).getAllByRole("note")
    expect(notas[0]).toHaveTextContent("O plano do mês precisa do recurso Rotas, que não está disponível no seu plano.")
    expect(within(etapa("Entradas")).getByRole("link", { name: "Ver planos" })).toHaveAttribute("href", "/planos")
    expect(notas[0].className).not.toMatch(/border-l-/)

    await irPara("Potes")
    expect(within(etapa("Potes")).getByRole("note")).toBeInTheDocument()
    expect(chamadasDoMes()).toHaveLength(0)
  })

  it("com o 403 de trava da API, diz o recurso que falta", async () => {
    get.mockImplementation(((url: string) => {
      if (url === "/salary/month-plan/") {
        return Promise.reject({
          response: {
            status: 403,
            data: { detail: "Este recurso não está disponível no seu plano.", code: "plan_locked", feature: "orcamentos" },
          },
        })
      }
      const dados: Record<string, unknown> = { "/salary/plan/": PLANO_SALVO, "/salary/models/": MODELOS, "/salary/references/": referencias() }
      return resposta(dados[url] ?? [])
    }) as typeof api.get)
    render(<SalarioPage />)

    await irPara("Entradas")
    expect((await within(etapa("Entradas")).findAllByRole("note"))[0]).toHaveTextContent(
      "O plano do mês precisa do recurso Rotas, que não está disponível no seu plano.",
    )
  })
})
