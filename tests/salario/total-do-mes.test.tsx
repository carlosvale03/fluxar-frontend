import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TotalDoMes } from "@/components/salario/TotalDoMes"
import { api } from "@/services/apiClient"
import type { EntradaDoMes, PlanoDoMes } from "@/types/salario"

import { resposta } from "./dados"

// PMES-07: o total pelas sugeridas com "Sugestão: confirme as entradas".
// PMES-08: cada entrada do total com descrição, data e valor. PMES-11: sem
// entradas, "Escolha as entradas que pagam {mês}." com as duas saídas.
// PMES-12: o valor esperado ignorado. PMES-13: a média é só dica. Fluxo da
// Partilha, etapa 2: cada entrada numa linha com "Dividida em dd/mm" ou "A
// dividir", com ícone além da cor. A escolha das entradas fica no cabeçalho
// da etapa (fluxo.test.tsx).

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const put = vi.mocked(api.put)

const NOVEMBRO = { year: 2026, month: 11 }

function entrada(trocas: Partial<EntradaDoMes> = {}): EntradaDoMes {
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
    division: null,
    can_divide: true,
    ...trocas,
  }
}

const ENTRADAS = [entrada(), entrada({ id: "t-vale", description: "Vale alimentação", amount: "437.00" })]

function planoDoMes(trocas: Partial<PlanoDoMes> = {}): PlanoDoMes {
  return {
    year: 2026,
    month: 11,
    editable: true,
    is_current_month: true,
    has_plan: true,
    applied: false,
    applied_at: null,
    first_time: false,
    total: "4437.00",
    total_origin: "sugestao",
    incomes: ENTRADAS,
    incomes_confirmed: false,
    salary_average: "4703.69",
    expected_amount: null,
    expected_ignored: false,
    ...trocas,
  }
}

const onPlano = vi.fn()

