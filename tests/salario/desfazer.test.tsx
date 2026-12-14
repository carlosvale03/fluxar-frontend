import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"

import { usuario } from "../permissoes/acesso"
import {
  CATEGORIAS_DE_RECEITA,
  CONTAS,
  METAS,
  MODELOS,
  PLANO_SALVO,
  divisao,
  dividirPelaPagina,
  planoDoMes,
  referencias,
  resposta,
  revisao,
} from "./dados"

// SALARIO-45: "Desfazer divisão" lista as transações que serão removidas e
// pede confirmação; confirmar chama o desfazer e atualiza os salários a
// dividir (SALARIO-47); a recusa do backend aparece no toast (SALARIO-49).

const auth = vi.hoisted(() => ({ user: null as User | null }))
const estadoDoAuth = () => ({ user: auth.user, isLoading: false, refreshUser: vi.fn() })

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/salario",
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("@/contexts/auth-context", () => ({ useAuth: () => estadoDoAuth() }))
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

const get = vi.mocked(api.get)
const post = vi.mocked(api.post)

const DIVISAO = divisao({
  transactions: [
    ...divisao().transactions,
    {
      transfer_id: "tr-2",
      out_transaction_id: "t2-out",
      in_transaction_id: "t2-in",
      kind: "TRANSFER",
      part_name: "Reserva",
      origin_account: { id: "conta-salario", name: "Banco Azul" },
      destination_type: "ACCOUNT",
      destination_name: "Reserva",
      account: "conta-reserva",
      goal: null,
      amount: "300.00",
      date: "2026-10-10",
    },
  ],
})

let desfazer: () => Promise<unknown>
// GET /salary/divisions/?undoable=true
let recentes: () => unknown[]

const chamadasDoDesfazer = () => post.mock.calls.filter(([url]) => url === "/salary/divisions/div-1/undo/")
// O plano do mês traz o estado de cada entrada ("Dividida em" ou "A dividir")
const chamadasDoMes = () => get.mock.calls.filter(([url]) => url === "/salary/month-plan/")
const chamadasDasRecentes = () => get.mock.calls.filter(([url]) => url === "/salary/divisions/")

// Gera a divisão pela revisão e abre a confirmação do desfazer
async function gerarEPedirParaDesfazer() {
  render(<SalarioPage />)
  await screen.findByRole("region", { name: "Dinheiro nos potes" })
  await dividirPelaPagina()
  const janela = await screen.findByRole("dialog")
  await within(janela).findByRole("list", { name: "Lançamentos que serão criados" })
  await userEvent.click(within(janela).getByRole("checkbox", { name: "Confirmo que fiz essas transferências no banco" }))
  await userEvent.click(within(janela).getByRole("button", { name: /^Gerar/ }))
  await userEvent.click(await within(janela).findByRole("button", { name: "Desfazer divisão" }))
  return screen.findByRole("alertdialog")
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  recentes = () => []
  const dados: Record<string, unknown> = {
    "/salary/month-plan/": planoDoMes(),
    "/salary/references/": referencias(),
    "/salary/plan/": PLANO_SALVO,
    "/salary/models/": MODELOS,
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS_DE_RECEITA,
  }
  get.mockImplementation(((url: string) =>
    resposta(url === "/salary/divisions/" ? recentes() : (dados[url] ?? []))) as typeof api.get)
  desfazer = () => resposta({ ...DIVISAO, undone_at: "2026-10-10T13:00:00-03:00" })
  post.mockImplementation(((url: string) => {
    if (url === "/salary/divisions/preview/") return resposta(revisao())
    if (url === "/salary/divisions/") return resposta(DIVISAO)
    if (url === "/salary/divisions/div-1/undo/") return desfazer()
    return resposta({})
  }) as typeof api.post)
})

