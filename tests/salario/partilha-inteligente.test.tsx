import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { WizardDePrimeiroUso } from "@/components/salario/WizardDePrimeiroUso"
import { PlanoSobMedida } from "@/components/salario/PlanoSobMedida"
import { PoteDoMes } from "@/components/salario/PoteDoMes"
import { ResumoDoPlano } from "@/components/salario/ResumoDoPlano"
import { SobreAParte } from "@/components/salario/SobreOModelo"
import { SugestaoDoZimi } from "@/components/salario/SugestaoDoZimi"
import { api } from "@/services/apiClient"
import type { Account } from "@/types/accounts"
import type { Goal } from "@/types/goals"
import type {
  InsightDaPartilha,
  ParteDoPlano,
  ParteDoPlanoDoMes,
  PreviaSobMedida,
} from "@/types/salario"

import { CONTAS, METAS, MODELOS, PLANO_SALVO, categoriaDoMes, referencias, resposta } from "./dados"

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }))
vi.mock("@/services/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/apiClient")>()),
  api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}
Element.prototype.scrollIntoView ??= () => {}

const post = vi.mocked(api.post)

function previaHistorico(trocas: Partial<PreviaSobMedida> = {}): PreviaSobMedida {
  return {
    eligible: true,
    min_months_required: 2,
    months_remaining: 0,
    source: "history",
    confidence: "high",
    needs_cold_start: false,
    pace: "equilibrado",
    pace_warning: null,
    profile_label: "Construindo reserva com metas ativas",
    diagnosis: {
      months_analyzed: 3,
      monthly_income: "5000.00",
      voucher_monthly: "800.00",
      income_stability: "stable",
      income_volatility_pct: 4.1,
      essential_pct: 62,
      discretionary_pct: 24,
      savings_rate_pct: 14,
      emergency_reserve_amount: "4500.00",
      emergency_reserve_months: 1.2,
      emergency_reserve_target_months: 3,
      active_goals_count: 2,
      active_goals_monthly_needed: "450.00",
      outliers: {
        excluded_expenses_count: 0,
        excluded_expenses_total: "0.00",
        excluded_expenses_sample: [],
        excluded_incomes_count: 0,
        excluded_incomes_total: "0.00",
        excluded_incomes_sample: [],
        expense_cutoff: null,
        income_cutoff: null,
      },
      bullets: [
        "Nos últimos 3 meses, 62% da renda foi para Essenciais (R$ 3.100/mês).",
        "Sua reserva cobre 1,2 mês. Meta recomendada: 3 meses.",
        "Você tem 2 destinos ativos que pedem R$ 450/mês.",
      ],
    },
    parts: [
      {
        role: "essential",
        name: "Contas fixas",
        rule_type: "PERCENT",
        value: "58.00",
        estimated_amount: "2900.00",
        baseline_pct: 62,
        delta_pct: -4,
        destination_type: "SALARY_ACCOUNT",
        destination_name: "Fica na conta onde a entrada caiu",
        account: null,
        goal: null,
        extra_accounts: [],
        reference: "ESSENCIAL",
        reason: "Baseado na sua média de 62% em fixas, ajustado no ritmo Equilibrado.",
        categories: [
          { id: "c1", name: "Casa" },
          { id: "c2", name: "Mercado" },
          { id: "c3", name: "Transporte" },
          { id: "c4", name: "Saúde" },
        ],
      },
      {
        role: "emergency_reserve",
        name: "Reserva de emergência",
        rule_type: "PERCENT",
        value: "20.00",
        estimated_amount: "1000.00",
        baseline_pct: 14,
        delta_pct: 6,
        destination_type: "ACCOUNT",
        destination_name: "Reserva",
        account: "conta-reserva",
        goal: null,
        extra_accounts: [],
        reference: "",
        reason: "Acelera sua reserva até 3 meses de custo de vida.",
        categories: [],
      },
      {
        role: "lifestyle",
        name: "Dia a dia",
        rule_type: "PERCENT",
        value: "22.00",
        estimated_amount: "1100.00",
        baseline_pct: 24,
        delta_pct: -2,
        destination_type: "SALARY_ACCOUNT",
        destination_name: "Fica na conta onde a entrada caiu",
        account: null,
        goal: null,
        extra_accounts: [],
        reference: "DISPENSAVEL",
        reason: "Mantém folga confortável para lazer sem sufoco.",
        categories: [{ id: "c5", name: "Lazer" }],
      },
    ],
    paces_summary: {
      confortavel: { savings_pct: 15, lifestyle_pct: 25 },
      equilibrado: { savings_pct: 20, lifestyle_pct: 22 },
      acelerado: { savings_pct: 26, lifestyle_pct: 16 },
    },
    ...trocas,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("PlanoSobMedida", () => {
  it("com histórico, exibe os 3 bullets reais, troca de ritmo ao vivo e aplica em 1 clique", async () => {
    const onAplicado = vi.fn()
    const onAjustar = vi.fn()

    post.mockImplementation(((url: string, body?: Record<string, unknown>) => {
      if (url === "/salary/smart-plan/preview/") {
        if (body?.pace === "acelerado") {
          return resposta(
            previaHistorico({
              pace: "acelerado",
              pace_warning: "Este ritmo exige reduzir mais de 30% do seu gasto atual com lazer.",
              parts: previaHistorico().parts.map((p) =>
                p.role === "emergency_reserve"
                  ? { ...p, value: "26.00", estimated_amount: "1300.00" }
                  : p.role === "lifestyle"
                    ? { ...p, value: "16.00", estimated_amount: "800.00" }
                    : p,
              ),
            }),
          )
        }
        return resposta(previaHistorico())
      }
      if (url === "/salary/smart-plan/apply/") {
        return resposta({
          plan: { ...PLANO_SALVO, plan_origin: "SMART", pace: "acelerado" },
          categories_mapped: 5,
        })
      }
      return resposta({})
    }) as typeof api.post)

    render(
      <PlanoSobMedida
        contas={CONTAS as Account[]}
        onAplicado={onAplicado}
        onAjustarNoEditor={onAjustar}
      />,
    )

    const diagnostico = await screen.findByRole("list", { name: "Diagnóstico do seu histórico" })
    expect(screen.getByText("Boa precisão · 3 meses analisados")).toBeInTheDocument()
    expect(diagnostico).toHaveTextContent("Nos últimos 3 meses, 62% da renda foi para Essenciais")
    expect(diagnostico).toHaveTextContent("Sua reserva cobre 1,2 mês. Meta recomendada: 3 meses.")
    expect(diagnostico).toHaveTextContent("Você tem 2 destinos ativos")

    // Expande categorias mapeadas inline
    await userEvent.click(screen.getByRole("button", { name: /4 categorias: Casa, Mercado, Transporte \+1/ }))
    expect(screen.getByRole("list", { name: "Categorias sugeridas em Contas fixas" })).toHaveTextContent("Saúde")

    // Troca o ritmo para Acelerado
    await userEvent.click(screen.getByRole("radio", { name: /Acelerado/ }))
    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        "/salary/smart-plan/preview/",
        expect.objectContaining({ pace: "acelerado" }),
      ),
    )
    const aviso = await screen.findByRole("note")
    expect(aviso).toHaveTextContent("reduzir mais de 30%")
    expect(aviso.className).not.toMatch(/border-l-/)

    // Aplica em 1 clique
    await userEvent.click(screen.getByRole("button", { name: "Usar este plano sob medida" }))
    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        "/salary/smart-plan/apply/",
        expect.objectContaining({ pace: "acelerado" }),
      ),
    )
    expect(onAplicado).toHaveBeenCalledTimes(1)
  })

  it("com menos de 2 meses de histórico, mostra apenas progresso sem inventar potes nem questionário", async () => {
    const onEstadoChange = vi.fn()
    post.mockImplementation(((url: string) => {
      if (url === "/salary/smart-plan/preview/") {
        return resposta(
          previaHistorico({
            eligible: false,
            min_months_required: 2,
            months_remaining: 1,
            source: "insufficient_history",
            confidence: "insufficient",
            profile_label: "Aprendendo seus padrões",
            parts: [],
            paces_summary: {},
            diagnosis: {
              ...previaHistorico().diagnosis,
              months_analyzed: 1,
              essential_pct: null,
              discretionary_pct: null,
              savings_rate_pct: null,
              bullets: [
                "Você já tem 1 mês completo registrado. Falta apenas mais 1 mês para liberar o plano sob medida.",
              ],
            },
          }),
        )
      }
      return resposta({})
    }) as typeof api.post)

    render(
      <PlanoSobMedida
        contas={CONTAS as Account[]}
        onAplicado={vi.fn()}
        onAjustarNoEditor={vi.fn()}
        onEstadoChange={onEstadoChange}
      />,
    )

    expect(await screen.findByText("Plano sob medida · Aprendendo sua rotina")).toBeInTheDocument()
    expect(screen.getByText("1 de 2 meses")).toBeInTheDocument()
    expect(
      screen.getByRole("progressbar", { name: "Progresso de histórico para liberar o plano sob medida" }),
    ).toHaveAttribute("aria-valuenow", "1")
    expect(screen.queryByRole("button", { name: "Usar este plano sob medida" })).not.toBeInTheDocument()
    expect(screen.queryByRole("radio")).not.toBeInTheDocument()
    expect(onEstadoChange).toHaveBeenCalledWith("aguardando_historico")
  })

  it("exibe alta precisão com 5-6 meses e detalha gastos fora da curva e ganhos extras", async () => {
    post.mockImplementation((() =>
      resposta(
        previaHistorico({
          confidence: "very_high",
          diagnosis: {
            ...previaHistorico().diagnosis,
            months_analyzed: 6,
            outliers: {
              excluded_expenses_count: 1,
              excluded_expenses_total: "25000.00",
              excluded_expenses_sample: [
                {
                  description: "Compra veículo à vista",
                  amount: "25000.00",
                  date: "2026-10-25",
                  category: "Veículos",
                },
              ],
              excluded_incomes_count: 1,
              excluded_incomes_total: "15000.00",
              excluded_incomes_sample: [
                {
                  description: "Bônus anual",
                  amount: "15000.00",
                  date: "2026-09-20",
                  category: "Salário",
                },
              ],
              expense_cutoff: "4000.00",
              income_cutoff: "7500.00",
            },
          },
        }),
      )) as typeof api.post)

    render(
      <PlanoSobMedida
        contas={CONTAS as Account[]}
        onAplicado={vi.fn()}
        onAjustarNoEditor={vi.fn()}
      />,
    )

    expect(await screen.findByText("Alta precisão · 6 meses analisados")).toBeInTheDocument()
    const botaoDetalhes = screen.getByRole("button", {
      name: /Desconsideramos 1 gasto fora da curva \(R\$\s25\.000,00\) e 1 ganho extra \(R\$\s15\.000,00\)/,
    })
    await userEvent.click(botaoDetalhes)

    const listaDesp = await screen.findByRole("list", { name: "Gastos fora da curva desconsiderados" })
    expect(listaDesp).toHaveTextContent("Compra veículo à vista")
    expect(listaDesp).toHaveTextContent("Veículos · 25/10/2026")
    expect(listaDesp).toHaveTextContent("R$ 25.000,00")
    expect(screen.getByText(/compras isoladas a partir de R\$\s4\.000,00/)).toBeInTheDocument()

    const listaRec = screen.getByRole("list", { name: "Ganhos extras separados" })
    expect(listaRec).toHaveTextContent("Bônus anual")
    expect(listaRec).toHaveTextContent("+R$ 15.000,00")
    expect(screen.getByText(/entradas pontuais acima de R\$\s7\.500,00\/mês/)).toBeInTheDocument()
  })

  it("no primeiro uso com histórico insuficiente, mantém modelos clássicos abertos sem colapsar", async () => {
    post.mockImplementation((() =>
      resposta(
        previaHistorico({
          eligible: false,
          months_remaining: 2,
          source: "insufficient_history",
          confidence: "insufficient",
          parts: [],
          paces_summary: {},
          diagnosis: {
            ...previaHistorico().diagnosis,
            months_analyzed: 0,
            bullets: ["Ainda não há 2 meses completos de entradas e despesas para analisar seus padrões reais."],
          },
        }),
      )) as typeof api.post)

    render(
      <WizardDePrimeiroUso
        modelos={MODELOS}
        referencias={referencias({ months_used: 0 })}
        contas={CONTAS as Account[]}
        metas={METAS as Goal[]}
        dividirDepois={null}
        onSalvo={vi.fn()}
        onContaCriada={vi.fn()}
      />,
    )

    expect(await screen.findByRole("list", { name: "Modelos" })).toBeInTheDocument()
    expect(screen.getByText("Plano sob medida · Aprendendo sua rotina")).toBeInTheDocument()
    expect(screen.getByText("0 de 2 meses")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Prefere um modelo clássico/ })).not.toBeInTheDocument()
  })

  it("com divisões ativas, pede confirmação antes de substituir o plano", async () => {
    const onAplicado = vi.fn()
    post.mockImplementation(((url: string) => {
      if (url === "/salary/smart-plan/preview/") return resposta(previaHistorico())
      if (url === "/salary/smart-plan/apply/") {
        return resposta({ plan: PLANO_SALVO, categories_mapped: 3 })
      }
      return resposta({})
    }) as typeof api.post)

    render(
      <PlanoSobMedida
        contas={CONTAS as Account[]}
        temPlanoSalvo
        temDivisoesAtivas
        onAplicado={onAplicado}
        onAjustarNoEditor={vi.fn()}
      />,
    )

    await userEvent.click(await screen.findByRole("button", { name: "Usar este plano sob medida" }))
    const dialogo = await screen.findByRole("alertdialog")
    expect(dialogo).toHaveTextContent("Substituir o plano atual?")
    await userEvent.click(within(dialogo).getByRole("button", { name: "Aplicar plano sob medida" }))

    await vi.waitFor(() => expect(onAplicado).toHaveBeenCalledTimes(1))
  })
})

