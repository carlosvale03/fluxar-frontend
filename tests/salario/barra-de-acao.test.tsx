import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BarraDeAcaoDoMes } from "@/components/salario/BarraDeAcaoDoMes"
import { api } from "@/services/apiClient"
import type { ParteDoPlanoDoMes, PlanoDoMes } from "@/types/salario"

import { resposta } from "./dados"

// PMES-61: a barra fixa com o previsto, o livre e os potes que passam.
// PMES-47: "Pronto para aplicar" com "Aplicar nas Rotas" como o único botão
// dourado. PMES-48: a prévia antes de aplicar. PMES-49: o selo do aplicado.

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
    apply_preview: { create: 2, update: 1 },
    ...trocas,
  }
}

const onPlano = vi.fn()
const barra = () => screen.getByRole("region", { name: "Resumo do mês" })
const semNbsp = (texto: string | null) => (texto ?? "").replace(/ /g, " ")

beforeEach(() => vi.clearAllMocks())

describe("Barra de ação do mês", () => {
  it('mostra o previsto, o livre e "1 pote passa do valor"', () => {
    render(<BarraDeAcaoDoMes plano={plano({ parts: [pote(), DIVERSAO] })} mes={NOVEMBRO} onPlano={onPlano} />)

    // R$ 1.365,00 + R$ 633,90 de R$ 4.437,00
    expect(semNbsp(barra().textContent)).toContain("Previsto R$ 1.998,90 de R$ 4.437,00")
    expect(semNbsp(barra().textContent)).toContain("Livre R$ 2.438,10")
    expect(barra()).toHaveTextContent("1 pote passa do valor")
    expect(barra()).not.toHaveTextContent("Pronto para aplicar")
  })

  it('sem pendências, mostra "Pronto para aplicar" e "Aplicar nas Rotas" é o único botão dourado', () => {
    const { container } = render(<BarraDeAcaoDoMes plano={plano()} mes={NOVEMBRO} onPlano={onPlano} />)

    expect(barra()).toHaveTextContent("Pronto para aplicar")
    expect(barra()).toHaveTextContent("Todos os potes cabem")
    const dourados = Array.from(container.querySelectorAll("button")).filter((b) => b.classList.contains("bg-gold"))
    expect(dourados.map((b) => b.textContent)).toEqual(["Aplicar nas Rotas"])
  })

  it("com entradas a confirmar, não diz que está pronto", () => {
    render(<BarraDeAcaoDoMes plano={plano({ total_origin: "sugestao" })} mes={NOVEMBRO} onPlano={onPlano} />)

    expect(barra()).not.toHaveTextContent("Pronto para aplicar")
    expect(within(barra()).getByRole("button", { name: "Aplicar nas Rotas" })).toBeInTheDocument()
  })

  it('aplicar mostra "Vai criar 2 Rotas e atualizar 1", e "Cancelar" não chama a API', async () => {
    render(<BarraDeAcaoDoMes plano={plano()} mes={NOVEMBRO} onPlano={onPlano} />)

    await userEvent.click(screen.getByRole("button", { name: "Aplicar nas Rotas" }))
    const previa = await screen.findByRole("dialog")
    expect(previa).toHaveTextContent("Vai criar 2 Rotas e atualizar 1")
    await userEvent.click(within(previa).getByRole("button", { name: "Cancelar" }))

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
  })

  it("confirmar chama a API e mostra o selo com a data", async () => {
    post.mockImplementation((() =>
      resposta(plano({ applied: true, applied_at: "2026-11-01T10:00:00-03:00" }))) as typeof api.post)
    const { rerender } = render(<BarraDeAcaoDoMes plano={plano()} mes={NOVEMBRO} onPlano={onPlano} />)

    await userEvent.click(screen.getByRole("button", { name: "Aplicar nas Rotas" }))
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirmar" }))

    await vi.waitFor(() => expect(post).toHaveBeenCalledWith("/salary/month-plan/apply/", { year: 2026, month: 11 }))
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledTimes(1))
    expect(toast.success).toHaveBeenCalledWith("Plano aplicado nas Rotas.")

    // O container devolve o plano aplicado
    rerender(<BarraDeAcaoDoMes plano={onPlano.mock.calls[0][0]} mes={NOVEMBRO} onPlano={onPlano} />)
    expect(screen.getByRole("status")).toHaveTextContent(
      "Aplicado nas Rotas em 01/11/2026. As mudanças vão direto para as Rotas.",
    )
    expect(screen.getByRole("status")).toHaveClass("animate-az-done")
    expect(screen.queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
  })

  it("o plano que já vem aplicado mostra o selo sem o pulso", () => {
    render(
      <BarraDeAcaoDoMes plano={plano({ applied: true, applied_at: "2026-11-01T10:00:00-03:00" })} mes={NOVEMBRO} onPlano={onPlano} />,
    )

    expect(screen.getByRole("status")).toHaveTextContent("Aplicado nas Rotas em 01/11/2026.")
    expect(screen.getByRole("status")).not.toHaveClass("animate-az-done")
  })

  it("mês passado sem aplicar não oferece o botão", () => {
    render(<BarraDeAcaoDoMes plano={plano({ editable: false, is_current_month: false })} mes={NOVEMBRO} onPlano={onPlano} />)

    expect(screen.queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
  })
})