// A página inteira é pesada no jsdom quando a suíte roda em paralelo
describe("Desfazer a divisão pela tela", { timeout: 15000 }, () => {
  it("a confirmação lista as transações da divisão", async () => {
    const confirmacao = await gerarEPedirParaDesfazer()

    expect(within(confirmacao).getByRole("heading", { name: "Desfazer a divisão?" })).toBeInTheDocument()
    expect(confirmacao).toHaveTextContent("Estes 2 lançamentos serão removidos")
    const itens = within(within(confirmacao).getByRole("list", { name: "Lançamentos que serão removidos" })).getAllByRole("listitem")
    expect(itens).toHaveLength(2)
    expect(itens[0]).toHaveTextContent("Aporte: Guardar")
    expect(itens[0]).toHaveTextContent("Viagem")
    expect(itens[0]).toHaveTextContent("R$ 600,00")
    expect(itens[1]).toHaveTextContent("Transferência: Reserva")
    expect(itens[1]).toHaveTextContent("R$ 300,00")
    expect(itens[1]).toHaveTextContent("10/10/2026")
    expect(chamadasDoDesfazer()).toHaveLength(0)
  })

  it("confirmar chama o desfazer e relê o plano do mês", async () => {
    const confirmacao = await gerarEPedirParaDesfazer()
    // Depois da geração, o plano do mês já foi relido uma vez
    await vi.waitFor(() => expect(chamadasDoMes()).toHaveLength(2))

    await userEvent.click(within(confirmacao).getByRole("button", { name: "Desfazer divisão" }))

    await vi.waitFor(() => expect(chamadasDoDesfazer()).toHaveLength(1))
    await vi.waitFor(() => expect(chamadasDoMes()).toHaveLength(3))
    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(toast.success).toHaveBeenCalledWith("Divisão desfeita. A entrada voltou a ficar a dividir.")
  })

  it("o 400 do prazo aparece no toast, e a confirmação continua aberta", async () => {
    desfazer = () => Promise.reject({ response: { status: 400, data: { detail: "O prazo para desfazer esta divisão acabou." } } })
    const confirmacao = await gerarEPedirParaDesfazer()

    await userEvent.click(within(confirmacao).getByRole("button", { name: "Desfazer divisão" }))

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("O prazo para desfazer esta divisão acabou."))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()
    expect(chamadasDoMes()).toHaveLength(2)
  })

  it("gerar relê as divisões recentes", async () => {
    await gerarEPedirParaDesfazer()

    await vi.waitFor(() => expect(chamadasDasRecentes()).toHaveLength(2))
    expect(chamadasDasRecentes()[0][1]).toEqual({ params: { undoable: true } })
  })

  it("cancelar fecha a confirmação sem desfazer", async () => {
    const confirmacao = await gerarEPedirParaDesfazer()

    await userEvent.click(within(confirmacao).getByRole("button", { name: "Cancelar" }))

    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(chamadasDoDesfazer()).toHaveLength(0)
  })
})

