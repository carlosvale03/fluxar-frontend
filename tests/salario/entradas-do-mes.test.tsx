import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EntradasDoMes } from "@/components/salario/EntradasDoMes"
import { api } from "@/services/apiClient"
import type { EntradaDaJanela, EntradasDoMes as Entradas } from "@/types/salario"

import { resposta } from "./dados"

// PMES-01: as receitas da janela, mais recentes primeiro, com data,
// descrição, conta, categoria e valor. PMES-02: a soma muda na hora.
// PMES-03: confirmar envia os ids marcados. PMES-04: a entrada de outro mês
// aparece com "Conta em {mês de ano}" e não pode ser marcada; o 400 da
// corrida vai para o Sonner e a lista é relida. PMES-14: mês passado só leitura.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

// O jsdom não tem estas APIs, que o Select do Radix usa ao abrir
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const get = vi.mocked(api.get)
const put = vi.mocked(api.put)

const NOVEMBRO = { year: 2026, month: 11 }

function entrada(trocas: Partial<EntradaDaJanela> = {}): EntradaDaJanela {
  return {
    id: "t-bolsa",
    date: "2026-10-30",
    description: "Bolsa IC",
    account: "conta-nu",
    account_name: "Nubank",
    category: "cat-bolsa",
    category_name: "Bolsa",
    amount: "4000.00",
    status: "COMPLETED",
    selected: false,
    suggested: true,
    used_in: null,
    ...trocas,
  }
}

// O exemplo da spec: as duas de 30/10 sugeridas para novembro; a de 06/10
// fora da sugestão. A API manda fora de ordem para conferir a ordenação.
const BOLSA = entrada()
const VALE = entrada({ id: "t-vale", description: "Vale alimentação", account_name: "Caju", category_name: "Benefícios", amount: "437.00" })
const EMPREGO = entrada({
  id: "t-emprego",
  date: "2026-10-06",
  description: "Emprego",
  account_name: "Banco Azul",
  category_name: "Salário",
  amount: "3191.42",
  suggested: false,
})
const FREELA = entrada({ id: "t-freela", date: "2026-11-12", description: "Freela", amount: "500.00", suggested: false, status: "PENDING" })

function janela(incomes: EntradaDaJanela[]): Entradas {
  return { window: { start: "2026-10-01", end: "2026-11-30" }, incomes }
}

const PLANO = { year: 2026, month: 11, editable: true, is_current_month: true, has_plan: true, applied: false, applied_at: null, first_time: false }

const onPlano = vi.fn()
const onOpenChange = vi.fn()

const POTES = [
  { id: "p-nec", name: "Necessidades" },
  { id: "p-lib", name: "Liberdade financeira" },
]

function abrir({ editavel = true, potes }: { editavel?: boolean; potes?: { id: string; name: string }[] } = {}) {
  render(<EntradasDoMes aberto onOpenChange={onOpenChange} mes={NOVEMBRO} editavel={editavel} onPlano={onPlano} potes={potes} />)
}

const lista = () => screen.findByRole("list", { name: "Entradas" })
const caixa = (nome: string) => screen.getByRole("checkbox", { name: nome })
const soma = () => screen.getByText("Soma").parentElement

beforeEach(() => {
  vi.clearAllMocks()
  get.mockImplementation((() => resposta(janela([EMPREGO, BOLSA, FREELA, VALE]))) as typeof api.get)
  put.mockImplementation((() => resposta(PLANO)) as typeof api.put)
})

