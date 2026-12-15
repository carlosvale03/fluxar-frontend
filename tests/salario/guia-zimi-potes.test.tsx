import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { GuiaDoZimiNosPotes } from "@/components/salario/GuiaDoZimiNosPotes"
import type { PlanoDoMes } from "@/types/salario"

import { categoriaDoMes } from "./dados"

const MES = { year: 2026, month: 11 }

function planoBase(trocas: Partial<PlanoDoMes> = {}): PlanoDoMes {
  return {
    year: 2026,
    month: 11,
    editable: true,
    is_current_month: true,
    has_plan: true,
    applied: false,
    applied_at: null,
    first_time: false,
    total: "4000.00",
    total_origin: "entradas",
    incomes: [],
    incomes_confirmed: true,
    expected_amount: null,
    to_distribute: [],
    apply_preview: { create: 1, update: 0 },
    parts: [
      {
        id: "p-1",
        name: "Essenciais",
        amount: "2000.00",
        forecast_total: "1200.00",
        free: "800.00",
        excess: "0.00",
        spent: null,
        deviation: null,
        categories: [],
      },
    ],
    unassigned: { forecast_total: "0.00", spent: null, deviation: null, categories: [], without_forecast: [] },
    ...trocas,
  }
}

describe("GuiaDoZimiNosPotes", () => {
  it("prioriza orientar sobre categorias sem pote quando existem pendências", async () => {
    const onIrParaADistribuir = vi.fn()
    render(
      <GuiaDoZimiNosPotes
        plano={planoBase({
          to_distribute: [
            {
              ...categoriaDoMes({ part: null, forecast: "300.00" }),
              is_new: false,
              suggested_part: null,
            },
          ],
        })}
        mes={MES}
        editavel
        onIrParaPote={vi.fn()}
        onIrParaADistribuir={onIrParaADistribuir}
        onAvancarParaAplicacao={vi.fn()}
      />,
    )

    expect(screen.getByText("Comece encaixando o que falta")).toBeInTheDocument()
    expect(screen.getByText(/1 categoria ainda está sem pote/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Ver categorias sem pote" }))
    expect(onIrParaADistribuir).toHaveBeenCalledTimes(1)
  })

  it("orienta a ajustar pote estourado e abre o primeiro pote com excesso", async () => {
    const onIrParaPote = vi.fn()
    render(
      <GuiaDoZimiNosPotes
        plano={planoBase({
          parts: [
            {
              id: "p-div",
              name: "Diversão",
              amount: "400.00",
              forecast_total: "550.00",
              free: "-150.00",
              excess: "150.00",
              spent: null,
              deviation: null,
              categories: [],
            },
          ],
        })}
        mes={MES}
        editavel
        onIrParaPote={onIrParaPote}
        onIrParaADistribuir={vi.fn()}
        onAvancarParaAplicacao={vi.fn()}
      />,
    )

    expect(screen.getByText("Diversão passou do teto")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Abrir Diversão" }))
    expect(onIrParaPote).toHaveBeenCalledWith("p-div")
  })

  it("com tudo encaixado e sem aplicar, mostra CTA Avançar para Aplicação e mini-guia sob demanda", async () => {
    const onAvancar = vi.fn()
    render(
      <GuiaDoZimiNosPotes
        plano={planoBase()}
        mes={MES}
        editavel
        onIrParaPote={vi.fn()}
        onIrParaADistribuir={vi.fn()}
        onAvancarParaAplicacao={onAvancar}
      />,
    )

    expect(screen.getByText("Tudo encaixado nos potes")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Avançar para Aplicação" }))
    expect(onAvancar).toHaveBeenCalledTimes(1)

    expect(screen.queryByText("1. Teto do pote")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: /Como funciona/ }))
    expect(screen.getByText("1. Teto do pote")).toBeInTheDocument()
    expect(screen.getByText("2. Limite por categoria")).toBeInTheDocument()
    expect(screen.getByText("3. Sobrou ou passou")).toBeInTheDocument()
  })
})
