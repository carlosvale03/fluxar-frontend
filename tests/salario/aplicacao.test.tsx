import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AplicacaoDoMes } from "@/components/salario/AplicacaoDoMes"
import { api } from "@/services/apiClient"
import type { DivisaoDoSalario, PlanoDoMes } from "@/types/salario"

import { divisao, entradaDoMes, planoDoMes, resposta } from "./dados"

// Fluxo da Partilha, etapa 4: duas ações, nesta ordem, cada uma com o estado.
// (a) "Limites nas Rotas", com a prévia "Vai criar N Rotas e atualizar M" e o
// selo de aplicado (PLANO-26, PMES-48, PMES-49). (b) "Dinheiro nos potes": a
// entrada que pode ser dividida e ainda não foi tem "Dividir", que abre a
// revisão com o id dela; as divisões feitas aparecem com "Desfazer" (AD-064).

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const post = vi.mocked(api.post)
const NOVEMBRO = { year: 2026, month: 11 }

const BOLSA = entradaDoMes({ id: "e-bolsa", description: "Bolsa IC", amount: "4000.00", date: "2026-10-30", account_name: "Nubank" })
const VALE = entradaDoMes({ id: "e-vale", description: "Vale", amount: "437.00", date: "2026-10-30" })

const onPlano = vi.fn()
const onAplicado = vi.fn()
const onDividir = vi.fn()
const onDesfazer = vi.fn()

function mostrar(
  plano: PlanoDoMes,
  { acabouDeAplicar = false, divisoes = [] as DivisaoDoSalario[] }: { acabouDeAplicar?: boolean; divisoes?: DivisaoDoSalario[] } = {},
) {
  return render(
    <AplicacaoDoMes
      plano={plano}
      mes={NOVEMBRO}
      onPlano={onPlano}
      acabouDeAplicar={acabouDeAplicar}
      reduzido={false}
      onAplicado={onAplicado}
      onDividir={onDividir}
      divisoes={divisoes}
      onDesfazer={onDesfazer}
    />,
  )
}

const rotas = () => screen.getByRole("region", { name: "Limites nas Rotas" })
const dinheiro = () => screen.getByRole("region", { name: "Dinheiro nos potes" })

beforeEach(() => vi.clearAllMocks())

