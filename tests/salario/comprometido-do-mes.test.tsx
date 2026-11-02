import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { toast } from "sonner"

import { ComprometidoDoMes } from "@/components/salario/ComprometidoDoMes"
import { PoteDoMes } from "@/components/salario/PoteDoMes"
import { api } from "@/services/apiClient"
import type { ComprometidoDoMes as Comprometido, ItemDoComprometido, ParteDoPlanoDoMes } from "@/types/salario"

import { categoriaDoMes, planoDoMes, resposta } from "./dados"

// AD-069: o dinheiro comprometido do mês acima das etapas, com a linha do
// tempo e "Não repete mais"; e o comprometido na barra de cada pote.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const post = vi.mocked(api.post)
const NOVEMBRO = { year: 2026, month: 11 }
// O Intl separa "R$" do valor com espaço sem quebra
const semNbsp = (texto: string | null) => (texto ?? "").replace(/ /g, " ")

function item(trocas: Partial<ItemDoComprometido> = {}): ItemDoComprometido {
  return {
    id: "t-1",
    key: null,
    description: "Capacetes",
    date: "2026-11-04",
    amount: "529.94",
    origin: "pending",
    status: "pending",
    category: "cat-transporte",
    category_name: "Transporte",
    part: { id: "p-nec", name: "Necessidades" },
    ...trocas,
  }
}

const HBO = item({
  id: null,
  key: "hbo max",
  description: "Hbo max",
  date: "2026-11-10",
  amount: "10.00",
  origin: "repeat",
  status: "expected",
  category: "cat-lazer",
  category_name: "Lazer",
  part: { id: "p-div", name: "Diversão" },
})

function comprometido(trocas: Partial<Comprometido> = {}): Comprometido {
  return {
    total: "539.94",
    paid: "0.00",
    to_pay: "529.94",
    repeats: "10.00",
    outside: "0.00",
    late_count: 0,
    free: "4163.06",
    items: [item(), HBO],
    ...trocas,
  }
}