describe("SugestaoDoZimi", () => {
  const INSIGHT: InsightDaPartilha = {
    id: "rebalance_pair:p1:p2",
    type: "rebalance_pair",
    priority: 2,
    title: "Seus potes estão fora da sua rotina",
    description: "Nos últimos 2 meses, Contas fixas passou R$ 180 e Dia a dia sobrou R$ 210.",
    cta_label: "Recalibrar potes",
    supports_scope: true,
    preview: [
      {
        part_id: "p1",
        name: "Contas fixas",
        before_pct: "55.00",
        after_pct: "59.00",
        before_amount: "2750.00",
        after_amount: "2950.00",
      },
      {
        part_id: "p2",
        name: "Dia a dia",
        before_pct: "25.00",
        after_pct: "21.00",
        before_amount: "1250.00",
        after_amount: "1050.00",
      },
    ],
  }

  it("mostra preview antes e depois, permite trocar escopo e aplica em 1 clique", async () => {
    const onAplicado = vi.fn()
    post.mockImplementation((() =>
      resposta({ applied: true, plan: PLANO_SALVO })) as typeof api.post)

    const { container } = render(
      <SugestaoDoZimi
        insight={INSIGHT}
        mes={{ year: 2026, month: 11 }}
        editavel
        onAplicado={onAplicado}
        onDispensado={vi.fn()}
      />,
    )

    const secao = container.querySelector("section")!
    expect(secao.className).not.toMatch(/border-l-/)

    await userEvent.click(screen.getByRole("button", { name: "Recalibrar potes" }))
    const lista = screen.getByRole("list", { name: "Prévia do ajuste nos potes" })
    expect(lista).toHaveTextContent("Contas fixas")
    expect(lista).toHaveTextContent("55%")
    expect(lista).toHaveTextContent("59%")

    await userEvent.click(screen.getByRole("radio", { name: "Só a partir do próximo mês" }))
    await userEvent.click(screen.getByRole("button", { name: "Aplicar ajuste em 1 clique" }))

    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith("/salary/insights/apply/", {
        insight_id: "rebalance_pair:p1:p2",
        scope: "plan_only",
        year: 2026,
        month: 11,
      }),
    )
    expect(onAplicado).toHaveBeenCalledTimes(1)
  })

  it("dispensa a sugestão ao clicar em Agora não", async () => {
    const onDispensado = vi.fn()
    post.mockImplementation((() =>
      resposta({ dismissed: true, cooldown_days: 60 })) as typeof api.post)

    render(
      <SugestaoDoZimi
        insight={INSIGHT}
        mes={{ year: 2026, month: 11 }}
        editavel
        onAplicado={vi.fn()}
        onDispensado={onDispensado}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Agora não" }))
    await vi.waitFor(() =>
      expect(post).toHaveBeenCalledWith("/salary/insights/dismiss/", {
        insight_id: "rebalance_pair:p1:p2",
      }),
    )
    expect(onDispensado).toHaveBeenCalledTimes(1)
  })

  it("suporta preview de novo pote e troca de destino em marcos de meta", async () => {
    const marco: InsightDaPartilha = {
      id: "goal_milestone:meta-viagem",
      type: "goal_milestone",
      priority: 4,
      title: "Você criou o destino Viagem",
      description: "Quer criar um pote de 8% vinculado ao cofrinho da viagem?",
      cta_label: "Ver sugestão",
      supports_scope: false,
      preview: [
        {
          part_id: null,
          name: "Viagem",
          before_pct: "0.00",
          after_pct: "8.00",
          before_destination: null,
          after_destination: "Meta Viagem",
        },
      ],
    }

    render(
      <SugestaoDoZimi
        insight={marco}
        mes={{ year: 2026, month: 11 }}
        editavel
        onAplicado={vi.fn()}
        onDispensado={vi.fn()}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Ver sugestão" }))
    const lista = screen.getByRole("list", { name: "Prévia do ajuste nos potes" })
    expect(lista).toHaveTextContent("Novo pote")
    expect(lista).toHaveTextContent("Meta Viagem")
    expect(screen.queryByRole("radiogroup", { name: "Onde aplicar este ajuste" })).not.toBeInTheDocument()
    expect(
      screen.getByText(
        "Atualiza o seu plano de divisão a partir de agora, sem mexer em divisões já feitas nem em meses passados.",
      ),
    ).toBeInTheDocument()
  })

  it("não repete a chamada de prévia após preencher o salário retornado na carga inicial", async () => {
    post.mockImplementation((() => resposta(previaHistorico())) as typeof api.post)

    render(
      <PlanoSobMedida
        contas={CONTAS as Account[]}
        onAplicado={vi.fn()}
        onAjustarNoEditor={vi.fn()}
      />,
    )

    await screen.findByRole("list", { name: "Diagnóstico do seu histórico" })
    await new Promise((resolve) => setTimeout(resolve, 450))
    const chamadasPrevia = post.mock.calls.filter(([url]) => url === "/salary/smart-plan/preview/")
    expect(chamadasPrevia).toHaveLength(1)
  })
})

describe("Aderência em PoteDoMes e ResumoDoPlano sob medida", () => {
  const basePote = (trocas: Partial<ParteDoPlanoDoMes>): ParteDoPlanoDoMes => ({
    id: "p-1",
    name: "Contas fixas",
    amount: "2500.00",
    forecast_total: "2400.00",
    free: "100.00",
    excess: "0.00",
    spent: null,
    deviation: null,
    categories: [categoriaDoMes({ part: "p-1", forecast: "2400.00" })],
    ...trocas,
  })

  it("mostra indicador discreto apenas para tight no cabeçalho, e média de 3 meses nos detalhes ao abrir", async () => {
    const { rerender } = render(
      <PoteDoMes
        parte={basePote({
          historical_average: "2450.00",
          adherence_status: "aligned",
          adherence_delta: "50.00",
        })}
        indice={0}
        regra="50%"
        codigoDoModelo="sob_medida"
        potes={[{ id: "p-1", name: "Contas fixas" }]}
        categorias={[]}
        mes={{ year: 2026, month: 11 }}
        editavel
        onPlano={vi.fn()}
        onMovida={vi.fn()}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: /^Contas fixas:/ }))
    expect(screen.queryByText("Média acima do pote")).not.toBeInTheDocument()
    expect(screen.queryByText("Costuma sobrar")).not.toBeInTheDocument()
    expect(screen.getByText(/Média de 3 meses:/)).toHaveTextContent("(dentro do pote)")

    rerender(
      <PoteDoMes
        parte={basePote({
          historical_average: "2980.00",
          adherence_status: "tight",
          adherence_delta: "-480.00",
        })}
        indice={0}
        regra="50%"
        codigoDoModelo="sob_medida"
        potes={[{ id: "p-1", name: "Contas fixas" }]}
        categorias={[]}
        mes={{ year: 2026, month: 11 }}
        editavel
        onPlano={vi.fn()}
        onMovida={vi.fn()}
      />,
    )

    expect(screen.getByText("Média acima do pote")).toBeInTheDocument()
    expect(screen.getByText(/acima deste pote/)).toBeInTheDocument()

    rerender(
      <PoteDoMes
        parte={basePote({
          historical_average: "1800.00",
          adherence_status: "slack",
          adherence_delta: "700.00",
        })}
        indice={0}
        regra="50%"
        codigoDoModelo="sob_medida"
        potes={[{ id: "p-1", name: "Contas fixas" }]}
        categorias={[]}
        mes={{ year: 2026, month: 11 }}
        editavel
        onPlano={vi.fn()}
        onMovida={vi.fn()}
      />,
    )

    expect(screen.queryByText("Costuma sobrar")).not.toBeInTheDocument()
    expect(screen.getByText(/costuma sobrar/)).toBeInTheDocument()
  })

  it("ResumoDoPlano exibe Sob medida com o ritmo e explicação dos potes dinâmicos", () => {
    const partes: ParteDoPlano[] = [
      {
        id: "p1",
        name: "Contas fixas",
        rule_type: "PERCENT",
        value: "60.00",
        destination_type: "SALARY_ACCOUNT",
        destination_name: null,
        account: null,
        goal: null,
        reference: "ESSENCIAL",
        goal_monthly_needed: null,
        goal_target_date: null,
      },
    ]

    render(
      <ResumoDoPlano
        partes={partes}
        origemDoPlano="SMART"
        ritmoDoPlano="equilibrado"
        onEscolherDestino={vi.fn()}
      />,
    )

    expect(screen.getByText("Sob medida · Ritmo Equilibrado")).toBeInTheDocument()
    expect(screen.getByText(/Despesas recorrentes e obrigatórias do mês/)).toBeInTheDocument()
  })

  it("SobreAParte não exibe percentual vazio para potes do modelo Sob medida", async () => {
    render(<SobreAParte nome="Contas fixas" codigoDoModelo="sob_medida" />)

    await userEvent.click(screen.getByRole("button", { name: "O que é Contas fixas" }))
    const popover = await screen.findByText("Pote do modelo Sob medida.")
    expect(popover).toBeInTheDocument()
    expect(popover.textContent).not.toContain("com %")
  })
})
