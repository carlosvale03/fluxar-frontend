import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TransacoesDaPartilha } from "@/components/salario/TransacoesDaPartilha"
import { api } from "@/services/apiClient"
import type { Account } from "@/types/accounts"

import { CONTAS, divisao, entradaDoMes, planoDoMes, resposta, revisao } from "./dados"

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const post = vi.mocked(api.post)

const ENTRADA_A = entradaDoMes({
  id: "rec-1",
  description: "Salário de outubro",
  amount: "3000.00",
  date: "2026-10-05",
  account_name: "Banco Azul",
})
const ENTRADA_B = entradaDoMes({
  id: "rec-2",
  description: "Vale alimentação",
  amount: "800.00",
  date: "2026-10-10",
  account_name: "Nubank",
})

function montarPrevia(receiptId: string, description: string, total = "1500.00") {
  return revisao({
    receipt: {
      id: receiptId,
      description,
      amount: receiptId === "rec-1" ? "3000.00" : "800.00",
      date: "2026-10-05",
      account: "conta-salario",
      account_name: "Banco Azul",
      category: "cat-salario",
      category_name: "Salário",
      imported: false,
    },
    total,
  })
}

const onDividir = vi.fn()
const onDivisoesGeradas = vi.fn()
const onDesfazer = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  post.mockImplementation(((url: string, corpo: { receipt?: string }) => {
    if (url === "/salary/divisions/preview/") {
      const desc = corpo?.receipt === "rec-2" ? "Vale alimentação" : "Salário de outubro"
      const total = corpo?.receipt === "rec-2" ? "400.00" : "1500.00"
      return resposta(montarPrevia(corpo?.receipt ?? "rec-1", desc, total))
    }
    if (url === "/salary/divisions/") {
      return resposta(divisao())
    }
    return resposta({})
  }) as typeof api.post)
})

