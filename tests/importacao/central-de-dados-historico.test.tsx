import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import ImportExportPage from "@/app/(app)/importar/page"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"

import { usuario as usuarioDoPlano } from "../permissoes/acesso"

const auth = vi.hoisted(() => ({ user: null as User | null, refreshUser: vi.fn() }))

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({ user: auth.user, isLoading: false, refreshUser: auth.refreshUser }),
}))
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: auth.user, isLoading: false, refreshUser: auth.refreshUser }),
}))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn() },
}))
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/importar",
  useSearchParams: () => new URLSearchParams(),
}))

const mockGet = vi.mocked(api.get)
const mockPost = vi.mocked(api.post)

const LOTE_ATIVO = {
  batch_id: "11111111-1111-1111-1111-111111111111",
  tipo: "COMPLETA",
  nome_arquivo: "mobills_2026.xlsx",
  total_importado: 15,
  transacoes_atuais: 15,
  contas_criadas_count: 1,
  criado_em: "2026-12-16T15:00:00Z",
  desfeita_em: null,
  pode_desfazer: true,
}

const LOTE_DESFEITO = {
  batch_id: "22222222-2222-2222-2222-222222222222",
  tipo: "OFX",
  nome_arquivo: "nubank_nov.ofx",
  total_importado: 8,
  transacoes_atuais: 0,
  contas_criadas_count: 0,
  criado_em: "2026-12-10T10:00:00Z",
  desfeita_em: "2026-12-11T11:00:00Z",
  pode_desfazer: false,
}

describe("Central de dados: histórico paginado, desfazer e exportação", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.user = usuarioDoPlano()
    auth.refreshUser.mockResolvedValue(undefined)
    URL.createObjectURL = vi.fn(() => "blob:url-teste")
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})

    mockGet.mockImplementation(((url: string) => {
      if (url === "/import/batches/") {
        return Promise.resolve({
          data: {
            count: 2,
            total_pages: 1,
            current_page: 1,
            next: null,
            previous: null,
            results: [LOTE_ATIVO, LOTE_DESFEITO],
          },
        })
      }
      if (url.startsWith("/export/transactions/")) {
        return Promise.resolve({ data: new Blob(["conteudo"]) })
      }
      return Promise.resolve({ data: [] })
    }) as typeof api.get)

    mockPost.mockResolvedValue({
      data: {
        batch_id: LOTE_ATIVO.batch_id,
        deleted_transactions: 15,
        deleted_accounts: [{ id: "acc-nova", name: "Banco Novo" }],
        kept_accounts: [],
        desfeita_em: "2026-12-16T18:00:00Z",
      },
    } as never)
  })

  it("exibe título Central de dados e carrega /import/batches/ apenas ao abrir Histórico", async () => {
    render(<ImportExportPage />)

    expect(screen.getByRole("heading", { name: "Central de dados" })).toBeInTheDocument()
    expect(mockGet).not.toHaveBeenCalledWith("/import/batches/", expect.anything())

    await userEvent.click(screen.getByRole("button", { name: /Histórico/i }))

    await waitFor(() =>
      expect(mockGet).toHaveBeenCalledWith("/import/batches/", { params: { page: 1 } })
    )
    expect(await screen.findByText("mobills_2026.xlsx")).toBeInTheDocument()
    expect(screen.getByText("nubank_nov.ofx")).toBeInTheDocument()
    expect(screen.getByText("1 conta(s) criada(s)")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Ver lançamentos/i })).toHaveAttribute(
      "href",
      `/transacoes?import_batch=${LOTE_ATIVO.batch_id}`
    )
  })

  it("exige digitar DESFAZER, avisa que cota não é devolvida e chama endpoint de undo", async () => {
    render(<ImportExportPage />)

    await userEvent.click(screen.getByRole("button", { name: /Histórico/i }))
    await screen.findByText("mobills_2026.xlsx")

    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }))

    expect(
      await screen.findByText(/A cota mensal utilizada nesta importação não é devolvida/i)
    ).toBeInTheDocument()

    const confirmarBtn = screen.getByRole("button", { name: "Desfazer importação" })
    expect(confirmarBtn).toBeDisabled()

    await userEvent.type(screen.getByPlaceholderText("Digite DESFAZER"), "DESFAZER")
    expect(confirmarBtn).toBeEnabled()
    await userEvent.click(confirmarBtn)

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith(`/import/batches/${LOTE_ATIVO.batch_id}/undo/`)
    )
    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalled())
  })

  it("revoga o ObjectURL após iniciar download na exportação", async () => {
    render(<ImportExportPage />)

    await userEvent.click(screen.getByRole("button", { name: /Exportar/i }))
    await userEvent.click(screen.getByRole("button", { name: "Gerar PDF" }))

    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled())
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:url-teste")
  })
})
