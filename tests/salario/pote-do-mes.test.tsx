import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { corDaParte } from "@/components/salario/BarraDaDivisao"
import { PoteDoMes } from "@/components/salario/PoteDoMes"
import { api } from "@/services/apiClient"
import type { ParteDoPlanoDoMes } from "@/types/salario"

import { categoriaDoMes, resposta } from "./dados"

// PMES-25: o cartão com valor, previsto e livre (PLANO-14). PMES-60: o nível
// do pote na cor dele. PMES-26 e PMES-34: "Passa R$ X" com fundo tingido e
// ícone, aberto, sem borda lateral (PLANO-22). PMES-27: abre e fecha.
// PMES-30: "Já saiu" e barra só com gasto (PLANO-33). PMES-21 e PMES-31: pote
// vazio numa linha compacta. Fluxo da Partilha, etapa 3: a explicação do
// pote, com o botão que abre o texto inteiro. AD-066: o pote de guardar diz
// "Guardado em {conta}", cada pote mostra as contas e quanto já foi
// transferido para ele.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const put = vi.mocked(api.put)

const POTES = [
  { id: "p-nec", name: "Necessidades" },
  { id: "p-div", name: "Diversão" },
]
const NOVEMBRO = { year: 2026, month: 11 }

function pote(trocas: Partial<ParteDoPlanoDoMes> = {}): ParteDoPlanoDoMes {
  return {
    id: "p-nec",
    name: "Necessidades",
    amount: "2000.00",
    forecast_total: "500.00",
    free: "1500.00",
    // O backend manda "0.00" quando o pote não passa do valor
    excess: "0.00",
    spent: null,
    deviation: null,
    categories: [categoriaDoMes({ part: "p-nec", forecast: "500.00" })],
    ...trocas,
  }
}

// Diversão do Independent Test do PMES-26
const DIVERSAO = pote({
  id: "p-div",
  name: "Diversão",
  amount: "470.36",
  forecast_total: "633.90",
  free: "-163.54",
  excess: "163.54",
  categories: [categoriaDoMes({ category: "cat-lazer", category_name: "Lazer", part: "p-div", forecast: "633.90" })],
})

const CATEGORIAS = [
  { id: "cat-mercado", name: "Mercado", part: "p-nec" },
  { id: "cat-lazer", name: "Lazer", part: "p-div" },
  { id: "cat-pet", name: "Pet", part: null },
  { id: "cat-lanche", name: "Lanche", part: undefined },
]

const onMovida = vi.fn()
const props = {
  indice: 0,
  regra: "55%",
  codigoDoModelo: "seis_potes",
  potes: POTES,
  categorias: CATEGORIAS,
  mes: NOVEMBRO,
  editavel: true,
  onPlano: vi.fn(),
  onMovida,
}

const regiao = (nome: string) => screen.getByRole("region", { name: nome })
const semNbsp = (texto: string | null) => (texto ?? "").replace(/ /g, " ")
const resumo = (nome: string) => within(regiao(nome)).getByRole("button", { name: new RegExp(`^${nome}:`) })
// O Intl separa "R$" do valor com espaço sem quebra
const nomeAcessivel = (elemento: HTMLElement) =>
  (elemento.getAttribute("aria-label") ?? "").replace(/ /g, " ")
const nivel = (nome: string) => regiao(nome).querySelector<HTMLElement>("[data-nivel]")!

beforeEach(() => vi.clearAllMocks())