describe("TransacoesDaPartilha", () => {
  it("carrega a prévia automaticamente sem criar transações até o usuário confirmar", async () => {
    render(
      <TransacoesDaPartilha
        plano={planoDoMes({ applied: true, incomes: [ENTRADA_A] })}
        contasBancarias={CONTAS as unknown as Account[]}
        acabouDeAplicar
        divisoes={[]}
        onDividir={onDividir}
        onDivisoesGeradas={onDivisoesGeradas}
        onDesfazer={onDesfazer}
      />,
    )

    expect(await screen.findByText(/Rotas criadas! Revise as transações sugeridas abaixo/)).toBeInTheDocument()
    const lista = await screen.findByRole("list", { name: "Transações sugeridas para Salário de outubro" })
    expect(lista).toHaveTextContent("Guardar")
    expect(lista).toHaveTextContent("Viagem")
    expect(lista).toHaveTextContent("R$ 600,00")

    // Não cria nenhuma transação sozinho
    expect(post.mock.calls.filter(([url]) => url === "/salary/divisions/")).toHaveLength(0)

    const criar = screen.getByRole("button", { name: /Confirmar e criar 1 lançamento/ })
    expect(criar).toBeDisabled()

    await userEvent.click(screen.getByRole("checkbox", { name: /Confirmo que quero criar as transações selecionadas/ }))
    expect(criar).toBeEnabled()
    await userEvent.click(criar)

    await vi.waitFor(() => expect(post.mock.calls.filter(([url]) => url === "/salary/divisions/")).toHaveLength(1))
    expect(post).toHaveBeenCalledWith(
      "/salary/divisions/",
      expect.objectContaining({
        receipt: "rec-1",
        expected_total: "1500.00",
        idempotency_key: expect.any(String),
      }),
    )
    expect(onDivisoesGeradas).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith("Transações criadas com sucesso.")
  })

  it('clicar em "Não fazer agora" não cria transações e permite reabrir', async () => {
    render(
      <TransacoesDaPartilha
        plano={planoDoMes({ applied: true, incomes: [ENTRADA_A] })}
        divisoes={[]}
        onDividir={onDividir}
        onDivisoesGeradas={onDivisoesGeradas}
        onDesfazer={onDesfazer}
      />,
    )

    await screen.findByRole("list", { name: "Transações sugeridas para Salário de outubro" })
    await userEvent.click(screen.getByRole("button", { name: "Não fazer agora" }))

    expect(screen.getByText("Nenhuma transação foi criada")).toBeInTheDocument()
    expect(post.mock.calls.filter(([url]) => url === "/salary/divisions/")).toHaveLength(0)

    await userEvent.click(screen.getByRole("button", { name: "Ver transações sugeridas" }))
    expect(await screen.findByRole("list", { name: "Transações sugeridas para Salário de outubro" })).toBeInTheDocument()
  })

  it("permite desmarcar uma entrada quando há múltiplas e ajustar valores pela revisão", async () => {
    render(
      <TransacoesDaPartilha
        plano={planoDoMes({ applied: true, incomes: [ENTRADA_A, ENTRADA_B] })}
        divisoes={[]}
        onDividir={onDividir}
        onDivisoesGeradas={onDivisoesGeradas}
        onDesfazer={onDesfazer}
      />,
    )

    await screen.findByRole("list", { name: "Transações sugeridas para Salário de outubro" })
    await screen.findByRole("list", { name: "Transações sugeridas para Vale alimentação" })

    // Desmarca a segunda entrada
    await userEvent.click(screen.getByRole("checkbox", { name: "Incluir Vale alimentação na criação" }))
    await userEvent.click(screen.getByRole("checkbox", { name: /Confirmo que quero criar as transações selecionadas/ }))
    await userEvent.click(screen.getByRole("button", { name: /Confirmar e criar 1 lançamento/ }))

    await vi.waitFor(() => expect(post.mock.calls.filter(([url]) => url === "/salary/divisions/")).toHaveLength(1))
    expect(post).toHaveBeenCalledWith("/salary/divisions/", expect.objectContaining({ receipt: "rec-1" }))
    expect(post).not.toHaveBeenCalledWith("/salary/divisions/", expect.objectContaining({ receipt: "rec-2" }))

    // Botão de ajuste abre a revisão detalhada da entrada
    const item = screen.getByRole("listitem", { name: "Salário de outubro" })
    await userEvent.click(within(item).getByRole("button", { name: "Dividir Salário de outubro" }))
    expect(onDividir).toHaveBeenCalledWith("rec-1")
  })

  it("permite editar o destino do pote direto na aba Transacoes e recarrega a previa ao atualizar o plano", async () => {
    const onEditarDestino = vi.fn()
    const { rerender } = render(
      <TransacoesDaPartilha
        plano={planoDoMes({ applied: true, incomes: [ENTRADA_A] })}
        contasBancarias={CONTAS as unknown as Account[]}
        versaoDoPlano={0}
        divisoes={[]}
        onDividir={onDividir}
        onDivisoesGeradas={onDivisoesGeradas}
        onDesfazer={onDesfazer}
        onEditarDestino={onEditarDestino}
      />,
    )

    const lista = await screen.findByRole("list", { name: "Transações sugeridas para Salário de outubro" })
    await userEvent.click(within(lista).getByRole("button", { name: "Trocar destino de Guardar" }))
    expect(onEditarDestino).toHaveBeenCalledWith("p-gua")

    const chamadasAntes = post.mock.calls.filter(([url]) => url === "/salary/divisions/preview/").length
    rerender(
      <TransacoesDaPartilha
        plano={planoDoMes({ applied: true, incomes: [ENTRADA_A] })}
        contasBancarias={CONTAS as unknown as Account[]}
        versaoDoPlano={1}
        divisoes={[]}
        onDividir={onDividir}
        onDivisoesGeradas={onDivisoesGeradas}
        onDesfazer={onDesfazer}
        onEditarDestino={onEditarDestino}
      />,
    )

    await vi.waitFor(() =>
      expect(post.mock.calls.filter(([url]) => url === "/salary/divisions/preview/").length).toBeGreaterThan(chamadasAntes),
    )
  })
})
