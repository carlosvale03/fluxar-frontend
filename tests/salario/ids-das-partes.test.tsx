import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import SalarioPage from "@/app/(app)/salario/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { PlanoDoSalario } from "@/types/salario"

import { usuario } from "../permissoes/acesso"
import { CATEGORIAS_DE_RECEITA, CONTAS, METAS, MODELOS, PLANO_SALVO, referencias, resposta } from "./dados"

// PLANO-05 e AD-059: editar o plano salvo envia o id de cada parte, para o
// mapa de categorias continuar nelas; as partes de um modelo e as partes
// novas vão sem id, e o backend entende a troca de modelo.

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
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const get = vi.mocked(api.get)
const put = vi.mocked(api.put)

function comPlano(plano: PlanoDoSalario) {
  const dados: Record<string, unknown> = {
    "/salary/pending/": [],
    "/salary/references/": referencias(),
    "/salary/plan/": plano,
    "/salary/models/": MODELOS,
    "/accounts/": CONTAS,
    "/goals/": METAS,
    "/categories/": CATEGORIAS_DE_RECEITA,
  }
  get.mockImplementation(((url: string) => resposta(dados[url] ?? [])) as typeof api.get)
}

const partesEnviadas = () => (put.mock.calls[0][1] as { parts: Record<string, unknown>[] }).parts

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario()
  comPlano(PLANO_SALVO)
  put.mockImplementation(((_url: string, corpo: unknown) => resposta({ ...PLANO_SALVO, ...(corpo as object) })) as typeof api.put)
})

describe("Id das partes ao salvar o plano de divisão", { timeout: 15000 }, () => {
  it("editar o plano salvo envia o id de cada parte", async () => {
    render(<SalarioPage />)
    await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Editar plano" }))
    await userEvent.click(screen.getByRole("button", { name: "Salvar plano" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    expect(put.mock.calls[0][0]).toBe("/salary/plan/")
    expect(partesEnviadas().map((p) => [p.id, p.name])).toEqual([
      ["p-ess", "Essenciais"],
      ["p-dis", "Dispensáveis"],
      ["p-gua", "Guardar"],
    ])
  })

  it("escolher um modelo envia as partes sem id", async () => {
    render(<SalarioPage />)
    await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
    await userEvent.click(await screen.findByRole("button", { name: /Trocar de modelo/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Usar o modelo Seis potes" }))
    await userEvent.click(screen.getByRole("button", { name: "Salvar plano" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    const partes = partesEnviadas()
    expect(partes.map((p) => p.name)).toEqual([
      "Necessidades",
      "Liberdade financeira",
      "Poupança para gastos futuros",
      "Educação",
      "Diversão",
      "Doações",
    ])
    for (const parte of partes) expect(parte).not.toHaveProperty("id")
  })

  it("a parte nova adicionada no editor vai sem id, e as do plano salvo com o delas", async () => {
    render(<SalarioPage />)
    await userEvent.click(await screen.findByRole("link", { name: /^Plano/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Editar plano" }))
    await userEvent.click(screen.getByRole("button", { name: "Adicionar pote" }))
    await userEvent.type(screen.getByLabelText("Nome do pote 4"), "Lazer")
    // Valor fixo: os percentuais do plano salvo já somam 100%
    const lazer = within(screen.getByRole("list", { name: "Potes do plano" })).getByRole("listitem", { name: "Lazer" })
    await userEvent.click(within(lazer).getByRole("button", { name: "R$" }))
    await userEvent.type(screen.getByLabelText("Valor de Lazer"), "200")
    await userEvent.click(screen.getByRole("button", { name: "Salvar plano" }))

    await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1))
    const partes = partesEnviadas()
    expect(partes.map((p) => p.name)).toEqual(["Essenciais", "Dispensáveis", "Guardar", "Lazer"])
    expect(partes.slice(0, 3).map((p) => p.id)).toEqual(["p-ess", "p-dis", "p-gua"])
    expect(partes[3]).not.toHaveProperty("id")
  })
})