function mostrar(plano: PlanoDoMes, { editavel = true }: { editavel?: boolean } = {}) {
  render(
    <TotalDoMes plano={plano} mes={NOVEMBRO} editavel={editavel} onPlano={onPlano}>
      <p>Fluxo do salário</p>
    </TotalDoMes>,
  )
  return screen.getByRole("region", { name: "Salário de novembro" })
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("Total do mês", () => {
  it("com as entradas sugeridas, mostra R$ 4.437,00 com o aviso de sugestão", () => {
    const bloco = mostrar(planoDoMes())

    expect(within(bloco).getByText("Salário de novembro").parentElement).toHaveTextContent("R$ 4.437,00")
    expect(within(bloco).getByRole("note")).toHaveTextContent("Sugestão: confirme as entradas")
  })

  it("com as entradas confirmadas, lista cada entrada com descrição, data e valor, sem o aviso de sugestão", () => {
    const bloco = mostrar(planoDoMes({ total_origin: "entradas", incomes_confirmed: true }))

    expect(bloco).toHaveTextContent("2 entradas confirmadas")
    const lista = within(bloco).getByRole("list", { name: "Entradas do total" })
    const bolsa = within(lista).getByRole("listitem", { name: "Bolsa IC" })
    expect(bolsa).toHaveTextContent("30/10")
    expect(bolsa).toHaveTextContent("R$ 4.000,00")
    expect(bolsa).toHaveTextContent("Nubank")
    expect(within(lista).getByRole("listitem", { name: "Vale alimentação" })).toHaveTextContent("R$ 437,00")
    expect(bloco).not.toHaveTextContent("Sugestão: confirme as entradas")
  })

  it('cada entrada diz se já foi dividida ("Dividida em dd/mm") ou não ("A dividir"), com ícone', () => {
    const bloco = mostrar(
      planoDoMes({
        total_origin: "entradas",
        incomes: [
          entrada({ division: { id: "div-1", date: "2026-11-01" } }),
          entrada({ id: "t-vale", description: "Vale alimentação", amount: "437.00" }),
          entrada({ id: "t-pix", description: "Pix da mãe", amount: "50.00", can_divide: false }),
        ],
      }),
    )

    const lista = within(bloco).getByRole("list", { name: "Entradas do total" })
    const dividida = within(within(lista).getByRole("listitem", { name: "Bolsa IC" })).getByText("Dividida em 01/11")
    expect(dividida).toHaveClass("text-inflow")
    expect(dividida.querySelector("svg")).toBeInTheDocument()
    const aDividir = within(within(lista).getByRole("listitem", { name: "Vale alimentação" })).getByText("A dividir")
    expect(aDividir).toHaveClass("text-warn")
    expect(aDividir.querySelector("svg")).toBeInTheDocument()
    // Sem divisão e sem poder dividir, a linha não diz nada sobre a divisão
    const pix = within(lista).getByRole("listitem", { name: "Pix da mãe" })
    expect(pix).not.toHaveTextContent("A dividir")
    expect(pix).not.toHaveTextContent("Dividida")
  })

  it("com o valor informado, mostra o valor e a origem", () => {
    const bloco = mostrar(planoDoMes({ total: "3500.00", total_origin: "informado", incomes: [], expected_amount: "3500.00" }))

    expect(within(bloco).getByText("Salário de novembro").parentElement).toHaveTextContent("R$ 3.500,00")
    expect(bloco).toHaveTextContent("Valor esperado que você informou")
  })

  it("sem total, pede as entradas, oferece o valor esperado e não mostra o fluxo", async () => {
    const bloco = mostrar(planoDoMes({ total: null, total_origin: null, incomes: [] }))

    expect(within(bloco).getByText("Escolha as entradas que pagam novembro.")).toBeInTheDocument()
    expect(within(bloco).queryByText("Fluxo do salário")).not.toBeInTheDocument()
    expect(within(bloco).getByRole("button", { name: "Ainda não recebi: informar valor esperado" })).toBeInTheDocument()
  })

  it("informar o valor esperado envia o valor e entrega o plano", async () => {
    const informado = planoDoMes({ total: "3500.00", total_origin: "informado", incomes: [], expected_amount: "3500.00" })
    put.mockImplementation((() => resposta(informado)) as typeof api.put)
    const bloco = mostrar(planoDoMes({ total: null, total_origin: null, incomes: [] }))

    await userEvent.click(within(bloco).getByRole("button", { name: "Ainda não recebi: informar valor esperado" }))
    await userEvent.type(within(bloco).getByLabelText("Quanto você espera receber em novembro"), "3500")
    await userEvent.click(within(bloco).getByRole("button", { name: "Salvar valor esperado" }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/month-plan/", { year: 2026, month: 11, expected_amount: "3500.00" }),
    )
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledWith(informado))
  })

  it("a média dos últimos meses aparece só como dica, e o total continua a soma das entradas", () => {
    const bloco = mostrar(planoDoMes({ total_origin: "entradas" }))

    expect(within(bloco).getByText("Média dos últimos meses: R$ 4.703,69")).toBeInTheDocument()
    const total = within(bloco).getByText("Salário de novembro").nextElementSibling
    expect(total).toHaveTextContent("R$ 4.437,00")
    expect(total).not.toHaveTextContent("4.703,69")
  })

  it("com o valor esperado ignorado, avisa que ele deixou de contar", () => {
    const bloco = mostrar(planoDoMes({ total_origin: "entradas", expected_amount: "5000.00", expected_ignored: true }))

    expect(bloco).toHaveTextContent("O valor esperado deixou de contar porque o mês já tem entradas.")
    expect(within(bloco).getByText("Salário de novembro").parentElement).toHaveTextContent("R$ 4.437,00")
  })

  it("sem valor esperado ignorado, não mostra o aviso", () => {
    const bloco = mostrar(planoDoMes({ total_origin: "entradas" }))

    expect(bloco).not.toHaveTextContent("O valor esperado deixou de contar")
  })

  it("em mês passado, mostra as entradas sem o valor esperado", () => {
    const bloco = mostrar(planoDoMes({ total: null, total_origin: null, incomes: [] }), { editavel: false })

    expect(within(bloco).getByText("Escolha as entradas que pagam novembro.")).toBeInTheDocument()
    expect(within(bloco).queryByRole("button", { name: /valor esperado/ })).not.toBeInTheDocument()
  })
})