describe("Pote do mês", () => {
  it("mostra o nome, a regra, o valor, o previsto e o livre, fechado sem excesso nem detalhes", () => {
    render(<PoteDoMes parte={pote()} {...props} />)

    const linha = resumo("Necessidades")
    expect(linha).toHaveTextContent("Necessidades")
    expect(linha).toHaveTextContent("55%")
    expect(linha).toHaveTextContent("R$ 2.000,00")
    expect(linha).toHaveTextContent("Previsto R$ 500,00")
    expect(linha).toHaveTextContent("1 categoria")
    expect(linha).toHaveTextContent("Sobrou R$ 1.500,00")
    expect(nomeAcessivel(linha)).toBe("Necessidades: previsto R$ 500,00 de R$ 2.000,00, sobrou R$ 1.500,00")
    expect(linha).toHaveAttribute("aria-expanded", "false")
    expect(regiao("Necessidades")).not.toHaveTextContent("Passa")
    expect(regiao("Necessidades")).not.toHaveTextContent("Saídas do dia a dia: moradia, alimentação, contas e transporte.")
  })

  it("o nível do pote tem a altura da razão previsto sobre valor, na cor do pote", () => {
    render(<PoteDoMes parte={pote()} {...props} indice={1} />)

    // R$ 500 de R$ 2.000: 25% de líquido
    expect(nivel("Necessidades")).toHaveAttribute("data-nivel", "25")
    expect(nivel("Necessidades").style.transform).toBe("translateY(75%)")
    expect(nivel("Necessidades")).toHaveClass(corDaParte(1))
    expect(nivel("Necessidades")).not.toHaveClass("bg-warn")
  })

  it("Diversão com previsto de R$ 633,90 e valor de R$ 470,36 vem aberta, com Passa R$ 163,54 e o nível em alerta", () => {
    render(<PoteDoMes parte={DIVERSAO} {...props} indice={4} />)

    const linha = resumo("Diversão")
    expect(linha).toHaveAttribute("aria-expanded", "true")
    expect(linha).toHaveTextContent("Passou R$ 163,54")
    expect(linha).not.toHaveTextContent("Sobrou")
    expect(within(regiao("Diversão")).getByRole("listitem", { name: "Lazer" })).toBeInTheDocument()
    // Limitado a 100% e na cor de alerta
    expect(nivel("Diversão")).toHaveAttribute("data-nivel", "100")
    expect(nivel("Diversão")).toHaveClass("bg-warn")
    expect(nivel("Diversão")).not.toHaveClass(corDaParte(4))
  })

  it("o aviso de excesso usa fundo tingido e ícone, sem borda colorida só na lateral", () => {
    render(<PoteDoMes parte={DIVERSAO} {...props} />)

    const aviso = regiao("Diversão").querySelector<HTMLElement>("[data-excesso]")!
    expect(aviso).toHaveClass("bg-warn/12")
    expect(aviso.querySelector("svg")).toBeInTheDocument()
    const comListra = regiao("Diversão").parentElement!.querySelectorAll('[class*="border-l-"]')
    expect(comListra).toHaveLength(0)
  })

  it("clicar na linha-resumo abre e fecha as categorias do pote", async () => {
    render(<PoteDoMes parte={pote()} {...props} />)

    expect(within(regiao("Necessidades")).queryByRole("list", { name: "Categorias de Necessidades" })).not.toBeInTheDocument()
    await userEvent.click(resumo("Necessidades"))
    const lista = within(regiao("Necessidades")).getByRole("list", { name: "Categorias de Necessidades" })
    expect(within(lista).getByRole("listitem", { name: "Mercado" })).toBeInTheDocument()
    expect(within(lista).getByLabelText("Previsto de Mercado")).toBeInTheDocument()
    expect(within(lista).getByRole("button", { name: "Ações de Mercado" })).toBeInTheDocument()

    await userEvent.click(resumo("Necessidades"))
    // Fecha com a transição de opacidade e transformação
    await vi.waitFor(() =>
      expect(within(regiao("Necessidades")).queryByRole("list", { name: "Categorias de Necessidades" })).not.toBeInTheDocument(),
    )
  })

  it("ao abrir o pote, mostra a linha curta da explicação do pote, e o botão de informação abre o texto inteiro", async () => {
    render(<PoteDoMes parte={pote()} {...props} />)

    await userEvent.click(resumo("Necessidades"))
    expect(regiao("Necessidades")).toHaveTextContent("Saídas do dia a dia: moradia, alimentação, contas e transporte.")
    await userEvent.click(within(regiao("Necessidades")).getByRole("button", { name: "O que é Necessidades" }))
    const sobre = await screen.findByRole("dialog", { name: "Sobre Necessidades" })
    expect(sobre).toHaveTextContent("Pote do modelo Seis potes, com 55% do salário.")
  })

  it("sem gasto no mês, não mostra o que já saiu nem a barra", async () => {
    render(<PoteDoMes parte={pote({ spent: "0.00" })} {...props} />)

    await userEvent.click(resumo("Necessidades"))
    expect(regiao("Necessidades")).not.toHaveTextContent("Já saiu")
    expect(within(regiao("Necessidades")).queryByRole("img")).not.toBeInTheDocument()
  })

  it('com gasto no mês, mostra "Já saiu R$ X" e a barra humana de previsto × já saiu ao abrir', async () => {
    render(<PoteDoMes parte={pote({ forecast_total: "400.00", spent: "460.00", deviation: 15 })} {...props} />)

    expect(resumo("Necessidades")).toHaveTextContent("Já saiu R$ 460,00")
    await userEvent.click(resumo("Necessidades"))
    expect(nomeAcessivel(within(regiao("Necessidades")).getByRole("img"))).toBe(
      "Já saiu do previsto: R$ 460,00 de R$ 400,00, 15% acima do limite",
    )
    expect(semNbsp(regiao("Necessidades").textContent)).toContain("R$ 460,00 de R$ 400,00 previsto (15% acima)")
  })

  it("com previsto zero, mostra o que já saiu sem percentual de desvio", () => {
    render(<PoteDoMes parte={pote({ forecast_total: "0.00", free: "2000.00", spent: "35.00", categories: [] })} {...props} />)

    expect(regiao("Necessidades")).toHaveTextContent("Já saiu R$ 35,00")
    expect(regiao("Necessidades")).not.toHaveTextContent("Desvio")
    expect(within(regiao("Necessidades")).queryByRole("img")).not.toBeInTheDocument()
  })

  it('pote de guardar é uma linha compacta, "Guardado em Mercado Pago", e "Adicionar categorias" move a escolhida', async () => {
    put.mockImplementation((() => resposta({ category: "cat-lanche", part: "p-div" })) as typeof api.put)
    const mercadoPago = [{ id: "c-mp", name: "Mercado Pago", primary: true }]
    render(
      <PoteDoMes
        parte={pote({ id: "p-div", name: "Diversão", forecast_total: "0.00", categories: [], accounts: mercadoPago })}
        {...props}
      />,
    )

    const linha = regiao("Diversão")
    expect(linha).toHaveAttribute("data-pote-vazio")
    expect(linha).toHaveTextContent("Guardado em Mercado Pago")
    expect(linha).not.toHaveTextContent("Sem categorias")
    expect(within(linha).getByRole("button", { name: "Adicionar categorias a Diversão" })).toHaveTextContent("Adicionar categorias")
    expect(linha).toHaveTextContent("R$ 2.000,00")
    // Sem linha-resumo que abre, sem o nível do pote e sem "0 categorias"
    expect(within(linha).queryByRole("button", { name: /^Diversão:/ })).not.toBeInTheDocument()
    expect(linha.querySelector("[data-nivel]")).not.toBeInTheDocument()
    expect(linha).not.toHaveTextContent("0 categorias")
    await userEvent.click(within(linha).getByRole("button", { name: "Adicionar categorias a Diversão" }))

    // As que não estão no pote, de qualquer lugar
    const lista = await screen.findByRole("list", { name: "Adicionar a Diversão" })
    expect(within(lista).getAllByRole("button").map((b) => b.textContent)).toEqual(["Lanche", "Mercado", "Pet"])
    await userEvent.click(within(lista).getByRole("button", { name: "Lanche" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-lanche", part: "p-div", year: 2026, month: 11 }))
    await vi.waitFor(() => expect(onMovida).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalledWith("Salvo para os próximos meses.")
  })

  it("mês passado não oferece adicionar categorias nem campos de previsto", async () => {
    render(<PoteDoMes parte={pote()} {...props} editavel={false} />)

    await userEvent.click(resumo("Necessidades"))
    expect(within(regiao("Necessidades")).queryByRole("button", { name: "Adicionar categorias" })).not.toBeInTheDocument()
    expect(within(regiao("Necessidades")).queryByRole("textbox")).not.toBeInTheDocument()
  })

  it('o pote de guardar na meta diz "Guardado na meta Viagem", e sem conta, onde a entrada caiu', () => {
    const guardar = pote({ id: "p-gua", name: "Guardar", forecast_total: "0.00", categories: [] })
    const { unmount } = render(
      <PoteDoMes parte={guardar} {...props} destino={{ destination_type: "GOAL", destination_name: "Viagem" }} />,
    )
    expect(regiao("Guardar")).toHaveTextContent("Guardado na meta Viagem")
    unmount()

    render(<PoteDoMes parte={guardar} {...props} destino={{ destination_type: "SALARY_ACCOUNT", destination_name: null }} />)
    expect(regiao("Guardar")).toHaveTextContent("Fica na conta onde a entrada caiu")
  })

  it("mostra as contas do pote ao abrir, a primeira recebe as transferências e as outras também guardam", async () => {
    const contas = [
      { id: "c-inter", name: "Banco Inter", primary: true },
      { id: "c-va", name: "Conta do vale alimentação", primary: false },
    ]
    render(<PoteDoMes parte={pote({ accounts: contas })} {...props} />)

    await userEvent.click(resumo("Necessidades"))
    const lista = within(regiao("Necessidades")).getByRole("list", { name: "Contas de Necessidades" })
    expect(within(lista).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Banco Interrecebe as transferências",
      "Conta do vale alimentaçãotambém guarda",
    ])
  })

  it('com alguma divisão no mês, mostra "R$ X já transferidos de R$ Y" ao abrir; sem divisão, não', async () => {
    const { unmount } = render(<PoteDoMes parte={pote({ transferred: "1200.00" })} {...props} comDivisao />)
    await userEvent.click(resumo("Necessidades"))
    expect(semNbsp(regiao("Necessidades").textContent)).toContain("R$ 1.200,00 já transferidos de R$ 2.000,00")
    unmount()

    render(<PoteDoMes parte={pote({ transferred: "0.00" })} {...props} />)
    await userEvent.click(resumo("Necessidades"))
    expect(regiao("Necessidades")).not.toHaveTextContent("já transferidos")
  })

  // AD-065: o que saiu do pote antes da divisão aparece junto do transferido
  it('com saídas descontadas do pote, mostra "transferidos + já gastos = total de R$ Y" ao abrir', async () => {
    render(<PoteDoMes parte={pote({ transferred: "1666.00", already_spent: "534.00" })} {...props} comDivisao />)

    await userEvent.click(resumo("Necessidades"))
    expect(semNbsp(regiao("Necessidades").textContent)).toContain(
      "R$ 1.666,00 transferidos + R$ 534,00 já gastos = R$ 2.200,00 de R$ 2.000,00",
    )
  })

  it("recolhe categorias sem limite definido quando existem categorias com valor e exibe cabeçalho Limite do mês", async () => {
    const casa = categoriaDoMes({ category: "cat-casa", category_name: "Casa", part: "p-nec", forecast: "500.00" })
    const educacao = categoriaDoMes({ category: "cat-edu", category_name: "Educação", part: "p-nec", forecast: "0.00", spent: null })
    render(<PoteDoMes parte={pote({ categories: [casa, educacao] })} {...props} />)

    await userEvent.click(resumo("Necessidades"))
    const area = regiao("Necessidades")
    expect(within(area).getByText("Limite do mês")).toBeInTheDocument()
    expect(within(area).getByRole("listitem", { name: "Casa" })).toBeInTheDocument()
    expect(within(area).queryByRole("listitem", { name: "Educação" })).not.toBeInTheDocument()

    await userEvent.click(within(area).getByRole("button", { name: /Mostrar 1 sem limite definido/ }))
    expect(within(area).getByRole("listitem", { name: "Educação" })).toBeInTheDocument()
  })

  it("no pote estourado, Zimi sugere reduzir a maior categoria ou mover para o pote com maior folga", () => {
    render(
      <PoteDoMes
        parte={DIVERSAO}
        {...props}
        indice={4}
        poteComMaiorFolga={{ id: "p-nec", name: "Necessidades", free: "1500.00" }}
      />,
    )

    const area = regiao("Diversão")
    expect(semNbsp(area.textContent)).toContain("Passou R$ 163,54 aqui. Tente baixar o limite de Lazer")
    expect(semNbsp(area.textContent)).toContain("ou mova uma categoria para Necessidades (folga de R$ 1.500,00).")
  })

  it("pote de guardar exibe status claro antes de dividir e progresso real após dividir", () => {
    const reserva = pote({
      id: "p-res",
      name: "Reserva de emergência",
      forecast_total: "0.00",
      categories: [],
      transferred: "0.00",
    })
    const { rerender } = render(
      <PoteDoMes parte={reserva} {...props} comDivisao={false} />,
    )

    expect(regiao("Reserva de emergência")).toHaveTextContent("Separado para transferir na etapa Transações.")

    rerender(
      <PoteDoMes
        parte={{ ...reserva, transferred: "1000.00" }}
        {...props}
        comDivisao
      />,
    )
    expect(semNbsp(regiao("Reserva de emergência").textContent)).toContain(
      "R$ 1.000,00 já transferidos de R$ 2.000,00",
    )
  })
})
