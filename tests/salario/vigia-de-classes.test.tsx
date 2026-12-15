import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PotesDoMes } from "@/components/salario/PotesDoMes"

import { PLANO_SALVO, categoriaDoMes, planoDoMes } from "./dados"

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const NOVEMBRO = { year: 2026, month: 11 }
const CLASSE_ESSENCIAL = { id: "cls-ess", name: "Essencial", color: "#22C55E" }
const CLASSE_DISPENSAVEL = { id: "cls-dis", name: "Dispensável", color: "#F97316" }

function planoComClasses() {
  return planoDoMes({
    total: "3000.00",
    parts: [
      {
        id: "p-ess",
        name: "Essenciais",
        amount: "1500.00",
        forecast_total: "900.00",
        free: "600.00",
        excess: "0.00",
        spent: null,
        deviation: null,
        categories: [
          categoriaDoMes({
            category: "cat-mercado",
            category_name: "Mercado",
            part: "p-ess",
            forecast: "900.00",
            expense_class: CLASSE_ESSENCIAL,
          }),
        ],
      },
      {
        id: "p-dis",
        name: "Dispensáveis",
        amount: "900.00",
        forecast_total: "1200.00",
        free: "-300.00",
        excess: "300.00",
        spent: "150.00",
        deviation: null,
        categories: [
          categoriaDoMes({
            category: "cat-lazer",
            category_name: "Lazer",
            part: "p-dis",
            forecast: "1050.00",
            spent: "150.00",
            expense_class: CLASSE_DISPENSAVEL,
          }),
          categoriaDoMes({
            category: "cat-outros",
            category_name: "Outros",
            part: "p-dis",
            forecast: "150.00",
            expense_class: null,
          }),
        ],
      },
    ],
  })
}

beforeEach(() => {
  window.localStorage.clear()
})

describe("Vigia de classe de saída nos potes", () => {
  it("lista as classes presentes no mês, inclui Sem classe e oculta quando não há dado de classe", () => {
    const { rerender } = render(
      <PotesDoMes
        plano={planoComClasses()}
        mes={NOVEMBRO}
        partesDoPlano={PLANO_SALVO.parts}
        onPlano={vi.fn()}
        onMudou={vi.fn()}
        onAbrirGasto={vi.fn()}
      />,
    )

    const vigia = screen.getByRole("region", { name: "Vigia de classe de saída" })
    expect(within(vigia).getByRole("button", { name: /Essencial/ })).toBeInTheDocument()
    expect(within(vigia).getByRole("button", { name: /Dispensável/ })).toBeInTheDocument()
    expect(within(vigia).getByRole("button", { name: /Sem classe/ })).toBeInTheDocument()

    // Sem campo expense_class (mocks antigos), não polui a tela
    rerender(
      <PotesDoMes
        plano={planoDoMes()}
        mes={NOVEMBRO}
        partesDoPlano={PLANO_SALVO.parts}
        onPlano={vi.fn()}
        onMudou={vi.fn()}
        onAbrirGasto={vi.fn()}
      />,
    )
    expect(screen.queryByRole("region", { name: "Vigia de classe de saída" })).not.toBeInTheDocument()
  })

  it("marcar Dispensável calcula total previsto, percentual do salário, destaca pote e limpa ao clicar Limpar", async () => {
    render(
      <PotesDoMes
        plano={planoComClasses()}
        mes={NOVEMBRO}
        partesDoPlano={PLANO_SALVO.parts}
        onPlano={vi.fn()}
        onMudou={vi.fn()}
        onAbrirGasto={vi.fn()}
      />,
    )

    const vigia = screen.getByRole("region", { name: "Vigia de classe de saída" })
    await userEvent.click(within(vigia).getByRole("button", { name: /Dispensável/ }))

    // 1050 / 3000 = 35% do salário (> 30% dispara alerta orientativo do Zimi)
    expect(vigia).toHaveTextContent(/R\$\s1\.050,00/)
    expect(vigia).toHaveTextContent("35% do salário")
    expect(vigia).toHaveTextContent(/Vale revisar as maiores categorias antes de aplicar/)

    // Pote Dispensáveis recebe selo com valor vigiado e linha da categoria recebe badge
    const poteDispensaveis = screen.getByRole("region", { name: "Dispensáveis" })
    expect(poteDispensaveis).toHaveTextContent(/R\$\s1\.050,00 vigiado/)
    const linhaLazer = within(poteDispensaveis).getByRole("listitem", { name: "Lazer" })
    expect(linhaLazer.querySelector("[data-vigia-badge]")).toHaveTextContent("Dispensável")

    // Limpar remove seleção e selos
    await userEvent.click(within(vigia).getByRole("button", { name: "Limpar" }))
    expect(vigia).not.toHaveTextContent("35% do salário")
    expect(poteDispensaveis).not.toHaveTextContent(/vigiado/)
    expect(linhaLazer.querySelector("[data-vigia-badge]")).toBeNull()
  })
})
