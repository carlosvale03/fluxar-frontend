import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CategoriaDoPlano, type OpcaoDePote } from "@/components/salario/CategoriaDoPlano"
import { api } from "@/services/apiClient"
import type { CategoriaDoPlanoDoMes } from "@/types/salario"

import { categoriaDoMes, resposta } from "./dados"

// PMES-59: o quadrado com o ícone e a cor da categoria, ou a inicial.
// PMES-53: a origem do previsto abaixo do nome. PMES-38 e PMES-39: "Usar
// R$ X de {mês}" grava o ajuste do mês. PMES-28 e PMES-29 (PLANO-32):
// realizado e desvio só com gasto. PMES-19 e PMES-20: "Mudar de pote".
// PMES-33 (PLANO-21): o nome abre os certos por origem e os planejados.
// PLANO-24: ajustar o previsto só no mês. PLANO-25: mês passado só leitura.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const put = vi.mocked(api.put)

const POTES: OpcaoDePote[] = [
  { id: "p-ess", name: "Necessidades", indice: 0, free: "320.00", excess: "0.00" },
  { id: "p-div", name: "Diversão", indice: 1, free: "-50.00", excess: "50.00" },
]
const NOVEMBRO = { year: 2026, month: 11 }
const PLANO_RELIDO = {
  year: 2026,
  month: 11,
  editable: true,
  is_current_month: true,
  has_plan: true,
  applied: false,
  applied_at: null,
  first_time: false,
}

const onPlano = vi.fn()
const onMovida = vi.fn()

function mostrar(categoria: CategoriaDoPlanoDoMes, { editavel = true }: { editavel?: boolean } = {}) {
  render(
    <ul>
      <CategoriaDoPlano
        categoria={categoria}
        potes={POTES}
        mes={NOVEMBRO}
        editavel={editavel}
        onPlano={onPlano}
        onMovida={onMovida}
      />
    </ul>,
  )
  return screen.getByRole("listitem", { name: categoria.category_name })
}

const quadrado = (linha: HTMLElement) => linha.querySelector<HTMLElement>("[data-quadrado-da-categoria]")!

beforeEach(() => {
  vi.clearAllMocks()
  put.mockImplementation(((url: string, corpo: unknown) =>
    resposta(url === "/salary/category-parts/" ? corpo : PLANO_RELIDO)) as typeof api.put)
})

