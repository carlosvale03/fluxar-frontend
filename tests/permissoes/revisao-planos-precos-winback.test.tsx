import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import PlanosPage from "@/app/(app)/planos/page"
import EstenderTrialPage from "@/app/planos/estender-trial/page"
import { EditorPrecosPlanos } from "@/app/(admin)/admin/_componentes/editor-precos-planos"
import { EscolhaDoModelo } from "@/components/salario/EscolhaDoModelo"
import type { User } from "@/contexts/auth-context"
import { api } from "@/services/apiClient"
import type { PrecosDosPlanos } from "@/types/planos"
import { MODELOS } from "../salario/dados"

import { usuario } from "./acesso"

const { auth, tokenRef } = vi.hoisted(() => ({
  auth: { user: null as User | null, refreshUser: vi.fn() },
  tokenRef: { value: "11111111-1111-1111-1111-111111111111" as string | null },
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/planos",
  useSearchParams: () => new URLSearchParams(tokenRef.value ? `token=${tokenRef.value}` : ""),
}))
vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({ user: auth.user, isLoading: false, refreshUser: auth.refreshUser }),
}))
vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: auth.user, isLoading: false, refreshUser: auth.refreshUser }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const get = vi.mocked(api.get)
const post = vi.mocked(api.post)

const PRECOS: PrecosDosPlanos = {
  COMMON: { monthly_price: "0.00", annual_monthly_price: "0.00", annual_total: "0.00" },
  ESSENTIAL: { monthly_price: "10.90", annual_monthly_price: "8.90", annual_total: "106.80" },
  PREMIUM: { monthly_price: "14.90", annual_monthly_price: "11.90", annual_total: "142.80" },
  PREMIUM_PLUS: { monthly_price: "24.90", annual_monthly_price: "19.90", annual_total: "238.80" },
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = usuario({ plan: "COMMON" })
  auth.refreshUser.mockResolvedValue(undefined)
  tokenRef.value = "11111111-1111-1111-1111-111111111111"
})

describe("Página /planos com preços dinâmicos", () => {
  it("exibe os valores vindos de /plans/ e o novo texto de exportação", async () => {
    get.mockResolvedValue({ data: { plan: "COMMON", catalog: [], prices: PRECOS } })
    render(<PlanosPage />)

    expect(await screen.findByText(/R\$\s*106,80\/ano/)).toBeInTheDocument()
    expect(screen.getByText(/R\$\s*8,90/)).toBeInTheDocument()
    expect(screen.getByText(/exportação em planilha \(XLSX\) em todos os planos pagos e PDF a partir do Premium/i)).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Mensal" }))
    expect(screen.getByText(/R\$\s*10,90/)).toBeInTheDocument()
  })
})

describe("EditorPrecosPlanos (restrito a ADMIN)", () => {
  it("não renderiza nada para usuário comum", () => {
    auth.user = usuario({ role: "USER" })
    const { container } = render(<EditorPrecosPlanos precos={PRECOS} aoMudar={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("permite ao admin editar e salvar os preços de um plano", async () => {
    auth.user = usuario({ role: "ADMIN" })
    const aoMudar = vi.fn().mockResolvedValue(undefined)
    render(<EditorPrecosPlanos precos={PRECOS} aoMudar={aoMudar} />)

    const campoMensal = screen.getByLabelText("Valor mensal do plano Essencial")
    fireEvent.change(campoMensal, { target: { value: "1290" } })

    const botoesSalvar = screen.getAllByRole("button", { name: "Salvar valores" })
    await userEvent.click(botoesSalvar[0])

    expect(aoMudar).toHaveBeenCalledWith({
      plan: "ESSENTIAL",
      monthly_price: "12.90",
      annual_monthly_price: "8.90",
    })
  })

  it("recusa anual maior que mensal antes de enviar", async () => {
    auth.user = usuario({ role: "ADMIN" })
    const aoMudar = vi.fn()
    render(<EditorPrecosPlanos precos={PRECOS} aoMudar={aoMudar} />)

    const campoAnual = screen.getByLabelText("Valor anual mensal do plano Essencial")
    fireEvent.change(campoAnual, { target: { value: "1500" } })

    const botoesSalvar = screen.getAllByRole("button", { name: "Salvar valores" })
    await userEvent.click(botoesSalvar[0])

    expect(aoMudar).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith(
      "O valor mensal no plano anual não pode ser maior que o valor mensal.",
    )
  })
})

describe("Página /planos/estender-trial (win-back por e-mail)", () => {
  it("valida via GET sem ativar e ativa +16 dias no clique do botão", async () => {
    get.mockResolvedValue({ data: { valid: true, days: 16 } })
    post.mockResolvedValue({
      data: { activated: true, days: 16, trial_ends_at: "2027-01-10T12:00:00Z" },
    })

    render(<EstenderTrialPage />)

    const botao = await screen.findByRole("button", { name: /Ativar \+16 dias grátis/i })
    expect(get).toHaveBeenCalledWith("/plans/estender-trial/", {
      params: { token: "11111111-1111-1111-1111-111111111111" },
    })
    expect(post).not.toHaveBeenCalled()

    await userEvent.click(botao)

    await waitFor(() => {
      expect(post).toHaveBeenCalledWith("/plans/estender-trial/", {
        token: "11111111-1111-1111-1111-111111111111",
      })
    })
    expect(await screen.findByText("Teste estendido")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Ir para o Azimute/i })).toHaveAttribute("href", "/dashboard")
  })

  it("exibe aviso de convite indisponível quando o token é inválido", async () => {
    get.mockRejectedValue(new Error("400"))
    render(<EstenderTrialPage />)

    expect(await screen.findByText("Convite indisponível")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Entrar no Azimute" })).toHaveAttribute("href", "/auth/login")
  })
})

describe("Partilha com partilha_completa desabilitada", () => {
  it("libera apenas o modelo 50/30/20 e bloqueia os demais", () => {
    const onEscolher = vi.fn()
    render(
      <EscolhaDoModelo
        modelos={MODELOS}
        referencias={null}
        onEscolher={onEscolher}
        partilhaCompleta={false}
      />,
    )

    expect(screen.getByRole("button", { name: "Usar o modelo 50/30/20" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Usar o modelo Seis potes" })).not.toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: "Ver planos" })).toHaveLength(3)
  })
})
