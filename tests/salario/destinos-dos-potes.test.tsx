import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ModalDestinosDosPotes } from "@/components/salario/ModalDestinosDosPotes"
import { api } from "@/services/apiClient"
import type { Account } from "@/types/accounts"
import type { Goal } from "@/types/goals"
import type { PlanoDoSalario } from "@/types/salario"

import { CONTAS, METAS, PLANO_SALVO, parte, resposta } from "./dados"

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/components/accounts/account-form-dialog", () => ({ AccountFormDialog: () => null }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const put = vi.mocked(api.put)

const PARTES = [
  parte({
    id: "p-ess",
    name: "Essenciais",
    value: "50.00",
    destination_type: "ACCOUNT",
    account: "conta-salario",
    extra_accounts: ["conta-reserva", "cofrinho-1"],
    reference: "ESSENCIAL",
  }),
  parte({
    id: "p-dis",
    name: "Dispensáveis",
    value: "30.00",
    destination_type: null,
    account: null,
    goal: null,
    reference: "DISPENSAVEL",
  }),
]

beforeEach(() => {
  vi.clearAllMocks()
})

describe("ModalDestinosDosPotes", () => {
  it("altera os destinos direto sem sair da etapa e preserva regras, referencia e extra_accounts validos", async () => {
    const atualizado: PlanoDoSalario = { ...PLANO_SALVO, parts: PARTES }
    put.mockImplementation((() => resposta(atualizado)) as typeof api.put)

    const onFechar = vi.fn()
    const onSalvo = vi.fn()

    render(
      <ModalDestinosDosPotes
        aberto
        onFechar={onFechar}
        partesDoPlano={PARTES}
        contas={CONTAS as unknown as Account[]}
        metas={METAS as unknown as Goal[]}
        focoPoteId="p-dis"
        onContaCriada={vi.fn()}
        onSalvo={onSalvo}
      />,
    )

    // Troca Essenciais para Reserva (remove conta-reserva de extra_accounts para não duplicar, mantém cofrinho-1)
    await userEvent.click(screen.getByRole("combobox", { name: "Destino de Essenciais" }))
    await userEvent.click(await screen.findByRole("option", { name: "Reserva" }))

    // Escolhe a meta Viagem para Dispensáveis
    await userEvent.click(screen.getByRole("combobox", { name: "Destino de Dispensáveis" }))
    await userEvent.click(await screen.findByRole("option", { name: /Viagem/ }))

    await userEvent.click(screen.getByRole("button", { name: /Salvar destinos/ }))

    await vi.waitFor(() =>
      expect(put).toHaveBeenCalledWith("/salary/plan/", {
        parts: [
          {
            id: "p-ess",
            name: "Essenciais",
            rule_type: "PERCENT",
            value: "50.00",
            destination_type: "ACCOUNT",
            account: "conta-reserva",
            goal: null,
            extra_accounts: ["cofrinho-1"],
            reference: "ESSENCIAL",
          },
          {
            id: "p-dis",
            name: "Dispensáveis",
            rule_type: "PERCENT",
            value: "30.00",
            destination_type: "GOAL",
            account: null,
            goal: "meta-viagem",
            extra_accounts: [],
            reference: "DISPENSAVEL",
          },
        ],
      }),
    )

    expect(onSalvo).toHaveBeenCalledWith(atualizado)
    expect(onFechar).toHaveBeenCalledTimes(1)
  })
})
