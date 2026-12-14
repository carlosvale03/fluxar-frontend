import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import { MoneyInput } from "@/components/ui/money-input"

// CONTRATO-19 a CONTRATO-21: máscara monetária reversa por centavos ao digitar,
// Backspace limpa ao zerar, colar segue AD-009 e entrega o texto decimal da API.

function Campo({ inicial = "", permitirNegativo = false, aoMudar = vi.fn() }) {
  const [valor, setValor] = useState(inicial)
  return (
    <MoneyInput
      value={valor}
      permitirNegativo={permitirNegativo}
      onValueChange={(novo) => {
        aoMudar(novo)
        setValor(novo ?? "")
      }}
    />
  )
}

const campo = () => screen.getByRole("textbox") as HTMLInputElement
const ultimo = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)?.[0]

describe("Campo de dinheiro em texto", () => {
  it("digitação reversa por centavos formata em tempo real (1 -> 0,01; 12 -> 0,12; 125 -> 1,25; 12500 -> 125,00)", async () => {
    const aoMudar = vi.fn()
    render(<Campo aoMudar={aoMudar} />)

    await userEvent.type(campo(), "1")
    expect(ultimo(aoMudar)).toBe("0.01")
    expect(campo().value).toBe("R$\u00a00,01")

    await userEvent.type(campo(), "2")
    expect(ultimo(aoMudar)).toBe("0.12")
    expect(campo().value).toBe("R$\u00a00,12")

    await userEvent.type(campo(), "5")
    expect(ultimo(aoMudar)).toBe("1.25")
    expect(campo().value).toBe("R$\u00a01,25")

    await userEvent.type(campo(), "00")
    expect(ultimo(aoMudar)).toBe("125.00")
    expect(campo().value).toBe("R$\u00a0125,00")
  })

  it("Backspace remove o último dígito e limpa para null ao zerar", async () => {
    const aoMudar = vi.fn()
    render(<Campo aoMudar={aoMudar} />)

    await userEvent.type(campo(), "125")
    expect(ultimo(aoMudar)).toBe("1.25")

    await userEvent.type(campo(), "{backspace}")
    expect(ultimo(aoMudar)).toBe("0.12")
    expect(campo().value).toBe("R$\u00a00,12")

    await userEvent.type(campo(), "{backspace}{backspace}")
    expect(ultimo(aoMudar)).toBeNull()
    expect(campo().value).toBe("")
  })

  it('colar "100" e "1.234,56" seguem lerValorDigitado (CONTRATO-21)', async () => {
    const aoMudar = vi.fn()
    render(<Campo aoMudar={aoMudar} />)

    await userEvent.click(campo())
    await userEvent.paste("100")

    expect(ultimo(aoMudar)).toBe("100.00")
    expect(campo().value).toBe("R$\u00a0100,00")

    await userEvent.clear(campo())
    await userEvent.paste("1.234,56")

    expect(ultimo(aoMudar)).toBe("1234.56")
    expect(campo().value).toBe("R$\u00a01.234,56")
  })

  it('com permitirNegativo, digitar "-" alterna o sinal preservando os dígitos (CONTRATO-20)', async () => {
    const aoMudar = vi.fn()
    render(<Campo permitirNegativo aoMudar={aoMudar} />)

    await userEvent.type(campo(), "-5000")
    expect(ultimo(aoMudar)).toBe("-50.00")
    expect(campo().value).toBe("-R$\u00a050,00")

    await userEvent.type(campo(), "-")
    expect(ultimo(aoMudar)).toBe("50.00")
    expect(campo().value).toBe("R$\u00a050,00")

    await userEvent.type(campo(), "-")
    expect(ultimo(aoMudar)).toBe("-50.00")
    expect(campo().value).toBe("-R$\u00a050,00")
  })

  it("sem permitirNegativo, o sinal de menos é ignorado", async () => {
    const aoMudar = vi.fn()
    render(<Campo aoMudar={aoMudar} />)

    await userEvent.type(campo(), "-5000")
    expect(campo().value).not.toContain("-")
    expect(aoMudar.mock.calls.some(([valor]) => String(valor).startsWith("-"))).toBe(false)
    expect(ultimo(aoMudar)).toBe("50.00")
  })

  it('o valor recebido "1234.56" aparece formatado', () => {
    render(<Campo inicial="1234.56" />)

    expect(campo().value).toBe("R$\u00a01.234,56")
  })

  it("aplica as classes das variações padrao, destaque e compacto sem vazar atributo no DOM", () => {
    const { rerender } = render(<MoneyInput value="" onValueChange={vi.fn()} />)
    expect(campo()).toHaveClass("h-11", "text-base", "font-semibold")
    expect(campo()).not.toHaveAttribute("variante")

    rerender(<MoneyInput variante="destaque" value="" onValueChange={vi.fn()} />)
    expect(campo()).toHaveClass("h-14", "text-2xl", "font-bold")
    expect(campo()).not.toHaveAttribute("variante")

    rerender(<MoneyInput variante="compacto" value="" onValueChange={vi.fn()} />)
    expect(campo()).toHaveClass("h-9", "text-sm", "font-semibold")
    expect(campo()).not.toHaveAttribute("variante")
  })
})
