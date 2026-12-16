import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { ParteDoPlano, PlanoDoSalario } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { CATEGORIAS_DE_RECEITA, CONTAS, METAS, MODELOS, PLANO_SALVO, parte, planoDoMes, referencias, resposta } from "./dados"

// Fluxo da Partilha, etapa 1: o modelo do plano, a barra de 100% da divisão
// e os potes numa grade de blocos da mesma altura, cada um com a cor, o nome,
// a regra, o destino e a explicação. "Editar plano" abre o editor no mesmo
// lugar, "Cancelar" volta ao plano salvo, e "Trocar de modelo" pede
// confirmação quando há mudanças. A base da barra é o salário do mês; o campo
// "Simular com" saiu (AD-064).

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
const put = vi.mocked(api.put)

// Com `total`, o mês tem o salário confirmado; sem ele, não há plano do mês
function comPlano(plano: PlanoDoSalario, total: string | null = null) {
  const dados: Record<string, unknown> = {
    "/salary/month-plan/": total ? planoDoMes({ total }) : null,
    "/salary/references/": referencias(),
    "/salary/plan/": plano,
    "/salary/models/": MODELOS,
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS_DE_RECEITA,
  }
  get.mockImplementation(((url: string) => resposta(dados[url] ?? [])) as typeof api.get)
}

// 50% na conta do salário, 30% sem destino e R$ 300,00 na Reserva: sobre a
// média de R$ 3.000,00, o fixo sai antes (10%) e os percentuais valem sobre
// R$ 2.700,00 (R$ 1.350,00 e R$ 810,00), com R$ 540,00 (18%) livres
const PLANO_COM_LIVRE: PlanoDoSalario = {
  has_plan: true,
  parts: [
    parte({ id: "p-ess", name: "Essenciais", value: "50.00", destination_type: "SALARY_ACCOUNT", destination_name: "Fica na conta do salário", reference: "ESSENCIAL" }),
    parte({ id: "p-gua", name: "Guardar", value: "30.00" }),
    parte({ id: "p-res", name: "Reserva", rule_type: "FIXED", value: "300.00", destination_type: "ACCOUNT", destination_name: "Reserva", account: "conta-reserva" }),
  ],
  salary_categories: ["cat-salario"],
}

const regiaoDoPlano = async () => {
  await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
  return screen.findByRole("region", { name: "Plano de divisão" })
}
const partes = () => screen.getByRole("list", { name: "Potes do plano" })
const legenda = (nome: string) => within(partes()).getByRole("listitem", { name: nome })
const barra = () => screen.getByRole("img", { name: /^Divisão do salário/ })

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  comPlano(PLANO_SALVO)
  put.mockImplementation(((_url: string, corpo: unknown) => resposta({ ...PLANO_SALVO, ...(corpo as object) })) as typeof api.put)
})