describe("Linha da categoria no plano do mês", () => {
  it("o quadrado usa o ícone e a cor da categoria", () => {
    const linha = mostrar(categoriaDoMes({ category_icon: "ShoppingCart", category_color: "#3ED6A0" }))

    const marca = quadrado(linha)
    expect(marca.querySelector("svg")).toHaveAttribute("data-icone", "ShoppingCart")
    expect(marca.style.color).toBe("rgb(62, 214, 160)")
    expect(marca.style.backgroundColor).toContain("15%")
  })

  it("sem ícone nem cor, o quadrado é neutro e mostra a inicial do nome", () => {
    const linha = mostrar(categoriaDoMes({ category_name: "Lanche", category_icon: null, category_color: null }))

    const marca = quadrado(linha)
    expect(marca).toHaveTextContent("L")
    expect(marca.querySelector("svg")).toBeNull()
    expect(marca.style.color).toBe("")
    expect(marca).toHaveClass("text-fg-secondary")
  })

  it("o nome da categoria fica em 15px e peso 600", () => {
    const linha = mostrar(categoriaDoMes())

    expect(within(linha).getByRole("button", { name: "Detalhes de Mercado" })).toHaveClass("text-[15px]", "font-semibold")
  })

  it.each([
    ["media", "Média de ago a out"],
    ["certos", "Baseado nos gastos certos do mês"],
    ["ajuste", "Ajustado neste mês"],
    ["sem_media", "Sem histórico recente suficiente"],
  ] as const)("a origem \"%s\" aparece como \"%s\"", (origem, texto) => {
    const linha = mostrar(categoriaDoMes({ forecast_origin: origem }))

    expect(within(linha).getByText(texto)).toBeInTheDocument()
  })

  it("sem Rota aplicada (without_budget), avisa em vez de mostrar ajuste falso", () => {
    const linha = mostrar(categoriaDoMes({ forecast_origin: "media", without_budget: true }))

    expect(within(linha).getByText("Ainda não aplicado nas Rotas")).toBeInTheDocument()
  })

  it("com histórico curto, a média diz só os meses que a formam", () => {
    const linha = mostrar(
      categoriaDoMes({
        average_months: [
          { year: 2026, month: 9, spent: "100.00" },
          { year: 2026, month: 10, spent: "120.00" },
        ],
      }),
    )

    expect(within(linha).getByText("Média de set a out")).toBeInTheDocument()
  })

  // AD-066: o mês com gasto acima de 3 vezes a mediana fica fora da média
  it('com mês atípico, a origem diz "Média sem outubro: gasto atípico (Moto R$ 23.223,00)"', () => {
    const linha = mostrar(
      categoriaDoMes({
        category_name: "Transporte",
        average: "310.00",
        average_months: [
          { year: 2026, month: 8, spent: "300.00" },
          { year: 2026, month: 9, spent: "320.00" },
          { year: 2026, month: 10, spent: "23523.00", excluded: true },
        ],
        atypical: { year: 2026, month: 10, description: "Moto", amount: "23223.00" },
      }),
    )

    const origem = within(linha).getByText(/^Média sem outubro/)
    expect((origem.textContent ?? "").replace(/ /g, " ")).toBe("Média sem outubro: gasto atípico (Moto R$ 23.223,00)")
    expect(linha).not.toHaveTextContent("Média de ago a out")
  })

  it("\"Usar R$ 250,00 de outubro\" pelo menu grava o limite do mês passado como ajuste do mês", async () => {
    const linha = mostrar(categoriaDoMes({ forecast: "234.00", last_month: { year: 2026, month: 10, amount: "250.00" } }))

    await userEvent.click(within(linha).getByRole("button", { name: "Ações de Mercado" }))
    await userEvent.click(await screen.findByRole("button", { name: /^Usar R\$\s250,00 de outubro$/ }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/forecast/", { year: 2026, month: 11, category: "cat-mercado", value: "250.00" }),
    )
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledWith(PLANO_RELIDO))
  })

  it("sem Rota no mês passado, não oferece o valor dele", () => {
    const linha = mostrar(categoriaDoMes({ last_month: null }))

    expect(within(linha).queryByRole("button", { name: /^Usar / })).not.toBeInTheDocument()
  })

  it("editar o previsto chama o ajuste do mês com o valor digitado", async () => {
    mostrar(categoriaDoMes())

    const previsto = screen.getByLabelText("Previsto de Mercado")
    await userEvent.clear(previsto)
    await userEvent.type(previsto, "45000")
    await userEvent.tab()

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/forecast/", { year: 2026, month: 11, category: "cat-mercado", value: "450.00" }),
    )
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledWith(PLANO_RELIDO))
  })

  it("o erro do valor do previsto aparece junto do campo", async () => {
    put.mockRejectedValue({ response: { status: 400, data: { value: ["Informe um valor entre zero e R$ 9.999.999.999,99."] } } })
    mostrar(categoriaDoMes())

    const previsto = screen.getByLabelText("Previsto de Mercado")
    await userEvent.clear(previsto)
    await userEvent.type(previsto, "99999999999")
    await userEvent.tab()

    await vi.waitFor(() =>
      expect(screen.getByLabelText("Previsto de Mercado")).toHaveAccessibleDescription(
        "Informe um valor entre zero e R$ 9.999.999.999,99.",
      ),
    )
    expect(onPlano).not.toHaveBeenCalled()
  })

  it("\"Mudar de pote\" pelo menu abre a lista com o pote atual marcado e grava a escolha", async () => {
    const linha = mostrar(categoriaDoMes({ part: "p-ess" }))

    await userEvent.click(within(linha).getByRole("button", { name: "Ações de Mercado" }))
    await userEvent.click(await screen.findByRole("button", { name: /Mudar de pote/ }))
    const lista = await screen.findByRole("listbox", { name: "Pote de Mercado" })
    expect(within(lista).getByRole("button", { name: "Necessidades" })).toHaveClass("font-semibold")
    await userEvent.click(within(lista).getByRole("button", { name: "Diversão" }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-mercado", part: "p-div", year: 2026, month: 11 }),
    )
    await vi.waitFor(() => expect(onMovida).toHaveBeenCalledTimes(1))
  })

  it("abrir a categoria mostra os certos separados por origem e os gastos planejados", async () => {
    mostrar(
      categoriaDoMes({
        category: "cat-saude",
        category_name: "Saúde",
        certain_total: "359.80",
        certain: [
          { id: "t-1", description: "Plano de saúde", date: "2026-11-10", amount: "89.90", origin: "recurring" },
          { id: "t-2", description: "Óculos (2/3)", date: "2026-11-03", amount: "210.00", origin: "card_or_installment" },
          { id: "t-3", description: "Consulta", date: "2026-11-20", amount: "59.90", origin: "pending" },
        ],
        planned: [{ id: "g-1", description: "Vacina", amount: "120.00" }],
      }),
    )

    expect(screen.queryByText("Plano de saúde")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Detalhes de Saúde" }))

    const recorrente = screen.getByRole("list", { name: "Recorrente" })
    expect(within(recorrente).getAllByRole("listitem")).toHaveLength(1)
    expect(recorrente).toHaveTextContent("Plano de saúde")
    expect(recorrente).toHaveTextContent("10/11/2026")
    expect(recorrente).toHaveTextContent("R$ 89,90")
    const cartao = screen.getByRole("list", { name: "Cartão ou parcela" })
    expect(cartao).toHaveTextContent("Óculos (2/3)")
    expect(cartao).toHaveTextContent("03/11/2026")
    expect(cartao).toHaveTextContent("R$ 210,00")
    const pendente = screen.getByRole("list", { name: "Pendente" })
    expect(pendente).toHaveTextContent("Consulta")
    expect(pendente).toHaveTextContent("20/11/2026")
    expect(pendente).toHaveTextContent("R$ 59,90")
    const planejados = screen.getByRole("list", { name: "Gastos planejados" })
    expect(planejados).toHaveTextContent("Vacina")
    expect(planejados).toHaveTextContent("R$ 120,00")
  })

  it("com gasto no mês, mostra o que já saiu e o percentual do previsto na linha", () => {
    const linha = mostrar(categoriaDoMes({ spent: "460.00", deviation: 15 }))

    expect(linha).toHaveTextContent(/Já saiu R\$\s460,00 · passou R\$\s60,00/)
  })

  it("com previsto zero, mostra o que já saiu sem percentual de desvio", () => {
    const linha = mostrar(
      categoriaDoMes({ average: "0.00", forecast_origin: "sem_media", forecast: "0.00", spent: "80.00", deviation: null }),
    )

    expect(linha).toHaveTextContent(/Já saiu R\$\s80,00/)
    expect(linha).not.toHaveTextContent("Desvio de")
  })

  it("sem gasto no mês atual, a linha não tem realizado, desvio nem barra", () => {
    const linha = mostrar(categoriaDoMes({ spent: "0.00", deviation: -100 }))

    expect(within(linha).queryByText("Já saiu")).not.toBeInTheDocument()
    expect(linha).not.toHaveTextContent("Desvio de")
    expect(within(linha).queryByRole("meter")).not.toBeInTheDocument()
    expect(within(linha).queryByRole("progressbar")).not.toBeInTheDocument()
  })

  it("fora do mês atual não mostra realizado nem desvio", () => {
    mostrar(categoriaDoMes({ spent: null, deviation: null }))

    expect(screen.queryByText("Já saiu")).not.toBeInTheDocument()
    expect(screen.queryByText(/Desvio de/)).not.toBeInTheDocument()
  })

  // AD-058: depois de aplicar, o previsto é a Rota e pode ficar abaixo dos certos
  it("avisa quando os gastos certos passam do previsto", () => {
    mostrar(categoriaDoMes({ certain_total: "600.00", forecast: "400.00" }))

    expect(screen.getByRole("listitem", { name: "Mercado" })).toHaveTextContent(
      /Os gastos certos já somam R\$\s600,00 \(passam em R\$\s200,00\)/,
    )
  })

  it("não avisa quando os certos cabem no previsto", () => {
    mostrar(categoriaDoMes({ certain_total: "400.00", forecast: "400.00" }))

    expect(screen.queryByText(/Os gastos certos passam/)).not.toBeInTheDocument()
  })

  it("em mês passado mostra o previsto e a origem sem nenhum campo nem botão de mudar", () => {
    const linha = mostrar(
      categoriaDoMes({ forecast: "400.00", last_month: { year: 2026, month: 10, amount: "250.00" } }),
      { editavel: false },
    )

    expect(linha).toHaveTextContent("R$ 400,00")
    expect(linha).toHaveTextContent("Média de ago a out")
    expect(within(linha).queryByRole("textbox")).not.toBeInTheDocument()
    expect(within(linha).queryByRole("button", { name: "Mudar de pote" })).not.toBeInTheDocument()
    expect(within(linha).queryByRole("button", { name: /^Usar / })).not.toBeInTheDocument()
  })

  it("o menu de ações exibe cabeçalho contextual, subtítulo Atual, folga dos potes e botão voltar", async () => {
    const linha = mostrar(
      categoriaDoMes({
        part: "p-ess",
        forecast: "400.00",
        expense_class: { id: "cls-ess", name: "Essencial", color: "#22C55E" },
      }),
    )

    await userEvent.click(within(linha).getByRole("button", { name: "Ações de Mercado" }))

    expect(await screen.findByText(/Previsto R\$\s400,00/)).toBeInTheDocument()
    expect(screen.getByText("Essencial")).toBeInTheDocument()
    expect(screen.getByText("Atual: Necessidades")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: /Mudar de pote/ }))
    const lista = await screen.findByRole("listbox", { name: "Pote de Mercado" })
    expect(lista).toHaveTextContent(/Sobrou R\$\s320,00/)
    expect(lista).toHaveTextContent(/Passou R\$\s50,00/)

    await userEvent.click(screen.getByRole("button", { name: "Voltar" }))
    expect(await screen.findByText("Atual: Necessidades")).toBeInTheDocument()
  })

  it("atualiza o percentual já gasto ao vivo junto ao campo enquanto o usuário digita", async () => {
    const linha = mostrar(categoriaDoMes({ forecast: "100.00", spent: "50.00" }))
    expect(linha).toHaveTextContent(/Já saiu R\$\s50,00 \(50% do previsto\)/)

    const previsto = screen.getByLabelText("Previsto de Mercado")
    await userEvent.clear(previsto)
    await userEvent.type(previsto, "20000")

    // Antes mesmo de perder o foco (blur), a leitura ao lado do input já acompanha
    expect(linha).toHaveTextContent(/Já saiu R\$\s50,00 \(25% do previsto\)/)
  })

  it("os detalhes explicam os meses da média, ausência de gastos certos e trazem ajuda oculta do Zimi", async () => {
    const linha = mostrar(
      categoriaDoMes({
        category_name: "Eletrônicos",
        average: "88.00",
        forecast: "100.00",
        forecast_origin: "ajuste",
        certain_total: "0.00",
        certain: [],
        average_months: [
          { year: 2026, month: 8, spent: "80.00" },
          { year: 2026, month: 9, spent: "96.00" },
          { year: 2026, month: 10, spent: "900.00", excluded: true },
        ],
      }),
    )

    await userEvent.click(within(linha).getByRole("button", { name: "Detalhes de Eletrônicos" }))

    const meses = within(linha).getByRole("list", { name: "Meses da média de Eletrônicos" })
    expect(meses).toHaveTextContent("Fora da curva")
    expect(within(linha).getByText(/Contas recorrentes, parcelas no cartão e pendências/)).toBeInTheDocument()
    expect(within(linha).getByText(/Você ajustou o limite deste mês/)).toBeInTheDocument()

    // Explicação oculta do Zimi abre sob demanda
    expect(screen.queryByText(/Regra do limite:/)).not.toBeInTheDocument()
    await userEvent.click(within(linha).getByRole("button", { name: "Como isso é calculado?" }))
    expect(within(linha).getByText(/Regra do limite:/)).toBeInTheDocument()
  })
})
