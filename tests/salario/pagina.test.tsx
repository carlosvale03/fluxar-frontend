import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import { Header } from "@/components/layout/header"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { PlanoDoMes } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { CATEGORIAS_DE_RECEITA, CONTAS, METAS, MODELOS, PLANO_SALVO, SEM_PLANO, planoDoMes, referencias, resposta, revisao } from "./dados"

// SALARIO-15 e SALARIO-16: a Partilha fica no menu e, travada, mostra o aviso
// do plano. Fluxo da Partilha (fluxo.md, AD-064): a página é um caminho só,
// Plano → Entradas → Potes → Aplicação, com o indicador "Passo N de 4", a
// barra fixa com a próxima ação e sem as seções antigas.

const auth = vi.hoisted(() => ({ user: null as User | null }))
const navegacao = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), params: new URLSearchParams() }))
const estadoDoAuth = () => ({ user: auth.user, isLoading: false, refreshUser: vi.fn(), logout: vi.fn() })

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navegacao.push, replace: navegacao.replace }),
  usePathname: () => "/salario",
  useSearchParams: () => navegacao.params,
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "light", setTheme: vi.fn() }) }))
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
const post = vi.mocked(api.post)

function comRespostas({ plano = PLANO_SALVO, mes = planoDoMes() }: { plano?: unknown; mes?: PlanoDoMes } = {}) {
  const dados: Record<string, unknown> = {
    "/salary/references/": referencias(),
    "/salary/plan/": plano,
    "/salary/models/": MODELOS,
    "/salary/month-plan/": mes,
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS_DE_RECEITA,
  }
  get.mockImplementation(((url: string) => resposta(dados[url] ?? [])) as typeof api.get)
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

const etapa = (nome: string) => screen.getByRole("region", { name: nome })
const indicador = () => screen.getByRole("navigation", { name: "Etapas do mês" })
const linkDaEtapa = (nome: string) => within(indicador()).getByRole("link", { name: new RegExp(`^${nome}`) })

beforeEach(() => {
  vi.clearAllMocks()
  navegacao.params = new URLSearchParams()
  auth.user = usuario()
  comRespostas()
  post.mockImplementation((() => resposta(revisao())) as typeof api.post)
})

afterEach(() => {
  // @ts-expect-error: volta ao jsdom sem matchMedia
  delete window.matchMedia
})

// A página inteira é pesada no jsdom quando a suíte roda em paralelo
describe("Página da Partilha", { timeout: 15000 }, () => {
  it("o menu de recursos leva à Partilha", () => {
    render(<Header />)

    const [navPrincipal] = screen.getAllByRole("navigation", { name: "Navegação principal" })
    expect(within(navPrincipal).getByRole("link", { name: /Partilha/ })).toHaveAttribute("href", "/salario")
  })

  it("com o recurso travado, mostra o aviso do plano e não chama as rotas", async () => {
    auth.user = usuario({ fechados: ["gestao_do_salario"] })
    render(<SalarioPage />)

    expect(screen.getByText("Este recurso não está disponível no seu plano.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Ver planos" })).toHaveAttribute("href", "/planos")
    expect(get.mock.calls.filter(([url]) => String(url).startsWith("/salary/"))).toHaveLength(0)
  })

  it("monta o painel único e foca na etapa da vez, com h1 só no topo e h2 na etapa ativa", async () => {
    const { container } = render(<SalarioPage />)
    await screen.findByRole("region", { name: "Limites nas Rotas" })

    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Partilha"])
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Aplicação"])
    const secoes = Array.from(container.querySelectorAll("section[data-etapa]")).map((s) => s.id)
    expect(secoes).toEqual(["etapa-aplicacao"])
    expect(screen.getByRole("region", { name: "Quadro da partilha" })).toBeInTheDocument()
    expect(within(etapa("Aplicação")).getByRole("region", { name: "Limites nas Rotas" })).toBeInTheDocument()
    expect(screen.getByText("Novembro de 2026")).toBeInTheDocument()
  })

  it('o indicador mostra "Passo N de 5", o estado de cada etapa e aria-current="step" na da vez', async () => {
    render(<SalarioPage />)
    await screen.findByRole("region", { name: "Limites nas Rotas" })

    expect(indicador()).toHaveTextContent("Passo 4 de 5")
    const estados = within(indicador())
      .getAllByRole("listitem")
      .map((li) => li.getAttribute("data-estado"))
    expect(estados).toEqual(["concluida", "concluida", "concluida", "da-vez", "pendente"])
    expect(linkDaEtapa("Aplicação")).toHaveAttribute("aria-current", "step")
    expect(linkDaEtapa("Plano")).not.toHaveAttribute("aria-current")
    expect(linkDaEtapa("Plano")).toHaveTextContent("Concluída")
    expect(linkDaEtapa("Aplicação")).toHaveTextContent("Falta aplicar nas Rotas")
    expect(etapa("Aplicação")).toHaveAttribute("data-estado", "da-vez")
    expect(within(etapa("Aplicação")).getByText("Falta aplicar nas Rotas")).toBeInTheDocument()
  })

  it("clicar em qualquer etapa no indicador troca a etapa aberta", async () => {
    render(<SalarioPage />)
    await screen.findByRole("region", { name: "Limites nas Rotas" })

    await userEvent.click(linkDaEtapa("Transações"))
    expect(await screen.findByRole("region", { name: "Dinheiro nos potes" })).toBeInTheDocument()
    expect(linkDaEtapa("Transações")).toHaveAttribute("aria-current", "step")

    await userEvent.click(linkDaEtapa("Potes"))
    expect(await screen.findByRole("group", { name: "Potes do mês" })).toBeInTheDocument()
    expect(linkDaEtapa("Potes")).toHaveAttribute("aria-current", "step")

    await userEvent.click(linkDaEtapa("Entradas"))
    expect(await screen.findByRole("region", { name: "Salário de novembro" })).toBeInTheDocument()

    await userEvent.click(linkDaEtapa("Plano"))
    expect(await screen.findByRole("region", { name: "Plano de divisão" })).toBeInTheDocument()
  })

  it("com as entradas a confirmar, a etapa 2 é a da vez e Zimi oferece confirmação rápida", async () => {
    comRespostas({ mes: planoDoMes({ total_origin: "sugestao", incomes_confirmed: false }) })
    render(<SalarioPage />)
    await screen.findByRole("region", { name: "Salário de novembro" })

    expect(indicador()).toHaveTextContent("Passo 2 de 5")
    expect(linkDaEtapa("Entradas")).toHaveAttribute("aria-current", "step")
    expect(within(etapa("Entradas")).getByText("Confirme as entradas")).toBeInTheDocument()
    expect(within(screen.getByRole("region", { name: "Quadro da partilha" })).getByRole("button", { name: "Confirmar entradas" })).toBeInTheDocument()
  })

  it("sem plano salvo, abre o wizard guiado de primeiro uso com simulação em reais e escolha de modelo", async () => {
    comRespostas({ plano: SEM_PLANO, mes: { ...planoDoMes(), has_plan: false } })
    render(<SalarioPage />)

    expect(await screen.findByRole("region", { name: "Configuração inicial da partilha" })).toBeInTheDocument()
    expect(await screen.findByRole("region", { name: "Escolha do modelo" })).toBeInTheDocument()
    expect(screen.getByLabelText("Quanto você ganha (opcional)")).toBeInTheDocument()
    expect(screen.queryByRole("navigation", { name: "Etapas do mês" })).not.toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Resumo do mês" })).not.toBeInTheDocument()
  })

  it("as seções antigas e a barra sticky não existem mais", async () => {
    render(<SalarioPage />)
    await screen.findByRole("region", { name: "Limites nas Rotas" })

    for (const titulo of ["Salário recebido", "Seu plano", "Plano do mês", "Entradas do salário", "Comprometido no mês", "Seu histórico"]) {
      expect(screen.queryByRole("heading", { name: titulo })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole("region", { name: "Resumo do mês" })).not.toBeInTheDocument()
    expect(screen.queryByText("A da vez")).not.toBeInTheDocument()
    expect(screen.queryByRole("list", { name: "Salários a dividir" })).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Valor do salário")).not.toBeInTheDocument()
    expect(screen.queryByText("Simular com")).not.toBeInTheDocument()
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(get.mock.calls.filter(([url]) => url === "/salary/pending/")).toHaveLength(0)
  })

  it('o Zimi copiloto destaca a próxima ação única em ouro e abre a revisão ao dividir', async () => {
    const { unmount } = render(<SalarioPage />)
    const quadro = await screen.findByRole("region", { name: "Quadro da partilha" })
    expect(await within(quadro).findByRole("button", { name: "Aplicar nas Rotas" })).toHaveClass("bg-gold")
    unmount()

    comRespostas({
      mes: planoDoMes({
        applied: true,
        applied_at: "2026-11-01T10:00:00-03:00",
        apply_preview: { create: 0, update: 3 },
      }),
    })
    render(<SalarioPage />)
    const quadroAplicado = await screen.findByRole("region", { name: "Quadro da partilha" })
    const dividir = await within(quadroAplicado).findByRole("button", { name: "Dividir Salário de outubro" })
    expect(dividir).toHaveClass("bg-gold")

    await userEvent.click(dividir)
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith("/salary/divisions/preview/", { receipt: "rec-1", auto_suggest_outflows: true }),
    )
  })

  it("com valor esperado informado (sem sugestão), Zimi abre escolha manual em vez de confirmar sugeridas", async () => {
    comRespostas({
      mes: planoDoMes({
        total: "3500.00",
        total_origin: "informado",
        incomes: [],
        incomes_confirmed: false,
        suggested_income_ids: [],
      }),
    })
    render(<SalarioPage />)
    const quadro = await screen.findByRole("region", { name: "Quadro da partilha" })
    const botao = await within(quadro).findByRole("button", { name: "Escolher entradas" })
    await userEvent.click(botao)

    expect(await screen.findByRole("dialog", { name: "Entradas de novembro" })).toBeInTheDocument()
    expect(post).not.toHaveBeenCalledWith("/salary/month-plan/incomes/confirm-suggested/", expect.anything())
  })

  it("com movimento reduzido, nada é animado", async () => {
    const { unmount } = render(<SalarioPage />)
    await screen.findByRole("region", { name: "Limites nas Rotas" })
    expect(etapa("Aplicação")).toHaveClass("animate-az-enter")
    unmount()

    comMidia("(prefers-reduced-motion: reduce)")
    const reduzida = render(<SalarioPage />)
    await screen.findByRole("region", { name: "Limites nas Rotas" })
    expect(reduzida.container.querySelectorAll('[class*="animate-az-"]')).toHaveLength(0)
    expect(reduzida.container.querySelectorAll('[style*="animation-delay"]')).toHaveLength(0)
  })
})