// A página inteira é pesada no jsdom quando a suíte roda em paralelo
describe("Resumo e edição do plano", { timeout: 15000 }, () => {
  it("a etapa 1 diz o modelo do plano, com a obra, ou quantos potes o plano personalizado tem", async () => {
    const { unmount } = render(<SalarioPage />)
    const plano = await regiaoDoPlano()
    expect(plano).toHaveTextContent("Modelo 50/30/20")
    expect(plano).toHaveTextContent("Elizabeth Warren e Amelia Warren Tyagi, All Your Worth (2005)")
    unmount()

    comPlano(PLANO_COM_LIVRE)
    render(<SalarioPage />)
    expect(await regiaoDoPlano()).toHaveTextContent("Modelo Personalizado, com 3 potes")
  })

  it("o plano salvo vira a barra de 100% e uma grade de potes com a cor, a regra, o destino e a explicação", async () => {
    render(<SalarioPage />)
    await regiaoDoPlano()

    expect(barra()).toHaveAccessibleName("Divisão do salário: Essenciais 50%, Dispensáveis 30%, Guardar 20%")
    // A barra vem antes da grade
    expect(barra().compareDocumentPosition(partes()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Blocos da mesma altura, em 1, 2 ou 3 colunas conforme a largura
    expect(partes()).toHaveClass("grid", "grid-cols-1", "sm:auto-rows-fr", "sm:grid-cols-2", "lg:grid-cols-3")
    expect(legenda("Essenciais")).toHaveTextContent("Fica na conta onde a entrada caiu")
    expect(legenda("Essenciais")).toHaveTextContent("50%")
    expect(legenda("Essenciais")).toHaveTextContent(
      "O que você precisa pagar todo mês mesmo se a renda cair: moradia, contas da casa, mercado",
    )
    expect(legenda("Guardar")).toHaveTextContent("Meta Viagem")
    expect(legenda("Guardar")).toHaveTextContent("20%")
    expect(legenda("Guardar")).toHaveTextContent("A meta pede R$ 250,00 por mês até 30/06/2027")
    // A cor do pote na ordem do plano, a mesma das outras etapas
    expect(legenda("Dispensáveis").querySelector(".bg-\\[var\\(--az-serie-2\\)\\]")).not.toBeNull()
    // Fora da edição, nenhum campo dos potes
    expect(screen.queryByLabelText("Percentual de Guardar")).not.toBeInTheDocument()
  })

  it('a explicação longa fica em 3 linhas com "Saber mais", que abre o texto inteiro', async () => {
    render(<SalarioPage />)
    await regiaoDoPlano()

    const texto = within(legenda("Essenciais")).getByText(/^O que você precisa pagar/)
    expect(texto).toHaveClass("line-clamp-3")
    await userEvent.click(within(legenda("Essenciais")).getByRole("button", { name: "Saber mais sobre Essenciais" }))
    expect(texto).not.toHaveClass("line-clamp-3")
    expect(legenda("Essenciais")).toHaveTextContent("Fonte: Elizabeth Warren e Amelia Warren Tyagi")
    expect(within(legenda("Essenciais")).getByRole("button", { name: "Mostrar menos sobre Essenciais" })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
    // A explicação curta não tem "Saber mais"
    expect(within(legenda("Guardar")).queryByRole("button", { name: /Saber mais/ })).not.toBeInTheDocument()
  })

  it("o que não vai para nenhum pote aparece como Livre na barra, e o pote sem destino é avisado", async () => {
    comPlano(PLANO_COM_LIVRE)
    render(<SalarioPage />)
    await regiaoDoPlano()

    expect(barra()).toHaveAccessibleName("Divisão do salário: Essenciais 45%, Guardar 27%, Reserva 10%, Livre 18%")
    expect(within(legenda("Guardar")).getByRole("button", { name: "Escolher para onde vai Guardar" })).toBeInTheDocument()
    expect(within(legenda("Essenciais")).queryByRole("button", { name: /Escolher para onde vai/ })).not.toBeInTheDocument()
    expect(legenda("Reserva")).toHaveTextContent("R$ 300,00")
    // O pote que não é de um modelo diz que foi criado por você
    expect(legenda("Reserva")).toHaveTextContent("Pote criado por você.")
  })

  it("\"Escolher destino\" abre o editor com o foco no destino da parte", async () => {
    comPlano(PLANO_COM_LIVRE)
    render(<SalarioPage />)
    await regiaoDoPlano()

    await userEvent.click(within(legenda("Guardar")).getByRole("button", { name: "Escolher para onde vai Guardar" }))

    const destino = await screen.findByLabelText("Para onde vai Guardar")
    expect(screen.getByRole("button", { name: "Salvar plano" })).toBeInTheDocument()
    await vi.waitFor(() => expect(document.activeElement).toBe(destino))
  })

  it("com uma parte fixa, as prévias tiram o fixo antes e aplicam os percentuais sobre o que sobra", async () => {
    // R$ 500,00 fixos e 50/30/20 com o salário recebido de R$ 3.000,00
    const comFixa: PlanoDoSalario = {
      ...PLANO_SALVO,
      parts: [
        parte({ id: "p-alu", name: "Aluguel", rule_type: "FIXED", value: "500.00", destination_type: "ACCOUNT", destination_name: "Reserva", account: "conta-reserva" }),
        ...PLANO_SALVO.parts,
      ],
    }
    comPlano(comFixa, "3000.00")
    render(<SalarioPage />)
    await regiaoDoPlano()

    // R$ 500,00 de R$ 3.000,00 é 16,67%; os percentuais valem sobre R$ 2.500,00
    await vi.waitFor(() =>
      expect(barra()).toHaveAccessibleName("Divisão do salário: Aluguel 16,67%, Essenciais 41,67%, Dispensáveis 25%, Guardar 16,66%"),
    )
    expect(screen.getByText(/Com o salário de novembro \(R\$\s3\.000,00\)/)).toHaveTextContent("Os percentuais valem sobre o que sobra")
    expect(screen.queryByLabelText("Valor do salário")).not.toBeInTheDocument()

    // No editor, o quanto cada pote recebe sobre o salário do mês, antes de salvar
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))
    expect(within(partes()).getByRole("listitem", { name: "Essenciais" })).toHaveTextContent("Recebe R$ 1.250,00")
    expect(within(partes()).getByRole("listitem", { name: "Dispensáveis" })).toHaveTextContent("Recebe R$ 750,00")
    expect(put).not.toHaveBeenCalled()
    expect(vi.mocked(api.post)).not.toHaveBeenCalled()
  })

  it("sem salário no mês, as prévias usam a média do histórico e dizem isso", async () => {
    render(<SalarioPage />)
    await regiaoDoPlano()

    expect(await screen.findByText(/Com a média do seu salário \(R\$\s3\.000,00\)/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))
    expect(within(partes()).getByRole("listitem", { name: "Essenciais" })).toHaveTextContent("Recebe R$ 1.500,00")
  })

  it("editar muda a barra na hora, e Cancelar volta ao plano salvo sem gravar", async () => {
    render(<SalarioPage />)
    await regiaoDoPlano()
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))
    // Com as outras travadas, baixar Guardar deixa o resto livre
    await userEvent.click(screen.getByRole("button", { name: "Travar Essenciais" }))
    await userEvent.click(screen.getByRole("button", { name: "Travar Dispensáveis" }))

    const percentual = screen.getByLabelText("Percentual de Guardar")
    await userEvent.clear(percentual)
    await userEvent.type(percentual, "10")
    expect(barra()).toHaveAccessibleName("Divisão do salário: Essenciais 50%, Dispensáveis 30%, Guardar 10%, Livre 10%")
    expect(screen.getByText("Soma: 90% · Livre: 10%")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }))

    expect(screen.queryByLabelText("Percentual de Guardar")).not.toBeInTheDocument()
    expect(legenda("Guardar")).toHaveTextContent("20%")
    expect(barra()).toHaveAccessibleName("Divisão do salário: Essenciais 50%, Dispensáveis 30%, Guardar 20%")
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))
    expect(screen.getByLabelText("Percentual de Guardar")).toHaveValue("20")
    expect(put).not.toHaveBeenCalled()
  })

  it("a soma acima de 100% fica em vermelho, com o aviso", async () => {
    render(<SalarioPage />)
    await regiaoDoPlano()
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))
    await userEvent.click(screen.getByRole("button", { name: "Travar Essenciais" }))
    await userEvent.click(screen.getByRole("button", { name: "Travar Dispensáveis" }))

    const percentual = screen.getByLabelText("Percentual de Guardar")
    await userEvent.clear(percentual)
    await userEvent.type(percentual, "60")

    expect(screen.getByText("Soma: 140%")).toHaveClass("text-destructive")
    expect(screen.getByRole("alert")).toHaveTextContent("A soma dos percentuais passa de 100%.")
  })

  it("trocar de modelo a partir do resumo mantém o plano salvo até o novo ser salvo", async () => {
    put.mockImplementation(((_url: string, corpo: unknown) => {
      const enviado = corpo as { parts: Partial<ParteDoPlano>[]; salary_categories: string[] }
      return resposta({
        has_plan: true,
        parts: enviado.parts.map((p, i) => parte({ ...p, id: `nova-${i}` })),
        salary_categories: enviado.salary_categories,
      })
    }) as typeof api.put)
    render(<SalarioPage />)
    await regiaoDoPlano()

    // SALARIO-61: do resumo, a escolha abre com a volta ao plano salvo
    await userEvent.click(screen.getByRole("button", { name: "Trocar de modelo" }))
    expect(screen.getByRole("region", { name: "Escolha do modelo" })).toBeInTheDocument()
    // PMES-22: avisa que as categorias voltam para "A distribuir"
    expect(screen.getByRole("region", { name: "Escolha do modelo" })).toHaveTextContent(
      "As categorias voltam para A distribuir com as sugestões do novo modelo.",
    )
    await userEvent.click(screen.getByRole("button", { name: "Voltar ao meu plano" }))
    expect(legenda("Essenciais")).toHaveTextContent("50%")

    // Escolher outro modelo e cancelar também volta ao plano salvo
    await userEvent.click(screen.getByRole("button", { name: "Trocar de modelo" }))
    await userEvent.click(screen.getByRole("button", { name: "Usar o modelo Seis potes" }))
    expect(screen.getByLabelText("Percentual de Necessidades")).toHaveValue("55")
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(legenda("Essenciais")).toHaveTextContent("50%")
    expect(put).not.toHaveBeenCalled()

    // Só ao salvar o plano novo substitui o antigo
    await userEvent.click(screen.getByRole("button", { name: "Trocar de modelo" }))
    await userEvent.click(screen.getByRole("button", { name: "Usar o modelo Seis potes" }))
    await userEvent.click(screen.getByRole("button", { name: "Salvar plano" }))
    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect((put.mock.calls[0][1] as { parts: { name: string }[] }).parts.map((p) => p.name)).toEqual([
      "Necessidades",
      "Liberdade financeira",
      "Poupança para gastos futuros",
      "Educação",
      "Diversão",
      "Doações",
    ])
    expect(await regiaoDoPlano()).toHaveTextContent("Modelo Seis potes")
  })

  it("trocar de modelo sem mudanças vai direto à escolha", async () => {
    render(<SalarioPage />)
    await regiaoDoPlano()
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))

    await userEvent.click(screen.getByRole("button", { name: "Trocar de modelo" }))

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Escolha do modelo" })).toBeInTheDocument()
  })

  it("trocar de modelo com mudanças pede confirmação antes de descartar", async () => {
    render(<SalarioPage />)
    await regiaoDoPlano()
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))
    await userEvent.clear(screen.getByLabelText("Nome do pote 3"))
    await userEvent.type(screen.getByLabelText("Nome do pote 3"), "Viagem")

    await userEvent.click(screen.getByRole("button", { name: "Trocar de modelo" }))
    let confirmacao = await screen.findByRole("alertdialog")
    expect(within(confirmacao).getByRole("heading", { name: "Trocar de modelo?" })).toBeInTheDocument()
    await userEvent.click(within(confirmacao).getByRole("button", { name: "Continuar editando" }))

    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(screen.getByLabelText("Nome do pote 3")).toHaveValue("Viagem")

    await userEvent.click(screen.getByRole("button", { name: "Trocar de modelo" }))
    confirmacao = await screen.findByRole("alertdialog")
    await userEvent.click(within(confirmacao).getByRole("button", { name: "Trocar de modelo" }))

    expect(await screen.findByRole("region", { name: "Escolha do modelo" })).toBeInTheDocument()
    expect(put).not.toHaveBeenCalled()
  })

  // AD-066: as contas de cada pote, a primeira recebe as transferências
  it('cada pote mostra as contas: a primeira "recebe as transferências", as outras "também guarda"', async () => {
    const reserva = {
      ...PLANO_COM_LIVRE.parts[2],
      accounts: [
        { id: "conta-reserva", name: "Reserva", primary: true },
        { id: "conta-salario", name: "Banco Azul", primary: false },
      ],
      extra_accounts: ["conta-salario"],
    }
    comPlano({ ...PLANO_COM_LIVRE, parts: [PLANO_COM_LIVRE.parts[0], PLANO_COM_LIVRE.parts[1], reserva] })
    render(<SalarioPage />)
    await regiaoDoPlano()

    const contas = within(legenda("Reserva")).getByRole("list", { name: "Contas de Reserva" })
    expect(within(contas).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Reservarecebe as transferências",
      "Banco Azultambém guarda",
    ])
    expect(legenda("Essenciais")).toHaveTextContent("Fica na conta onde a entrada caiu")
  })

  it("no editor, o pote com conta escolhe contas a mais, sem repetir a primeira, e envia extra_accounts", async () => {
    comPlano(PLANO_COM_LIVRE)
    render(<SalarioPage />)
    await regiaoDoPlano()
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))

    const reserva = within(screen.getByRole("list", { name: "Potes do plano" })).getByRole("listitem", { name: "Reserva" })
    // Os potes sem conta não têm a escolha
    expect(screen.queryByRole("button", { name: "Outras contas de Essenciais" })).not.toBeInTheDocument()
    await userEvent.click(within(reserva).getByRole("button", { name: "Outras contas de Reserva" }))
    const caixas = within(reserva).getAllByRole("checkbox")
    // Só as contas ativas, sem a Reserva (a primeira) e sem o cofrinho da meta
    expect(caixas.map((c) => document.querySelector(`label[for="${c.id}"]`)?.textContent)).toEqual(["Banco Azul"])
    await userEvent.click(within(reserva).getByRole("checkbox", { name: "Banco Azul" }))
    expect(within(reserva).getByRole("button", { name: "Outras contas de Reserva" })).toHaveTextContent("Também guarda em 1 conta")
    await userEvent.click(screen.getByRole("button", { name: "Salvar plano" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    const enviadas = (put.mock.calls[0][1] as { parts: Record<string, unknown>[] }).parts
    expect(enviadas[2]).toMatchObject({ name: "Reserva", destination_type: "ACCOUNT", account: "conta-reserva", extra_accounts: ["conta-salario"] })
    expect(enviadas[0].extra_accounts).toEqual([])
  })

  it("o erro das contas a mais aparece no pote certo", async () => {
    comPlano(PLANO_COM_LIVRE)
    put.mockRejectedValue({
      response: { status: 400, data: { parts: [{}, {}, { extra_accounts: ["A conta Banco Azul aparece duas vezes no pote."] }] } },
    })
    render(<SalarioPage />)
    await regiaoDoPlano()
    await userEvent.click(screen.getByRole("button", { name: "Editar plano" }))
    await userEvent.click(screen.getByRole("button", { name: "Salvar plano" }))

    const reserva = within(screen.getByRole("list", { name: "Potes do plano" })).getByRole("listitem", { name: "Reserva" })
    expect(await within(reserva).findByText("A conta Banco Azul aparece duas vezes no pote.")).toBeInTheDocument()
  })
})