// SALARIO-45 e SALARIO-49: depois de fechado o resultado, as divisões ainda
// no prazo ficam em "Divisões recentes", com o desfazer
describe("Divisões recentes", { timeout: 15000 }, () => {
  it("mostra o salário, a data, o total e até quando dá para desfazer", async () => {
    recentes = () => [DIVISAO]
    render(<SalarioPage />)

    const lista = await screen.findByRole("list", { name: "Divisões recentes" })
    const [item] = within(lista).getAllByRole("listitem")
    expect(item).toHaveTextContent("Salário de outubro: R$ 3.000,00, recebida em 05/10/2026")
    expect(item).toHaveTextContent("Dividido em 10/10/2026")
    expect(item).toHaveTextContent("Total dividido: R$ 600,00")
    expect(item).toHaveTextContent("Você pode desfazer até 17/10/2026")
    expect(chamadasDasRecentes()[0][1]).toEqual({ params: { undoable: true } })
  })

  // SALARIO-68 e SALARIO-70: o que foi descontado das saídas aparece na lista
  // e na confirmação do desfazer
  it("mostra quanto a divisão descontou e em quantas saídas", async () => {
    const descontadas = [
      { id: "s-1", date: "2026-10-06", description: "Mercado", amount: "130.00", type: "EXPENSE" as const, part_name: "Essenciais" },
      { id: null, date: null, description: null, amount: null, type: null, part_name: null },
      { id: "s-2", date: "2026-10-07", description: "Guardar", amount: "100.00", type: "TRANSFER_OUT" as const, part_name: "Guardar" },
    ]
    recentes = () => [
      { ...DIVISAO, outflows: descontadas },
      divisao({ id: "div-2", receipt: { ...DIVISAO.receipt, id: "rec-2", amount: "1000.00" }, outflows: [] }),
    ]
    render(<SalarioPage />)

    const lista = await screen.findByRole("list", { name: "Divisões recentes" })
    const [comDesconto, semDesconto] = within(lista).getAllByRole("listitem")
    expect(comDesconto).toHaveTextContent("Descontou R$ 230,00 em 3 saídas")
    expect(comDesconto).toHaveTextContent("Total dividido: R$ 600,00")
    expect(semDesconto).not.toHaveTextContent("Descontou")

    await userEvent.click(within(comDesconto).getByRole("button", { name: /^Desfazer divisão/ }))
    const confirmacao = await screen.findByRole("alertdialog")
    expect(confirmacao).toHaveTextContent("Descontou R$ 230,00 em 3 saídas. Elas voltam a ficar disponíveis para a próxima divisão.")
  })

  // SALARIO-77: as saídas descontadas que mudaram depois da divisão
  it("avisa quantas saídas mudaram depois da divisão, no singular e no plural", async () => {
    recentes = () => [
      { ...DIVISAO, outflows_changed: 1 },
      divisao({ id: "div-2", receipt: { ...DIVISAO.receipt, id: "rec-2" }, outflows_changed: 2 }),
      divisao({ id: "div-3", receipt: { ...DIVISAO.receipt, id: "rec-3" }, outflows_changed: 0 }),
    ]
    render(<SalarioPage />)

    const lista = await screen.findByRole("list", { name: "Divisões recentes" })
    const [uma, duas, nenhuma] = within(lista).getAllByRole("listitem")
    expect(within(uma).getByRole("status")).toHaveTextContent("1 saída mudou depois da divisão. Desfaça e divida de novo para recalcular.")
    expect(within(duas).getByRole("status")).toHaveTextContent("2 saídas mudaram depois da divisão. Desfaça e divida de novo para recalcular.")
    expect(within(nenhuma).queryByRole("status")).not.toBeInTheDocument()
    expect(nenhuma).not.toHaveTextContent("mudou")
  })

  it("sem divisões no prazo, a seção não aparece", async () => {
    render(<SalarioPage />)

    await screen.findByRole("region", { name: "Dinheiro nos potes" })
    await vi.waitFor(() => expect(chamadasDasRecentes()).toHaveLength(1))
    expect(screen.queryByRole("heading", { name: "Divisões recentes" })).not.toBeInTheDocument()
  })

  it("desfazer pela lista abre a confirmação, desfaz e relê as listas", async () => {
    let desfeita = false
    recentes = () => (desfeita ? [] : [DIVISAO])
    desfazer = () => {
      desfeita = true
      return resposta({ ...DIVISAO, undone_at: "2026-10-11T13:00:00-03:00" })
    }
    render(<SalarioPage />)
    const lista = await screen.findByRole("list", { name: "Divisões recentes" })

    await userEvent.click(within(lista).getByRole("button", { name: /^Desfazer divisão/ }))
    const confirmacao = await screen.findByRole("alertdialog")
    expect(within(within(confirmacao).getByRole("list", { name: "Lançamentos que serão removidos" })).getAllByRole("listitem")).toHaveLength(2)
    await userEvent.click(within(confirmacao).getByRole("button", { name: "Desfazer divisão" }))

    await vi.waitFor(() => expect(chamadasDoDesfazer()).toHaveLength(1))
    await vi.waitFor(() => expect(chamadasDasRecentes()).toHaveLength(2))
    await vi.waitFor(() => expect(chamadasDoMes()).toHaveLength(2))
    await vi.waitFor(() => expect(screen.queryByRole("list", { name: "Divisões recentes" })).not.toBeInTheDocument())
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })
})