describe("Aplicação do mês", () => {
  it("mostra as duas ações nesta ordem: limites nas Rotas e dinheiro nos potes", () => {
    const { container } = mostrar(planoDoMes({ incomes: [BOLSA] }))

    const titulos = Array.from(container.querySelectorAll("h3")).map((h) => h.textContent)
    expect(titulos).toEqual(["Limites nas Rotas", "Dinheiro nos potes"])
  })

  it('sem aplicar, os limites mostram "Vai criar N Rotas e atualizar M" e aplicam pela prévia', async () => {
    post.mockImplementation((() => resposta(planoDoMes({ applied: true }))) as typeof api.post)
    mostrar(planoDoMes({ apply_preview: { create: 3, update: 1 } }))

    expect(rotas()).toHaveTextContent("Vai criar 3 Rotas e atualizar 1")
    expect(rotas()).toHaveAttribute("data-acao-estado", "a-fazer")
    const botao = within(rotas()).getByRole("button", { name: "Aplicar nas Rotas" })
    await userEvent.click(botao)
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirmar" }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/month-plan/apply/", { year: 2026, month: 11 }))
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledTimes(1))
    expect(onAplicado).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith("Plano aplicado nas Rotas.")
  })

  it("já aplicado com update > 0 e create === 0 continua Aplicado; com create > 0 mostra Atualizar Rotas (N)", () => {
    const { unmount } = mostrar(planoDoMes({ applied: true, apply_preview: { create: 0, update: 3 } }))
    expect(rotas()).toHaveAttribute("data-acao-estado", "feita")
    expect(within(rotas()).getByRole("status")).toHaveTextContent("Aplicado")
    expect(within(rotas()).queryByRole("button", { name: /Atualizar Rotas/ })).not.toBeInTheDocument()
    unmount()

    mostrar(planoDoMes({ applied: true, apply_preview: { create: 2, update: 3 } }))
    expect(rotas()).toHaveAttribute("data-acao-estado", "a-fazer")
    expect(within(rotas()).getByRole("button", { name: "Atualizar Rotas (2)" })).toBeInTheDocument()
  })

  it("aplicado, mostra o selo com a data; o pulso só logo depois de aplicar", () => {
    const aplicado = planoDoMes({ applied: true, applied_at: "2026-11-01T10:00:00-03:00" })
    const { unmount } = mostrar(aplicado, { acabouDeAplicar: true })

    expect(rotas()).toHaveTextContent("Aplicado nas Rotas em 01/11/2026. As mudanças vão direto para as Rotas.")
    expect(rotas()).toHaveAttribute("data-acao-estado", "feita")
    expect(within(rotas()).getByRole("status")).toHaveTextContent("Aplicado")
    expect(within(rotas()).getByRole("status")).toHaveClass("animate-az-done")
    expect(within(rotas()).queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
    unmount()

    mostrar(aplicado)
    expect(within(rotas()).getByRole("status")).not.toHaveClass("animate-az-done")
  })

  it('"Dividir" aparece só na entrada a dividir e abre a revisão com o id dela', async () => {
    const dividida = { ...VALE, division: { id: "div-1", date: "2026-11-01" } }
    mostrar(planoDoMes({ applied: true, incomes: [BOLSA, dividida] }))

    expect(dinheiro()).toHaveTextContent("1 entrada a dividir")
    const lista = within(dinheiro()).getByRole("list", { name: "Entradas para dividir" })
    const bolsa = within(lista).getByRole("listitem", { name: "Bolsa IC" })
    expect(bolsa).toHaveTextContent("30/10 · Nubank")
    expect(bolsa).toHaveTextContent("R$ 4.000,00")
    expect(within(within(lista).getByRole("listitem", { name: "Vale" })).queryByRole("button")).not.toBeInTheDocument()
    expect(within(lista).getByRole("listitem", { name: "Vale" })).toHaveTextContent("Dividida em 01/11")

    await userEvent.click(within(bolsa).getByRole("button", { name: "Dividir Bolsa IC" }))
    expect(onDividir).toHaveBeenCalledWith("e-bolsa")
  })

  it("com todas divididas, a ação fica concluída", () => {
    const divididas = [BOLSA, VALE].map((e) => ({ ...e, division: { id: `d-${e.id}`, date: "2026-11-01" } }))
    mostrar(planoDoMes({ applied: true, incomes: divididas }))

    expect(dinheiro()).toHaveTextContent("Todas as entradas foram divididas.")
    expect(dinheiro()).toHaveAttribute("data-acao-estado", "feita")
    expect(within(dinheiro()).queryByRole("button", { name: /^Dividir/ })).not.toBeInTheDocument()
  })

  it("sem entradas no mês, diz que elas vêm da etapa 2", () => {
    mostrar(planoDoMes({ incomes: [], total: null, total_origin: null }))

    expect(dinheiro()).toHaveTextContent("Escolha as entradas na etapa 2 para dividir o dinheiro delas.")
    expect(dinheiro()).toHaveAttribute("data-acao-estado", "esperando")
  })

  it('as divisões feitas aparecem com "Desfazer"', async () => {
    mostrar(planoDoMes({ applied: true }), { divisoes: [divisao()] })

    const lista = within(dinheiro()).getByRole("list", { name: "Divisões recentes" })
    const [item] = within(lista).getAllByRole("listitem")
    expect(item).toHaveTextContent("Salário de outubro: R$ 3.000,00, recebida em 05/10/2026")
    await userEvent.click(within(item).getByRole("button", { name: /^Desfazer divisão/ }))
    expect(onDesfazer).toHaveBeenCalledWith(divisao())
  })

  it("mês passado não aplica nas Rotas, só leitura", () => {
    mostrar(planoDoMes({ editable: false, is_current_month: false }))

    expect(rotas()).toHaveTextContent("Mês passado: só leitura.")
    expect(within(rotas()).queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
  })

  // AD-066
  it('"Limites nas Rotas" usa a prévia nova e diz que só as categorias em potes viram Rota', async () => {
    mostrar(planoDoMes({ apply_preview: { create: 17, update: 2 } }))

    expect(rotas()).toHaveTextContent("Vai criar 17 Rotas e atualizar 2")
    expect(rotas()).toHaveTextContent("Só as categorias que estão em potes viram Rota.")
    await userEvent.click(within(rotas()).getByRole("button", { name: "Aplicar nas Rotas" }))
    expect(await screen.findByRole("dialog")).toHaveTextContent("Só as categorias que estão em potes viram Rota.")
  })

  it('a entrada que já está numa conta do pote aparece "Já está em Necessidades", sem "Dividir"', () => {
    const vale = { ...VALE, state: "ja_no_pote" as const, destination: { id: "p-ess", name: "Necessidades" } }
    mostrar(planoDoMes({ applied: true, incomes: [BOLSA, vale] }))

    const lista = within(dinheiro()).getByRole("list", { name: "Entradas para dividir" })
    const linha = within(lista).getByRole("listitem", { name: "Vale" })
    expect(linha).toHaveTextContent("Já está em Necessidades")
    expect(within(linha).queryByRole("button")).not.toBeInTheDocument()
    expect(within(lista).getByRole("button", { name: "Dividir Bolsa IC" })).toBeInTheDocument()
    expect(dinheiro()).toHaveTextContent("1 entrada a dividir")
  })

  it("só com entradas que já estão nos potes, não há nada a dividir", () => {
    const vale = { ...VALE, state: "ja_no_pote" as const, destination: { id: "p-ess", name: "Necessidades" } }
    mostrar(planoDoMes({ applied: true, incomes: [vale] }))

    expect(dinheiro()).toHaveTextContent("Nada a dividir: as entradas que faltam já estão nos potes.")
    expect(dinheiro()).toHaveAttribute("data-acao-estado", "feita")
    expect(within(dinheiro()).queryByRole("button", { name: /^Dividir/ })).not.toBeInTheDocument()
  })
})
