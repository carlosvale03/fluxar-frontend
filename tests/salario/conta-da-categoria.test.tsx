import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CategoriaDoPlano } from "@/components/salario/CategoriaDoPlano"
import { PoteDoMes } from "@/components/salario/PoteDoMes"
import { RevisaoDaDivisao as Revisao } from "@/components/salario/RevisaoDaDivisao"
import { api } from "@/services/apiClient"
import type { CategoriaDoPlanoDoMes, ContaDoPote, ParteDoPlanoDoMes } from "@/types/salario"

import { categoriaDoMes, resposta, revisao } from "./dados"

// AD-068: num pote com mais de uma conta, cada categoria escolhe a conta de
// onde é paga; o pote mostra quanto cabe em cada conta e o que já está nela;
// a revisão mostra, dentro do pote, o que vai para cada conta.

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const put = vi.mocked(api.put)
const post = vi.mocked(api.post)

const POTES = [
  { id: "p-nec", name: "Necessidades" },
  { id: "p-div", name: "Diversão" },
]
const NOVEMBRO = { year: 2026, month: 11 }
const INTER: ContaDoPote = { id: "c-inter", name: "Banco Inter", primary: true }
const VALE: ContaDoPote = { id: "c-vale", name: "Conta do vale alimentação", primary: false }
const SUPERMERCADO = categoriaDoMes({ category: "cat-super", category_name: "Supermercado", part: "p-nec", forecast: "500.00" })

const onMovida = vi.fn()
// O Intl separa "R$" do valor com espaço sem quebra
const semNbsp = (texto: string | null) => (texto ?? "").replace(/ /g, " ")

function mostrarCategoria(categoria: CategoriaDoPlanoDoMes, contas: ContaDoPote[], editavel = true) {
  render(
    <ul>
      <CategoriaDoPlano
        categoria={categoria}
        potes={POTES}
        mes={NOVEMBRO}
        editavel={editavel}
        onPlano={vi.fn()}
        onMovida={onMovida}
        contas={contas}
      />
    </ul>,
  )
  return screen.getByRole("listitem", { name: categoria.category_name })
}

beforeEach(() => {
  vi.clearAllMocks()
  put.mockImplementation(((_url: string, corpo: unknown) => resposta(corpo)) as typeof api.put)
})

describe("Conta da categoria no pote", () => {
  it("com uma conta só, a linha não tem o seletor", () => {
    const linha = mostrarCategoria(SUPERMERCADO, [INTER])

    expect(within(linha).queryByRole("combobox", { name: "Conta de Supermercado" })).not.toBeInTheDocument()
  })

  it("com mais de uma conta, não repete a primeira conta na linha", () => {
    const linha = mostrarCategoria(SUPERMERCADO, [INTER, VALE])

    expect(linha).not.toHaveTextContent("· Banco Inter")
  })

  it("mostra a conta escolhida que vem do plano", () => {
    const linha = mostrarCategoria({ ...SUPERMERCADO, account: { id: "c-vale", name: VALE.name } }, [INTER, VALE])

    expect(linha).toHaveTextContent(`· ${VALE.name}`)
  })

  it("trocar a conta pelo menu grava para todos os meses e relê o plano", async () => {
    const linha = mostrarCategoria(SUPERMERCADO, [INTER, VALE])

    await userEvent.click(within(linha).getByRole("button", { name: "Ações de Supermercado" }))
    await userEvent.click(await screen.findByRole("button", { name: /Trocar conta/ }))
    const lista = await screen.findByRole("listbox", { name: "Conta de Supermercado" })
    await userEvent.click(within(lista).getByRole("button", { name: VALE.name }))

    expect(put).toHaveBeenCalledWith("/salary/category-parts/", {
      category: "cat-super",
      part: "p-nec",
      account: "c-vale",
      year: 2026,
      month: 11,
    })
    await vi.waitFor(() => expect(onMovida).toHaveBeenCalledTimes(1))
  })

  it("voltar para a primeira conta grava nulo", async () => {
    const linha = mostrarCategoria({ ...SUPERMERCADO, account: { id: "c-vale", name: VALE.name } }, [INTER, VALE])

    await userEvent.click(within(linha).getByRole("button", { name: "Ações de Supermercado" }))
    await userEvent.click(await screen.findByRole("button", { name: /Trocar conta/ }))
    const lista = await screen.findByRole("listbox", { name: "Conta de Supermercado" })
    await userEvent.click(within(lista).getByRole("button", { name: "Banco Inter" }))

    expect(put).toHaveBeenCalledWith("/salary/category-parts/", {
      category: "cat-super",
      part: "p-nec",
      account: null,
      year: 2026,
      month: 11,
    })
  })

  it("no mês passado, mostra a conta sem ação de trocar", async () => {
    const linha = mostrarCategoria({ ...SUPERMERCADO, account: { id: "c-vale", name: VALE.name } }, [INTER, VALE], false)

    expect(linha).toHaveTextContent(`· ${VALE.name}`)
    await userEvent.click(within(linha).getByRole("button", { name: "Ações de Supermercado" }))
    expect(screen.queryByRole("button", { name: /Trocar conta/ })).not.toBeInTheDocument()
  })
})

