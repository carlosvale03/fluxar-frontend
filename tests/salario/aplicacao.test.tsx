import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AplicacaoDoMes } from "@/components/salario/AplicacaoDoMes"
import { api } from "@/services/apiClient"
import type { PlanoDoMes } from "@/types/salario"

import { categoriaDoMes, entradaDoMes, planoDoMes, resposta } from "./dados"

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

const onPlano = vi.fn()
const onAplicado = vi.fn()
const onIrParaTransacoes = vi.fn()

function mostrar(plano: PlanoDoMes, { acabouDeAplicar = false }: { acabouDeAplicar?: boolean } = {}) {
  return render(
    <AplicacaoDoMes
      plano={plano}
      mes={NOVEMBRO}
      onPlano={onPlano}
      acabouDeAplicar={acabouDeAplicar}
      reduzido={false}
      onAplicado={onAplicado}
      onIrParaTransacoes={onIrParaTransacoes}
    />,
  )
}

const rotas = () => screen.getByRole("region", { name: "Limites nas Rotas" })

beforeEach(() => vi.clearAllMocks())

describe("Aplicação do mês", () => {
  it("foca na criação de Rotas e avisa que nenhuma transação é criada ainda", () => {
    mostrar(
      planoDoMes({
        incomes: [BOLSA],
        parts: [
          {
            id: "p-ess",
            name: "Essenciais",
            amount: "1500.00",
            forecast_total: "800.00",
            free: "700.00",
            excess: "0.00",
            spent: null,
            deviation: null,
            categories: [categoriaDoMes({ forecast: "800.00" })],
          },
        ],
      }),
    )

    expect(rotas()).toHaveTextContent("Aplicar cria apenas os limites nas Rotas. Nenhuma transação será criada agora")
    const resumo = within(rotas()).getByRole("list", { name: "Resumo das Rotas por pote" })
    expect(resumo).toHaveTextContent("Essenciais")
    expect(resumo).toHaveTextContent(/R\$\s800,00/)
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

  it("aplicado, mostra o selo com a data e atalho para a aba Transações", async () => {
    const aplicado = planoDoMes({ applied: true, applied_at: "2026-11-01T10:00:00-03:00" })
    const { unmount } = mostrar(aplicado, { acabouDeAplicar: true })

    expect(rotas()).toHaveTextContent("Aplicado nas Rotas em 01/11/2026. As mudanças vão direto para as Rotas.")
    expect(rotas()).toHaveAttribute("data-acao-estado", "feita")
    expect(within(rotas()).getByRole("status")).toHaveTextContent("Aplicado")
    expect(within(rotas()).getByRole("status")).toHaveClass("animate-az-done")
    expect(within(rotas()).queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()

    await userEvent.click(within(rotas()).getByRole("button", { name: /Ver transações sugeridas/ }))
    expect(onIrParaTransacoes).toHaveBeenCalledTimes(1)
    unmount()

    mostrar(aplicado)
    expect(within(rotas()).getByRole("status")).not.toHaveClass("animate-az-done")
  })

  it("mês passado não aplica nas Rotas, só leitura", () => {
    mostrar(planoDoMes({ editable: false, is_current_month: false }))

    expect(rotas()).toHaveTextContent("Mês passado: só leitura.")
    expect(within(rotas()).queryByRole("button", { name: "Aplicar nas Rotas" })).not.toBeInTheDocument()
  })

  it('"Limites nas Rotas" usa a prévia nova e diz que só as categorias em potes viram Rota', async () => {
    mostrar(planoDoMes({ apply_preview: { create: 17, update: 2 } }))

    expect(rotas()).toHaveTextContent("Vai criar 17 Rotas e atualizar 2")
    expect(rotas()).toHaveTextContent("Só as categorias que estão em potes viram Rota.")
    await userEvent.click(within(rotas()).getByRole("button", { name: "Aplicar nas Rotas" }))
    expect(await screen.findByRole("dialog")).toHaveTextContent("Só as categorias que estão em potes viram Rota.")
  })
})
