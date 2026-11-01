import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CategoriaDoPlano } from "@/components/salario/CategoriaDoPlano"
import { api } from "@/services/apiClient"
import type { CategoriaDoPlanoDoMes } from "@/types/salario"

import { categoriaDoMes, resposta } from "./dados"

// PLANO-04: mover a categoria de parte. PLANO-21: os certos por origem.
// PLANO-24: ajustar o previsto só no mês. PLANO-25: mês passado só leitura.
// PLANO-32: realizado e desvio no mês atual.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const put = vi.mocked(api.put)

const PARTES = [
  { id: "p-ess", name: "Essenciais" },
  { id: "p-dis", name: "Dispensáveis" },
]
const NOVEMBRO = { year: 2026, month: 11 }
const PLANO_RELIDO = { year: 2026, month: 11, editable: true, is_current_month: true, has_plan: true, applied: false, applied_at: null }

const onPlano = vi.fn()
const onMovida = vi.fn()

function mostrar(categoria: CategoriaDoPlanoDoMes, { editavel = true }: { editavel?: boolean } = {}) {
  render(
    <ul>
      <CategoriaDoPlano
        categoria={categoria}
        partes={PARTES}
        mes={NOVEMBRO}
        editavel={editavel}
        onPlano={onPlano}
        onMovida={onMovida}
      />
    </ul>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  put.mockImplementation(((url: string, corpo: unknown) =>
    resposta(url === "/salary/category-parts/" ? corpo : PLANO_RELIDO)) as typeof api.put)
})

describe("Linha da categoria no plano do mês", () => {
  it("mudar a parte grava o mapa e pede o plano de novo", async () => {
    mostrar(categoriaDoMes())

    await userEvent.click(screen.getByLabelText("Parte de Mercado"))
    await userEvent.click(await screen.findByRole("option", { name: "Dispensáveis" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-mercado", part: "p-dis" }))
    await vi.waitFor(() => expect(onMovida).toHaveBeenCalledTimes(1))
  })

  it("\"Sem parte\" envia a parte nula", async () => {
    mostrar(categoriaDoMes())

    await userEvent.click(screen.getByLabelText("Parte de Mercado"))
    await userEvent.click(await screen.findByRole("option", { name: "Sem parte" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledWith("/salary/category-parts/", { category: "cat-mercado", part: null }))
  })

  it("editar o previsto chama o ajuste do mês com o valor digitado", async () => {
    mostrar(categoriaDoMes())

    const previsto = screen.getByLabelText("Previsto de Mercado")
    await userEvent.clear(previsto)
    await userEvent.type(previsto, "450")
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

  it("abrir a categoria mostra os certos separados por origem", async () => {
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
  })

  it("no mês atual mostra o realizado e o desvio em percentual", async () => {
    mostrar(categoriaDoMes({ spent: "460.00", deviation: 15 }))

    const linha = screen.getByRole("listitem", { name: "Mercado" })
    expect(within(linha).getByText("Realizado").parentElement).toHaveTextContent("R$ 460,00")
    expect(linha).toHaveTextContent("Desvio de 15%")
  })

  it("com previsto zero, mostra o realizado sem percentual de desvio", async () => {
    mostrar(categoriaDoMes({ average: "0.00", forecast_origin: "sem_media", forecast: "0.00", spent: "80.00", deviation: null }))

    const linha = screen.getByRole("listitem", { name: "Mercado" })
    expect(within(linha).getByText("Realizado").parentElement).toHaveTextContent("R$ 80,00")
    expect(linha).not.toHaveTextContent("Desvio de")
  })

  // AD-058: depois de aplicar, o previsto é a Rota e pode ficar abaixo dos certos
  it("avisa quando os gastos certos passam do previsto", async () => {
    mostrar(categoriaDoMes({ certain_total: "600.00", forecast: "400.00" }))

    expect(screen.getByRole("listitem", { name: "Mercado" })).toHaveTextContent(
      "Os gastos certos passam do previsto em R$ 200,00.",
    )
  })

  it("não avisa quando os certos cabem no previsto", async () => {
    mostrar(categoriaDoMes({ certain_total: "400.00", forecast: "400.00" }))

    expect(screen.queryByText(/Os gastos certos passam/)).not.toBeInTheDocument()
  })

  it("fora do mês atual não mostra realizado nem desvio", async () => {
    mostrar(categoriaDoMes({ spent: null, deviation: null }))

    expect(screen.queryByText("Realizado")).not.toBeInTheDocument()
    expect(screen.queryByText(/Desvio de/)).not.toBeInTheDocument()
  })

  it("em mês passado mostra o previsto sem nenhum campo editável", async () => {
    mostrar(categoriaDoMes({ forecast: "400.00" }), { editavel: false })

    const linha = screen.getByRole("listitem", { name: "Mercado" })
    expect(linha).toHaveTextContent("R$ 400,00")
    expect(within(linha).queryByRole("textbox")).not.toBeInTheDocument()
    expect(within(linha).queryByRole("combobox")).not.toBeInTheDocument()
  })
})