function pote(trocas: Partial<ParteDoPlanoDoMes> = {}): ParteDoPlanoDoMes {
  return {
    id: "p-nec",
    name: "Necessidades",
    amount: "2440.35",
    forecast_total: "500.00",
    free: "1940.35",
    excess: "0.00",
    spent: null,
    deviation: null,
    accounts: [INTER, VALE],
    accounts_split: [
      { ...INTER, amount: "1940.35", received: "0.00" },
      { ...VALE, amount: "500.00", received: "0.00" },
    ],
    categories: [SUPERMERCADO],
    ...trocas,
  }
}

function mostrarPote(parte: ParteDoPlanoDoMes) {
  render(
    <PoteDoMes
      parte={parte}
      indice={0}
      potes={POTES}
      categorias={[]}
      mes={NOVEMBRO}
      editavel
      onPlano={vi.fn()}
      onMovida={onMovida}
      abertoDeInicio
    />,
  )
  return screen.getByRole("region", { name: parte.name })
}

describe("Quanto cabe em cada conta do pote", () => {
  it("mostra o valor de cada conta", () => {
    const regiao = mostrarPote(pote())

    const lista = within(regiao).getByRole("list", { name: "Quanto cabe em cada conta de Necessidades" })
    expect(semNbsp(lista.textContent)).toBe(
      "Banco Inter· recebe as transferências ·R$ 1.940,35Conta do vale alimentação· também guarda ·R$ 500,00",
    )
    // Uma lista só: as contas não aparecem de novo em "Contas de Necessidades"
    expect(within(regiao).queryByRole("list", { name: "Contas de Necessidades" })).not.toBeInTheDocument()
  })

  it("com dinheiro já na conta, mostra quanto dela já está lá", () => {
    const regiao = mostrarPote(
      pote({
        accounts_split: [
          { ...INTER, amount: "2137.00", received: "0.00" },
          { ...VALE, amount: "500.00", received: "437.00" },
        ],
      }),
    )

    const lista = within(regiao).getByRole("list", { name: "Quanto cabe em cada conta de Necessidades" })
    const [inter, vale] = within(lista).getAllByRole("listitem")
    expect(semNbsp(inter.textContent)).not.toContain("já está nela")
    expect(semNbsp(vale.textContent)).toContain("(R$ 437,00 de R$ 500,00 já está nela)")
  })

  it("com uma conta só, não mostra a divisão por conta", () => {
    const regiao = mostrarPote(
      pote({ accounts: [INTER], accounts_split: [{ ...INTER, amount: "2440.35", received: "0.00" }] }),
    )

    expect(within(regiao).queryByRole("list", { name: /Quanto cabe em cada conta/ })).not.toBeInTheDocument()
  })

  it("as categorias do pote ocultam a conta principal e permitem trocar pelo menu", async () => {
    const regiao = mostrarPote(pote())
    const linha = within(regiao).getByRole("listitem", { name: "Supermercado" })

    expect(linha).not.toHaveTextContent("· Banco Inter")
    await userEvent.click(within(linha).getByRole("button", { name: "Ações de Supermercado" }))
    expect(await screen.findByRole("button", { name: /Trocar conta/ })).toBeInTheDocument()
  })
})

describe("Revisão com um pote em duas contas", () => {
  const origem = { id: "conta-salario", name: "Banco Azul" }
  const base = { part_id: "p-nec", name: "Necessidades", destination_type: "ACCOUNT" as const, reduced: false, adjusted: false, origin_account: origem }
  const PREVIA = revisao({
    items: [
      { ...base, destination_name: "Banco Inter", account_name: "Banco Inter", amount: "2137.00", spent: "0.00", transfer: "2137.00", exceeded: "0.00", generates_transaction: true },
      { ...base, destination_name: VALE.name, account_name: VALE.name, amount: "63.00", spent: "0.00", transfer: "63.00", exceeded: "0.00", generates_transaction: true },
      revisao().items[2],
    ],
    total: "2800.00",
    free: "1200.00",
  })

  it("mostra o pote uma vez, com as linhas de cada conta, e o ajuste pelo valor do pote", async () => {
    post.mockImplementation((() => resposta(PREVIA)) as typeof api.post)
    render(<Revisao recebimentoId="rec-1" onOpenChange={vi.fn()} onGerada={vi.fn()} onDesfazer={vi.fn()} />)

    const lancamentos = await screen.findByRole("list", { name: "Lançamentos que serão criados" })
    const necessidades = within(lancamentos).getAllByRole("listitem", { name: "Necessidades" })
    expect(necessidades).toHaveLength(1)
    const contas = within(necessidades[0]).getByRole("list", { name: "Contas de Necessidades" })
    expect(within(contas).getAllByRole("listitem").map((li) => semNbsp(li.textContent))).toEqual([
      "Banco AzulBanco Inter·R$ 2.137,00",
      `Banco Azul${VALE.name}·R$ 63,00`,
    ])
    const ajuste = within(necessidades[0]).getByRole("textbox", { name: "Ajustar Necessidades" }) as HTMLInputElement
    expect(semNbsp(ajuste.value)).toBe("R$ 2.200,00")
    expect(semNbsp(screen.getByRole("button", { name: /^Gerar/ }).textContent)).toBe("Gerar 3 lançamentos de R$ 2.800,00")
  })
})
