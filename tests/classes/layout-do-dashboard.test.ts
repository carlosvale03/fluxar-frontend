import { afterEach, describe, expect, it } from "vitest"

import { DEFAULT_CONFIG, STORAGE_KEY_LAYOUT, getInitialConfig } from "@/components/dashboard/dashboard-customizer"

// CLASSE-28: o layout salvo antes da feature não tem CLASS_DISTRIBUTION. A
// mescla precisa manter a ordem e a visibilidade salvas, não perder nem
// repetir módulo e pôr o módulo novo logo depois do anterior do padrão.

const salvar = (layout: { id: string; visible: boolean }[]) =>
  localStorage.setItem(STORAGE_KEY_LAYOUT, JSON.stringify(layout))

const ids = () => getInitialConfig().map(m => m.id)

describe("arrumação salva do dashboard", () => {
  afterEach(() => localStorage.clear())

  it("encaixa o módulo de classes num layout antigo sem perder a ordem nem a visibilidade", () => {
    salvar([
      { id: "GOALS_JOURNEY", visible: true },
      { id: "EXPENSE_DISTRIBUTION", visible: true },
      { id: "MONTHLY_BALANCE", visible: true },
      { id: "BUDGET_SUMMARY", visible: false },
      { id: "INCOME_SOURCE", visible: true },
      { id: "TAG_EXPENSE_DISTRIBUTION", visible: true },
      { id: "TAG_INCOME_SOURCE", visible: false },
      { id: "CREDIT_MANAGEMENT", visible: true },
    ])

    const config = getInitialConfig()
    const ordem = config.map(m => m.id)

    expect(ordem).toHaveLength(DEFAULT_CONFIG.length)
    expect(new Set(ordem).size).toBe(DEFAULT_CONFIG.length)
    expect([...ordem].sort()).toEqual(DEFAULT_CONFIG.map(m => m.id).sort())
    expect(ordem).toEqual([
      "GOALS_JOURNEY",
      "EXPENSE_DISTRIBUTION",
      "MONTHLY_BALANCE",
      "BUDGET_SUMMARY",
      "INCOME_SOURCE",
      "TAG_EXPENSE_DISTRIBUTION",
      "TAG_INCOME_SOURCE",
      "CREDIT_MANAGEMENT",
      "CLASS_DISTRIBUTION",
    ])

    const visivel = (id: string) => config.find(m => m.id === id)?.visible
    expect(visivel("BUDGET_SUMMARY")).toBe(false)
    expect(visivel("TAG_INCOME_SOURCE")).toBe(false)
    expect(visivel("TAG_EXPENSE_DISTRIBUTION")).toBe(true)
    expect(visivel("CLASS_DISTRIBUTION")).toBe(false)
  })

  it("põe no começo o módulo que falta quando ele é o primeiro do padrão", () => {
    const primeiroDoPadrao = DEFAULT_CONFIG[0].id
    salvar(
      DEFAULT_CONFIG.filter(m => m.id !== primeiroDoPadrao)
        .reverse()
        .map(m => ({ id: m.id, visible: true })),
    )

    const ordem = ids()

    expect(ordem[0]).toBe(primeiroDoPadrao)
    expect(ordem).toHaveLength(DEFAULT_CONFIG.length)
    expect(new Set(ordem).size).toBe(DEFAULT_CONFIG.length)
  })

  it("sem layout salvo usa o padrão", () => {
    expect(ids()).toEqual(DEFAULT_CONFIG.map(m => m.id))
  })
})
