import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EtapasDoMes } from "@/components/salario/EtapasDoMes"
import type { CategoriaADistribuir, ParteDoPlanoDoMes, PlanoDoMes } from "@/types/salario"

import { categoriaDoMes } from "./dados"

// PMES-56: as etapas Entradas, Potes e Aplicar, cada uma concluída, a da vez
// ou pendente. PMES-46: o que falta em cada uma, levando ao lugar dela.

function aDistribuir(id: string, nome: string): CategoriaADistribuir {
  return { ...categoriaDoMes({ category: id, category_name: nome, part: null }), suggested_part: null, is_new: false }
}

function pote(trocas: Partial<ParteDoPlanoDoMes> = {}): ParteDoPlanoDoMes {
  return {
    id: "p-nec",
    name: "Necessidades",
    amount: "2440.35",
    forecast_total: "1365.00",
    free: "1075.35",
    excess: "0.00",
    spent: null,
    deviation: null,
    categories: [],
    ...trocas,
  }
}

const DIVERSAO_ESTOURADA = pote({
  id: "p-div",
  name: "Diversão",
  amount: "470.36",
  forecast_total: "633.90",
  free: "-163.54",
  excess: "163.54",
})

function plano(trocas: Partial<PlanoDoMes> = {}): PlanoDoMes {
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
    total_origin: "entradas",
    parts: [pote()],
    to_distribute: [],
    ...trocas,
  }
}

const onIrPara = vi.fn()

const etapa = (nome: string) =>
  within(screen.getByRole("list", { name: "Etapas do mês" }))
    .getAllByRole("listitem")
    .find((li) => li.textContent?.includes(nome))!

const estado = (nome: string) => etapa(nome).getAttribute("data-estado")
const faltam = () => screen.queryByRole("list", { name: "O que falta" })

beforeEach(() => vi.clearAllMocks())

describe("Etapas do mês", () => {
  it('com as entradas sugeridas, "Entradas" é a da vez com "Confirme as entradas"', () => {
    render(<EtapasDoMes plano={plano({ total_origin: "sugestao" })} onIrPara={onIrPara} />)

    expect(estado("Entradas")).toBe("da-vez")
    expect(etapa("Entradas")).toHaveAttribute("aria-current", "step")
    expect(etapa("Entradas")).toHaveTextContent("Entradas (a da vez)")
    expect(estado("Potes")).toBe("concluida")
    expect(estado("Aplicar")).toBe("pendente")
    expect(within(faltam()!).getByRole("button", { name: "Confirme as entradas" })).toBeInTheDocument()
  })

  it('com as entradas confirmadas e 3 categorias a distribuir, "Potes" mostra "3 categorias a distribuir"', () => {
    const categorias = [aDistribuir("c1", "Lanche"), aDistribuir("c2", "Saúde"), aDistribuir("c3", "Setup")]
    render(<EtapasDoMes plano={plano({ to_distribute: categorias })} onIrPara={onIrPara} />)

    expect(estado("Entradas")).toBe("concluida")
    expect(etapa("Entradas")).toHaveTextContent("Entradas (concluída)")
    expect(estado("Potes")).toBe("da-vez")
    expect(estado("Aplicar")).toBe("pendente")
    expect(within(faltam()!).getAllByRole("button").map((b) => b.textContent)).toEqual(["3 categorias a distribuir"])
  })

  it('com um pote estourado, aparece "Diversão passa R$ 163,54"', () => {
    render(<EtapasDoMes plano={plano({ parts: [pote(), DIVERSAO_ESTOURADA] })} onIrPara={onIrPara} />)

    expect(estado("Potes")).toBe("da-vez")
    expect(within(faltam()!).getByRole("button", { name: /^Diversão passa R\$\s163,54$/ })).toBeInTheDocument()
  })

  it("cada item leva ao bloco certo", async () => {
    render(
      <EtapasDoMes
        plano={plano({ total_origin: "sugestao", to_distribute: [aDistribuir("c1", "Lanche")], parts: [DIVERSAO_ESTOURADA] })}
        onIrPara={onIrPara}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Confirme as entradas" }))
    await userEvent.click(screen.getByRole("button", { name: "1 categoria a distribuir" }))
    await userEvent.click(screen.getByRole("button", { name: /^Diversão passa R\$\s163,54$/ }))

    expect(onIrPara.mock.calls).toEqual([[{ bloco: "entradas" }], [{ bloco: "a-distribuir" }], [{ bloco: "pote", id: "p-div" }]])
  })

  it('sem total, pede "Escolha as entradas"', () => {
    render(<EtapasDoMes plano={plano({ total: null, total_origin: null })} onIrPara={onIrPara} />)

    expect(estado("Entradas")).toBe("da-vez")
    expect(within(faltam()!).getByRole("button", { name: "Escolha as entradas" })).toBeInTheDocument()
  })

  it('sem nada faltando, "Aplicar" é a da vez e a lista do que falta some', () => {
    render(<EtapasDoMes plano={plano()} onIrPara={onIrPara} />)

    expect(estado("Entradas")).toBe("concluida")
    expect(estado("Potes")).toBe("concluida")
    expect(estado("Aplicar")).toBe("da-vez")
    expect(faltam()).not.toBeInTheDocument()
  })

  it("o plano aplicado deixa as três concluídas", () => {
    render(<EtapasDoMes plano={plano({ applied: true, applied_at: "2026-11-01T10:00:00-03:00" })} onIrPara={onIrPara} />)

    expect([estado("Entradas"), estado("Potes"), estado("Aplicar")]).toEqual(["concluida", "concluida", "concluida"])
    expect(faltam()).not.toBeInTheDocument()
  })
})