describe("Lista de entradas do mês", () => {
  it("lista as receitas da janela em ordem de data decrescente, com data, descrição, conta, categoria e valor", async () => {
    abrir()

    const itens = within(await lista()).getAllByRole("listitem")
    expect(get).toHaveBeenCalledWith("/salary/month-plan/incomes/", { params: { year: 2026, month: 11 } })
    expect(itens.map((item) => item.getAttribute("aria-label"))).toEqual(["Freela", "Bolsa IC", "Vale alimentação", "Emprego"])
    const emprego = itens[3]
    expect(emprego).toHaveTextContent("06/10/2026")
    expect(emprego).toHaveTextContent("Emprego")
    expect(emprego).toHaveTextContent("Banco Azul")
    expect(emprego).toHaveTextContent("Salário")
    expect(emprego).toHaveTextContent("R$ 3.191,42")
  })

  it("abre com as sugeridas marcadas e a soma delas", async () => {
    abrir()
    await lista()

    expect(caixa("Bolsa IC")).toBeChecked()
    expect(caixa("Vale alimentação")).toBeChecked()
    expect(caixa("Emprego")).not.toBeChecked()
    expect(soma()).toHaveTextContent("R$ 4.437,00")
  })

  it("com a escolha confirmada, abre com ela, e não com a sugestão", async () => {
    get.mockImplementation((() =>
      resposta(janela([{ ...BOLSA, selected: true }, { ...VALE, suggested: true }, EMPREGO]))) as typeof api.get)
    abrir()
    await lista()

    expect(caixa("Bolsa IC")).toBeChecked()
    expect(caixa("Vale alimentação")).not.toBeChecked()
    expect(soma()).toHaveTextContent("R$ 4.000,00")
  })

  it("marcar e desmarcar muda a soma na hora", async () => {
    abrir()
    await lista()

    await userEvent.click(caixa("Emprego"))
    expect(soma()).toHaveTextContent("R$ 7.628,42")
    await userEvent.click(caixa("Bolsa IC"))
    expect(soma()).toHaveTextContent("R$ 3.628,42")
  })

  it("confirmar envia os ids marcados e entrega o plano", async () => {
    abrir()
    await lista()

    await userEvent.click(caixa("Vale alimentação"))
    await userEvent.click(caixa("Emprego"))
    await userEvent.click(screen.getByRole("button", { name: "Confirmar entradas" }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/incomes/", { year: 2026, month: 11, transactions: ["t-bolsa", "t-emprego"] }),
    )
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledWith(PLANO))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("a entrada que já conta em outro mês aparece desabilitada com \"Conta em outubro de 2026\"", async () => {
    get.mockImplementation((() =>
      resposta(janela([BOLSA, { ...EMPREGO, suggested: true, used_in: { year: 2026, month: 10 } }]))) as typeof api.get)
    abrir()
    await lista()

    const emprego = screen.getByRole("listitem", { name: "Emprego" })
    expect(emprego).toHaveTextContent("Conta em outubro de 2026")
    expect(caixa("Emprego")).toBeDisabled()
    expect(caixa("Emprego")).not.toBeChecked()
    // Nem a sugestão marca uma entrada de outro mês
    expect(soma()).toHaveTextContent("R$ 4.000,00")
  })

  it("o 400 da corrida aparece no Sonner e a lista é relida", async () => {
    put.mockRejectedValueOnce({
      response: { status: 400, data: { transactions: ["Esta entrada já conta em dezembro de 2026."] } },
    })
    abrir()
    await lista()
    // Na releitura, a Bolsa já conta em dezembro
    get.mockImplementation((() =>
      resposta(janela([{ ...BOLSA, used_in: { year: 2026, month: 12 } }, VALE, EMPREGO]))) as typeof api.get)

    await userEvent.click(screen.getByRole("button", { name: "Confirmar entradas" }))

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Esta entrada já conta em dezembro de 2026."))
    expect(await screen.findByText("Conta em dezembro de 2026")).toBeInTheDocument()
    expect(get).toHaveBeenCalledTimes(2)
    expect(caixa("Bolsa IC")).toBeDisabled()
    expect(caixa("Bolsa IC")).not.toBeChecked()
    // A escolha do usuário fica, menos a que foi para outro mês
    expect(caixa("Vale alimentação")).toBeChecked()
    expect(soma()).toHaveTextContent("R$ 437,00")
    expect(onPlano).not.toHaveBeenCalled()
  })

  it("em mês passado mostra a escolha sem caixas habilitadas nem botão de confirmar", async () => {
    get.mockImplementation((() => resposta(janela([{ ...BOLSA, selected: true }, EMPREGO]))) as typeof api.get)
    abrir({ editavel: false })
    await lista()

    expect(screen.getByText("Mês passado: só leitura.")).toBeInTheDocument()
    for (const item of screen.getAllByRole("checkbox")) expect(item).toBeDisabled()
    expect(caixa("Bolsa IC")).toBeChecked()
    expect(screen.queryByRole("button", { name: "Confirmar entradas" })).not.toBeInTheDocument()
  })

  // AD-066: o destino de cada entrada marcada, com a sugestão antes de confirmar
  it('cada entrada marcada mostra o destino sugerido com "Sugerido", e confirmar envia só os destinos mudados', async () => {
    get.mockImplementation((() =>
      resposta(
        janela([{ ...BOLSA, suggested_destination: null }, { ...VALE, suggested_destination: { id: "p-nec", name: "Necessidades" } }, EMPREGO]),
      )) as typeof api.get)
    abrir({ potes: POTES })
    await lista()

    expect(screen.getByLabelText("Destino de Vale alimentação")).toHaveTextContent("Tudo para Necessidades")
    expect(screen.getByRole("listitem", { name: "Vale alimentação" })).toHaveTextContent("Sugerido")
    expect(screen.getByLabelText("Destino de Bolsa IC")).toHaveTextContent("Dividir entre os potes")
    // A entrada não marcada não tem destino
    expect(screen.queryByLabelText("Destino de Emprego")).not.toBeInTheDocument()

    await userEvent.click(screen.getByLabelText("Destino de Bolsa IC"))
    await userEvent.click(await screen.findByRole("option", { name: "Tudo para Liberdade financeira" }))
    expect(screen.getByRole("listitem", { name: "Bolsa IC" })).not.toHaveTextContent("Sugerido")
    await userEvent.click(screen.getByRole("button", { name: "Confirmar entradas" }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/incomes/", {
        year: 2026,
        month: 11,
        transactions: ["t-bolsa", "t-vale"],
        destinations: { "t-bolsa": "p-lib" },
      }),
    )
  })
})