function mostrar(dados: Comprometido, { total = "4703.00" as string | null, editavel = true, onPlano = vi.fn() } = {}) {
  render(<ComprometidoDoMes comprometido={dados} total={total} mes={NOVEMBRO} editavel={editavel} onPlano={onPlano} />)
  return screen.queryByRole("region", { name: "Comprometido de novembro" }) as HTMLElement
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("Comprometido do mês", () => {
  it("mostra o salário, o comprometido e o não comprometido", () => {
    const regiao = mostrar(comprometido())

    const valores = within(regiao).getAllByRole("definition").map((d) => semNbsp(d.textContent))
    expect(valores).toEqual(["R$ 4.703,00", "R$ 539,94", "R$ 4.163,06"])
    expect(semNbsp(regiao.textContent)).toContain("A pagar R$ 529,94")
    expect(semNbsp(regiao.textContent)).toContain("Se repetem R$ 10,00")
  })

  it("sem salário no mês, o não comprometido fica sem valor", () => {
    const regiao = mostrar(comprometido({ free: null }), { total: null })

    expect(within(regiao).getAllByRole("definition").map((d) => semNbsp(d.textContent))).toEqual(["—", "R$ 539,94", "—"])
  })

  it("sem nenhum gasto comprometido, não aparece", () => {
    const regiao = mostrar(comprometido({ items: [], total: "0.00", to_pay: "0.00", repeats: "0.00" }))

    expect(regiao).toBeNull()
  })

  it("avisa dos atrasados e do que está fora dos potes", () => {
    const regiao = mostrar(comprometido({ late_count: 2, outside: "216.76" }))

    const avisos = within(regiao).getAllByRole("note").map((n) => semNbsp(n.textContent))
    expect(avisos).toEqual([
      "2 gastos com a data passada e ainda não pagos.",
      "R$ 216,76 estão em categorias fora dos potes ou sem categoria. Esse dinheiro também sai do salário.",
    ])
  })

  it("abre a linha do tempo com a situação, a categoria e o pote de cada gasto", async () => {
    const regiao = mostrar(
      comprometido({ items: [item({ status: "late" }), HBO, item({ id: "t-2", description: "Sem dono", category: null, category_name: null, part: null, status: "paid" })] }),
    )

    await userEvent.click(within(regiao).getByRole("button", { name: "Ver os 3 gastos de novembro" }))

    const linhas = within(within(regiao).getByRole("list", { name: "Gastos comprometidos de novembro" })).getAllByRole("listitem")
    expect(linhas.map((l) => semNbsp(l.textContent))).toEqual([
      "04/11CapacetesAtrasadoTransporte · NecessidadesR$ 529,94",
      "por volta de ~10/11Hbo maxVai repetirLazer · Diversão Não repete maisR$ 10,00",
      "04/11Sem donoPagoSem categoria · Fora dos potesR$ 529,94",
    ])
  })

  it("Não repete mais grava a dispensa, mostra o plano novo e oferece desfazer", async () => {
    const onPlano = vi.fn()
    const novo = planoDoMes()
    post.mockImplementation((() => resposta(novo)) as typeof api.post)
    const regiao = mostrar(comprometido(), { onPlano })
    await userEvent.click(within(regiao).getByRole("button", { name: /Ver os/ }))

    await userEvent.click(within(regiao).getByRole("button", { name: "Não repete mais" }))

    expect(post).toHaveBeenCalledWith("/salary/month-plan/repeats/", {
      ...NOVEMBRO,
      key: "hbo max",
      category: "cat-lazer",
      repeats: false,
    })
    await vi.waitFor(() => expect(onPlano).toHaveBeenCalledWith(novo))
    const [mensagem, opcoes] = vi.mocked(toast.success).mock.calls[0] as unknown as [string, { action: { onClick: () => void } }]
    expect(mensagem).toBe('"Hbo max" não repete mais.')

    opcoes.action.onClick()

    await vi.waitFor(() =>
      expect(post).toHaveBeenLastCalledWith("/salary/month-plan/repeats/", {
        ...NOVEMBRO,
        key: "hbo max",
        category: "cat-lazer",
        repeats: true,
      }),
    )
  })

  it("no mês passado, não tem Não repete mais", async () => {
    const regiao = mostrar(comprometido(), { editavel: false })

    await userEvent.click(within(regiao).getByRole("button", { name: /Ver os/ }))

    expect(within(regiao).queryByRole("button", { name: "Não repete mais" })).not.toBeInTheDocument()
  })
})

function pote(trocas: Partial<ParteDoPlanoDoMes> = {}): ParteDoPlanoDoMes {
  return {
    id: "p-nec",
    name: "Necessidades",
    amount: "2000.00",
    forecast_total: "1000.00",
    free: "1000.00",
    excess: "0.00",
    spent: null,
    deviation: null,
    committed: "500.00",
    categories: [categoriaDoMes({ part: "p-nec", forecast: "1000.00" })],
    ...trocas,
  }
}

function mostrarPote(parte: ParteDoPlanoDoMes) {
  render(
    <PoteDoMes
      parte={parte}
      indice={0}
      potes={[{ id: "p-nec", name: "Necessidades" }]}
      categorias={[]}
      mes={NOVEMBRO}
      editavel
      onPlano={vi.fn()}
      onMovida={vi.fn()}
    />,
  )
  return screen.getByRole("region", { name: parte.name })
}

describe("Comprometido no pote", () => {
  it("a barra mostra o comprometido na frente do previsto e a linha diz quanto é", () => {
    const regiao = mostrarPote(pote())

    expect(regiao.querySelector<HTMLElement>("[data-barra-do-comprometido]")?.style.transform).toBe("scaleX(0.25)")
    expect(regiao.querySelector<HTMLElement>("[data-barra-do-previsto]")?.style.transform).toBe("scaleX(0.5)")
    expect(semNbsp(regiao.textContent)).toContain("Comprometido R$ 500,00")
  })

  it("sem comprometido, só a barra do previsto", () => {
    const regiao = mostrarPote(pote({ committed: "0.00" }))

    expect(regiao.querySelector("[data-barra-do-comprometido]")).toBeNull()
    expect(regiao.textContent).not.toContain("Comprometido")
  })
})
