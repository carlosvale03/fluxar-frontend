import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ModalAjustarRegrasDosPotes } from "@/components/salario/ModalAjustarRegrasDosPotes"
import { api } from "@/services/apiClient"
import type { PlanoDoSalario } from "@/types/salario"

import { PLANO_SALVO, parte, resposta } from "./dados"

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const put = vi.mocked(api.put)

const PARTES_COM_EXTRAS = [
  parte({
    id: "p-ess",
    name: "Essenciais",
    value: "50.00",
    destination_type: "ACCOUNT",
    account: "acc-1",
    destination_name: "Inter",
    extra_accounts: ["acc-2"],
    reference: "ESSENCIAL",
  }),
  PLANO_SALVO.parts[1],
  PLANO_SALVO.parts[2],
]

beforeEach(() => {
  vi.clearAllMocks()
})

describe("ModalAjustarRegrasDosPotes", () => {
  it("valida soma acima de 100%, aceita alternar para R$ e envia PUT /salary/plan/ preservando ids, metas e extra_accounts", async () => {
    const planoAtualizado: PlanoDoSalario = {
      ...PLANO_SALVO,
      parts: PARTES_COM_EXTRAS,
    }
    put.mockImplementation((() => resposta(planoAtualizado)) as typeof api.put)

    const onFechar = vi.fn()
    const onSalvo = vi.fn()

    render(
      <ModalAjustarRegrasDosPotes
        aberto
        onFechar={onFechar}
        partesDoPlano={PARTES_COM_EXTRAS}
        salarioDoMes="4000.00"
        temDivisoesAtivas
        onSalvo={onSalvo}
      />,
    )

    // Aviso calmo quando já houve divisão no mês
    expect(screen.getByText(/Entradas já divididas neste mês continuam como foram gravadas/)).toBeInTheDocument()

    // Aumentar Essenciais para 60% faz soma passar de 100% (60 + 30 + 20 = 110%)
    const campoEssenciais = screen.getByLabelText("Percentual de Essenciais")
    await userEvent.clear(campoEssenciais)
    await userEvent.type(campoEssenciais, "60")

    expect(screen.getByText(/Passou de 100%/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Salvar divisão/ })).toBeDisabled()

    // Volta Essenciais para 40% e alterna Dispensáveis para valor fixo R$ 1.000,00
    await userEvent.clear(campoEssenciais)
    await userEvent.type(campoEssenciais, "40")

    const grupoDispensaveis = screen.getByRole("group", { name: "Tipo de regra de Dispensáveis" })
    await userEvent.click(within(grupoDispensaveis).getByRole("button", { name: "R$" }))
    const valorDispensaveis = screen.getByLabelText("Valor fixo de Dispensáveis")
    await userEvent.clear(valorDispensaveis)
    await userEvent.type(valorDispensaveis, "100000")

    await userEvent.click(screen.getByRole("button", { name: /Salvar divisão/ }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/plan/", {
        parts: [
          {
            id: "p-ess",
            name: "Essenciais",
            rule_type: "PERCENT",
            value: "40.00",
            destination_type: "ACCOUNT",
            account: "acc-1",
            goal: null,
            extra_accounts: ["acc-2"],
            reference: "ESSENCIAL",
          },
          {
            id: "p-dis",
            name: "Dispensáveis",
            rule_type: "FIXED",
            value: "1000.00",
            destination_type: "SALARY_ACCOUNT",
            account: null,
            goal: null,
            extra_accounts: [],
            reference: "DISPENSAVEL",
          },
          {
            id: "p-gua",
            name: "Guardar",
            rule_type: "PERCENT",
            value: "20.00",
            destination_type: "GOAL",
            account: null,
            goal: "meta-viagem",
            extra_accounts: [],
            reference: "",
          },
        ],
      }),
    )

    expect(onSalvo).toHaveBeenCalledWith(planoAtualizado)
    expect(onFechar).toHaveBeenCalledTimes(1)
  })
})
