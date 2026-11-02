import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BarraDeAcaoDoMes } from "@/components/salario/BarraDeAcaoDoMes"
import { proximaAcao } from "@/components/salario/IndicadorDeEtapas"
import { api } from "@/services/apiClient"
import type { ParteDoPlanoDoMes, PlanoDoMes } from "@/types/salario"

import { entradaDoMes, resposta } from "./dados"

// PMES-61 e o fluxo da Partilha: a barra fixa com o previsto, o livre, os
// potes que passam e a PRÓXIMA ação pendente da etapa 4 como o único botão
// dourado: "Aplicar nas Rotas" (com a prévia, PMES-48) e, depois, "Dividir
// <entrada>"; sem nada pendente, "Mês aplicado".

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

const DIVERSAO = pote({ id: "p-div", name: "Diversão", amount: "470.36", forecast_total: "633.90", free: "-163.54", excess: "163.54" })
const BOLSA = entradaDoMes({ id: "e-bolsa", description: "Bolsa IC", amount: "4000.00", date: "2026-10-30" })
const VALE = entradaDoMes({ id: "e-vale", description: "Vale", amount: "437.00", date: "2026-10-30" })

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
    incomes: [BOLSA, VALE],
    parts: [pote()],
    to_distribute: [],
    apply_preview: { create: 2, update: 1 },
    ...trocas,
  }
}

const onPlano = vi.fn()
const onAplicado = vi.fn()
const onDividir = vi.fn()
const barra = () => screen.getByRole("region", { name: "Resumo do mês" })
const semNbsp = (texto: string | null) => (texto ?? "").replace(/ /g, " ")
const dourados = (container: HTMLElement) =>
  Array.from(container.querySelectorAll("button")).filter((b) => b.classList.contains("bg-gold"))

function mostrar(p: PlanoDoMes, extra: { editandoPlano?: boolean } = {}) {
  return render(
    <BarraDeAcaoDoMes
      plano={p}
      mes={NOVEMBRO}
      proxima={proximaAcao(p)}
      onPlano={onPlano}
      onAplicado={onAplicado}
      onDividir={onDividir}
      {...extra}
    />,
  )
}

beforeEach(() => vi.clearAllMocks())

describe("Próxima ação da etapa 4", () => {
  it("primeiro os limites nas Rotas, depois a primeira entrada a dividir, e nada quando tudo foi feito", () => {
    expect(proximaAcao(plano())).toEqual({ tipo: "aplicar" })
    expect(proximaAcao(plano({ applied: true }))).toEqual({ tipo: "dividir", entrada: BOLSA })
    expect(
      proximaAcao(plano({ applied: true, incomes: [{ ...BOLSA, division: { id: "d-1", date: "2026-11-01" } }, VALE] })),
    ).toEqual({ tipo: "dividir", entrada: VALE })
    expect(proximaAcao(plano({ applied: true, incomes: [{ ...BOLSA, can_divide: false }] }))).toBeNull()
    // Mês passado não aplica, mas ainda divide
    expect(proximaAcao(plano({ editable: false }))).toEqual({ tipo: "dividir", entrada: BOLSA })
    expect(proximaAcao(plano({ has_plan: false }))).toBeNull()
  })
})

describe("Barra de ação do mês", () => {
  it('mostra o previsto, o livre e "1 pote passa do valor"', () => {
    mostrar(plano({ parts: [pote(), DIVERSAO] }))

    // R$ 1.365,00 + R$ 633,90 de R$ 4.437,00
    expect(semNbsp(barra().textContent)).toContain("Previsto R$ 1.998,90 de R$ 4.437,00")
    expect(semNbsp(barra().textContent)).toContain("Livre R$ 2.438,10")
    expect(barra()).toHaveTextContent("1 pote passa do valor")
  })

  it('sem aplicar, a próxima ação é "Aplicar nas Rotas", o único botão dourado', () => {
    const { container } = mostrar(plano())

    expect(barra()).toHaveTextContent("Todos os potes cabem")
    expect(dourados(container).map((b) => b.textContent)).toEqual(["Aplicar nas Rotas"])
  })

  it('aplicar mostra "Vai criar 2 Rotas e atualizar 1", e "Cancelar" não chama a API', async () => {
    mostrar(plano())

    await userEvent.click(screen.getByRole("button", { name: "Aplicar nas Rotas" }))
    const previa = await screen.findByRole("dialog")
    expect(previa).toHaveTextContent("Vai criar 2 Rotas e atualizar 1")
    await userEvent.click(within(previa).getByRole("button", { name: "Cancelar" }))

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
  })

  it("confirmar chama a API e entrega o plano aplicado", async () => {
    post.mockImplementation((() =>
      resposta(plano({ applied: true, applied_at: "2026-11-01T10:00:00-03:00" }))) as typeof api.post)
    mostrar(plano())

    await userEvent.click(screen.getByRole("button", { name: "Aplicar nas Rotas" }))
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirmar" }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/month-plan/apply/", { year: 2026, month: 11 }))
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledTimes(1))
    expect(onAplicado).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith("Plano aplicado nas Rotas.")
  })

  it('aplicado, a próxima ação vira "Dividir Bolsa IC", em ouro, e abre a revisão daquela entrada', async () => {
    const { container } = mostrar(plano({ applied: true }))

    expect(dourados(container).map((b) => b.textContent)).toEqual(["Dividir Bolsa IC"])
    expect(within(barra()).queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
    await userEvent.click(within(barra()).getByRole("button", { name: "Dividir Bolsa IC" }))
    expect(onDividir).toHaveBeenCalledWith("e-bolsa")
  })

  it('com tudo feito, mostra "Mês aplicado" sem botão dourado', () => {
    const divididas = [BOLSA, VALE].map((e) => ({ ...e, division: { id: `d-${e.id}`, date: "2026-11-01" } }))
    const { container } = mostrar(plano({ applied: true, incomes: divididas }))

    expect(within(barra()).getByRole("status")).toHaveTextContent("Mês aplicado")
    expect(dourados(container)).toHaveLength(0)
  })

  it("com o plano de divisão em edição, pede para salvar o plano em vez de oferecer a ação", () => {
    const { container } = mostrar(plano(), { editandoPlano: true })

    expect(barra()).toHaveTextContent("Salve o plano para seguir")
    expect(dourados(container)).toHaveLength(0)
  })

  it("mês passado sem aplicar não oferece aplicar", () => {
    mostrar(plano({ editable: false, is_current_month: false }))

    expect(screen.queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
    expect(within(barra()).getByRole("button", { name: "Dividir Bolsa IC" })).toBeInTheDocument()
  })
})
